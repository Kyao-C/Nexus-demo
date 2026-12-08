import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DOCUMENT_KIND_LABEL, NexusDocument } from '../../../core/models/operations.model';
import { OperationsService } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { addDaysStr, daysUntil, dueLabel, todayStr } from '../shared/compliance-helpers';
import { ComplianceRegistry } from '../shared/compliance-registry.service';
import { ChipOption, FilterChips } from '../shared/filter-chips';

@Component({
  selector: 'cp-documents',
  imports: [...NX_UI, DatePipe, RouterLink, ReactiveFormsModule, FilterChips],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Compliance" title="Documents de conformité" subtitle="Assurances, agréments, certificats et pièces à échéance : anticipez les expirations à 30 et 60 jours.">
        @if (registry.canManage()) { <button type="button" class="btn btn-primary" (click)="openAdd()"><nx-icon name="plus" [size]="16" />Ajouter un document</button> }
      </nx-page-header>

      <section class="mb-5 grid gap-4 sm:grid-cols-3">
        <nx-stat label="Expirés" [value]="counts().expired" icon="circle-x" tone="danger" hint="À renouveler immédiatement" />
        <nx-stat label="Expirent sous 30 jours" [value]="counts().d30" icon="clock" tone="warning" hint="Renouvellement prioritaire" />
        <nx-stat label="Expirent sous 60 jours" [value]="counts().d60" icon="calendar-clock" tone="info" hint="À planifier" />
      </section>

      <nx-table [columns]="columns" [rows]="rows()" [loading]="ops.loading()" searchPlaceholder="Rechercher un document…" emptyIcon="folder-open" emptyTitle="Aucun document" emptyText="Aucun document à échéance ne correspond à ce filtre.">
        <div toolbar class="flex w-full flex-wrap items-center gap-2"><cp-filter-chips [options]="options()" [(value)]="filter" label="Échéance" /></div>
        <ng-template nxCell="name" let-row><span class="font-medium text-ink">{{ row.name }}</span></ng-template>
        <ng-template nxCell="shipment" let-row>
          @if (shipmentRef(row); as ref) { <a class="mono font-semibold text-brand hover:underline" [routerLink]="['/app/operations/shipments', row.shipmentId]">{{ ref }}</a> } @else { <span class="text-muted">Général</span> }
        </ng-template>
        <ng-template nxCell="expiresAt" let-row><span class="mono">{{ row.expiresAt | date: 'dd MMM y' }}</span></ng-template>
        <ng-template nxCell="due" let-row><nx-badge [tone]="due(row).tone">{{ due(row).text }}</nx-badge></ng-template>
        <ng-template nxCell="status" let-row><nx-status kind="document" [value]="effective(row)" /></ng-template>
        <ng-template nxCell="actions" let-row>
          @if (registry.canManage()) { <button type="button" class="btn btn-soft btn-sm" (click)="openRenew(row)"><nx-icon name="refresh-cw" [size]="14" />Renouveler</button> }
        </ng-template>
      </nx-table>
    </div>

    <nx-modal [(open)]="renewOpen" title="Renouveler le document" [subtitle]="target()?.name" [width]="460">
      <form id="renew-doc" [formGroup]="renewForm" (ngSubmit)="renew()">
        <label class="label" for="rd-date">Nouvelle date d’expiration <span class="text-danger">*</span></label>
        <input id="rd-date" type="date" class="input" formControlName="expiresAt" [min]="today" />
        @if (renewForm.controls.expiresAt.invalid && renewForm.controls.expiresAt.touched) { <p class="error mt-1">Choisissez une date postérieure à aujourd’hui.</p> }
        <div class="mt-3 flex gap-2">@for (m of [6, 12, 24]; track m) { <button type="button" class="chip" (click)="preset(m)">+{{ m }} mois</button> }</div>
      </form>
      <div footer><button type="button" class="btn btn-secondary" (click)="renewOpen.set(false)">Annuler</button><button type="submit" form="renew-doc" class="btn btn-primary">Confirmer le renouvellement</button></div>
    </nx-modal>

    <nx-modal [(open)]="addOpen" title="Ajouter un document de conformité" [width]="520">
      <form id="add-doc" [formGroup]="addForm" class="grid gap-4" (ngSubmit)="add()">
        <div><label class="label" for="ad-name">Intitulé <span class="text-danger">*</span></label><input id="ad-name" class="input" formControlName="name" placeholder="Attestation d’assurance 2027" />
          @if (addForm.controls.name.invalid && addForm.controls.name.touched) { <p class="error mt-1">Intitulé requis.</p> }</div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div><label class="label" for="ad-kind">Type</label><select id="ad-kind" class="select" formControlName="kind"><option value="insurance">{{ kinds.insurance }}</option><option value="certificate_origin">{{ kinds.certificate_origin }}</option><option value="other">{{ kinds.other }}</option></select></div>
          <div><label class="label" for="ad-exp">Expire le <span class="text-danger">*</span></label><input id="ad-exp" type="date" class="input" formControlName="expiresAt" />
            @if (addForm.controls.expiresAt.invalid && addForm.controls.expiresAt.touched) { <p class="error mt-1">Date requise.</p> }</div>
        </div>
      </form>
      <div footer><button type="button" class="btn btn-secondary" (click)="addOpen.set(false)">Annuler</button><button type="submit" form="add-doc" class="btn btn-primary">Ajouter</button></div>
    </nx-modal>
  `,
})
export class ComplianceDocumentsPage {
  protected readonly ops = inject(OperationsService);
  protected readonly registry = inject(ComplianceRegistry);
  private readonly toast = inject(ToastService);

  protected readonly today = todayStr();
  protected readonly kinds = DOCUMENT_KIND_LABEL;
  protected readonly filter = signal('all');
  protected readonly renewOpen = signal(false);
  protected readonly addOpen = signal(false);
  protected readonly target = signal<NexusDocument | null>(null);

  protected readonly renewForm = new FormGroup({ expiresAt: new FormControl('', { nonNullable: true, validators: [Validators.required, (c) => (daysUntil(c.value) > 0 ? null : { past: true })] }) });
  protected readonly addForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(3)] }),
    kind: new FormControl<'insurance' | 'certificate_origin' | 'other'>('insurance', { nonNullable: true }),
    expiresAt: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected readonly columns: Column<NexusDocument>[] = [
    { key: 'name', label: 'Document', value: (d) => d.name, sortable: true },
    { key: 'kind', label: 'Type', value: (d) => DOCUMENT_KIND_LABEL[d.kind], hideBelow: 'md' },
    { key: 'shipment', label: 'Dossier', value: (d) => this.shipmentRef(d) ?? 'Général', hideBelow: 'lg' },
    { key: 'expiresAt', label: 'Expire le', value: (d) => d.expiresAt, sortable: true },
    { key: 'due', label: 'Échéance', value: (d) => daysUntil(d.expiresAt), sortable: true },
    { key: 'status', label: 'Statut', value: (d) => this.effective(d), hideBelow: 'sm' },
    { key: 'actions', label: '', align: 'right', width: '140px' },
  ];

  private readonly tracked = computed(() => this.ops.documents().filter((d) => !!d.expiresAt));
  protected readonly counts = computed(() => {
    const list = this.tracked();
    return {
      expired: list.filter((d) => daysUntil(d.expiresAt) < 0).length,
      d30: list.filter((d) => daysUntil(d.expiresAt) >= 0 && daysUntil(d.expiresAt) <= 30).length,
      d60: list.filter((d) => daysUntil(d.expiresAt) > 30 && daysUntil(d.expiresAt) <= 60).length,
    };
  });
  protected readonly options = computed<ChipOption[]>(() => {
    const c = this.counts();
    return [
      { key: 'all', label: 'Tous', count: this.tracked().length }, { key: 'expired', label: 'Expirés', count: c.expired },
      { key: 'd30', label: '≤ 30 jours', count: c.d30 }, { key: 'd60', label: '31 – 60 jours', count: c.d60 },
      { key: 'ok', label: 'Valides', count: this.tracked().length - c.expired - c.d30 - c.d60 },
    ];
  });
  protected readonly rows = computed(() => {
    const f = this.filter();
    return [...this.tracked()].sort((a, b) => a.expiresAt!.localeCompare(b.expiresAt!)).filter((d) => {
      const n = daysUntil(d.expiresAt);
      return f === 'all' || (f === 'expired' && n < 0) || (f === 'd30' && n >= 0 && n <= 30) || (f === 'd60' && n > 30 && n <= 60) || (f === 'ok' && n > 60);
    });
  });

  protected due(d: NexusDocument) { return dueLabel(d.expiresAt); }
  protected effective(d: NexusDocument): string { return d.status === 'valid' && daysUntil(d.expiresAt) < 0 ? 'expired' : d.status; }
  protected shipmentRef(d: NexusDocument): string | null { return d.shipmentId ? this.ops.shipmentById(d.shipmentId)?.reference ?? null : null; }

  protected openRenew(d: NexusDocument): void {
    this.target.set(d);
    this.renewForm.reset({ expiresAt: addDaysStr(todayStr(), 365) });
    this.renewOpen.set(true);
  }
  protected preset(months: number): void { this.renewForm.controls.expiresAt.setValue(addDaysStr(todayStr(), months * 30)); }

  protected renew(): void {
    this.renewForm.markAllAsTouched();
    const d = this.target();
    if (!d || this.renewForm.invalid) return;
    this.registry.renewDocument(d.id, this.renewForm.getRawValue().expiresAt);
    this.toast.success('Document renouvelé', `${d.name} — valable jusqu’au ${this.renewForm.getRawValue().expiresAt}.`);
    this.renewOpen.set(false);
  }

  protected openAdd(): void {
    this.addForm.reset({ name: '', kind: 'insurance', expiresAt: addDaysStr(todayStr(), 365) });
    this.addOpen.set(true);
  }

  protected add(): void {
    this.addForm.markAllAsTouched();
    if (this.addForm.invalid) return;
    const v = this.addForm.getRawValue();
    this.registry.addComplianceDocument({ ...v, name: v.name.trim() });
    this.toast.success('Document ajouté', v.name);
    this.addOpen.set(false);
  }
}
