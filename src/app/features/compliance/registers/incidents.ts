import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Incident } from '../../../core/models/operations.model';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { OperationsService } from '../../../core/services/operations.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { INCIDENT_CATEGORY_LABEL, SEVERITY_OPTIONS, addDaysStr, todayStr } from '../shared/compliance-helpers';
import { ComplianceRegistry } from '../shared/compliance-registry.service';
import { ChipOption, FilterChips } from '../shared/filter-chips';

const NEXT: Record<Incident['status'], { to: Incident['status']; label: string; icon: string } | null> = {
  open: { to: 'investigating', label: 'Lancer l’analyse', icon: 'search' },
  investigating: { to: 'resolved', label: 'Marquer résolu', icon: 'check' },
  resolved: { to: 'closed', label: 'Clôturer', icon: 'lock' },
  closed: null,
};

@Component({
  selector: 'cp-incidents',
  imports: [...NX_UI, DatePipe, RouterLink, ReactiveFormsModule, FilterChips],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Compliance" title="Incidents" subtitle="Suivi du cycle de vie des incidents opérationnels : analyse, résolution, clôture et ouverture de non-conformités.">
        @if (registry.canManage()) { <button type="button" class="btn btn-primary" (click)="openForm()"><nx-icon name="plus" [size]="16" />Signaler un incident</button> }
      </nx-page-header>

      <nx-table [columns]="columns" [rows]="rows()" [loading]="ops.loading()" [clickable]="true" searchPlaceholder="Rechercher un incident…" emptyIcon="siren" emptyTitle="Aucun incident" emptyText="Aucun incident ne correspond à ce filtre." (rowClick)="select($event)">
        <div toolbar class="flex w-full flex-wrap items-center gap-2"><cp-filter-chips [options]="options()" [(value)]="filter" label="Statut" /></div>
        <ng-template nxCell="title" let-row><div class="min-w-0"><p class="truncate font-medium text-ink">{{ row.title }}</p><p class="truncate text-xs text-muted">{{ shipmentRef(row) ?? 'Hors dossier' }}</p></div></ng-template>
        <ng-template nxCell="severity" let-row><nx-status kind="severity" [value]="row.severity" /></ng-template>
        <ng-template nxCell="status" let-row><nx-status kind="incident" [value]="row.status" /></ng-template>
        <ng-template nxCell="reportedAt" let-row><span class="mono">{{ row.reportedAt | date: 'dd MMM y' }}</span></ng-template>
        <ng-template nxCell="actions" let-row>
          @if (registry.canManage() && next(row); as n) { <button type="button" class="btn btn-soft btn-sm" (click)="$event.stopPropagation(); advance(row)"><nx-icon [name]="n.icon" [size]="14" />{{ n.label }}</button> }
        </ng-template>
      </nx-table>
    </div>

    <nx-drawer [(open)]="drawerOpen" [title]="selected()?.title ?? 'Incident'" [subtitle]="selected() ? (categoryLabel[selected()!.category] + ' · ' + (shipmentRef(selected()!) ?? 'Hors dossier')) : ''" [width]="540">
      @if (selected(); as i) {
        <div class="flex flex-wrap items-center gap-2"><nx-status kind="incident" [value]="i.status" /><nx-status kind="severity" [value]="i.severity" /><nx-badge tone="info">{{ sourceLabel[i.source] }}</nx-badge></div>
        <p class="mt-4 text-[13.5px] leading-relaxed text-ink">{{ i.description }}</p>
        <dl class="mt-5 grid grid-cols-2 gap-4 text-[13px]">
          <div><dt class="eyebrow">Déclaré par</dt><dd class="mt-1 font-medium text-ink">{{ identity.fullName(i.reportedBy) }}</dd></div>
          <div><dt class="eyebrow">Déclaré le</dt><dd class="mt-1 font-medium text-ink">{{ i.reportedAt | date: 'dd MMM y, HH:mm' }}</dd></div>
          @if (i.resolvedAt) { <div><dt class="eyebrow">Résolu le</dt><dd class="mt-1 font-medium text-ink">{{ i.resolvedAt | date: 'dd MMM y, HH:mm' }}</dd></div> }
          @if (i.shipmentId) { <div><dt class="eyebrow">Dossier</dt><dd class="mt-1"><a class="font-semibold text-brand hover:underline" [routerLink]="['/app/operations/shipments', i.shipmentId]">{{ shipmentRef(i) }}</a></dd></div> }
        </dl>
        <div class="mt-6"><p class="eyebrow mb-2">Workflow</p>
          <nx-stepper [steps]="steps" [current]="stepIndex(i)" />
        </div>
      }
      <div footer class="flex w-full flex-wrap items-center justify-between gap-2">
        @if (registry.canManage() && selected(); as i) {
          <button type="button" class="btn btn-secondary btn-sm" (click)="openNc(i)"><nx-icon name="file-warning" [size]="14" />Ouvrir une non-conformité</button>
          <div class="flex gap-2">
            @if (i.status === 'resolved' || i.status === 'closed') { <button type="button" class="btn btn-ghost btn-sm" (click)="reopen(i)">Rouvrir</button> }
            @if (next(i); as n) { <button type="button" class="btn btn-primary btn-sm" (click)="advance(i)"><nx-icon [name]="n.icon" [size]="14" />{{ n.label }}</button> }
          </div>
        } @else { <button type="button" class="btn btn-secondary" (click)="drawerOpen.set(false)">Fermer</button> }
      </div>
    </nx-drawer>

    <nx-modal [(open)]="formOpen" title="Signaler un incident" [width]="560">
      <form id="incident-form" [formGroup]="form" class="grid gap-4 sm:grid-cols-2" (ngSubmit)="save()">
        <div class="sm:col-span-2"><label class="label" for="in-title">Titre <span class="text-danger">*</span></label><input id="in-title" class="input" formControlName="title" />
          @if (f.title.invalid && f.title.touched) { <p class="error mt-1">Titre requis (5 caractères minimum).</p> }</div>
        <div><label class="label" for="in-cat">Catégorie</label><select id="in-cat" class="select" formControlName="category">@for (c of categories; track c) { <option [value]="c">{{ categoryLabel[c] }}</option> }</select></div>
        <div><label class="label" for="in-sev">Gravité</label><select id="in-sev" class="select" formControlName="severity">@for (s of severities; track s.value) { <option [value]="s.value">{{ s.label }}</option> }</select></div>
        <div class="sm:col-span-2"><label class="label" for="in-ship">Dossier lié (facultatif)</label><select id="in-ship" class="select" formControlName="shipmentId"><option value="">Aucun</option>@for (s of ops.liveShipments(); track s.id) { <option [value]="s.id">{{ s.reference }} — {{ s.goods }}</option> }</select></div>
        <div class="sm:col-span-2"><label class="label" for="in-desc">Description <span class="text-danger">*</span></label><textarea id="in-desc" class="textarea" rows="3" formControlName="description"></textarea>
          @if (f.description.invalid && f.description.touched) { <p class="error mt-1">Décrivez l’incident (10 caractères minimum).</p> }</div>
      </form>
      <div footer><button type="button" class="btn btn-secondary" (click)="formOpen.set(false)">Annuler</button><button type="submit" form="incident-form" class="btn btn-primary">Signaler</button></div>
    </nx-modal>
  `,
})
export class ComplianceIncidentsPage {
  protected readonly ops = inject(OperationsService);
  protected readonly registry = inject(ComplianceRegistry);
  protected readonly identity = inject(IdentityService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);

  protected readonly categoryLabel = INCIDENT_CATEGORY_LABEL;
  protected readonly categories = Object.keys(INCIDENT_CATEGORY_LABEL) as Incident['category'][];
  protected readonly severities = SEVERITY_OPTIONS;
  protected readonly sourceLabel = { office: 'Bureau', field: 'Terrain', client: 'Client' };
  protected readonly steps = [{ key: 'open', label: 'Ouvert' }, { key: 'investigating', label: 'En analyse' }, { key: 'resolved', label: 'Résolu' }, { key: 'closed', label: 'Clôturé' }];

  protected readonly filter = signal('active');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly formOpen = signal(false);

  protected readonly columns: Column<Incident>[] = [
    { key: 'title', label: 'Incident', value: (i) => `${i.title} ${this.shipmentRef(i) ?? ''}`, sortable: true },
    { key: 'category', label: 'Catégorie', value: (i) => INCIDENT_CATEGORY_LABEL[i.category], sortable: true, hideBelow: 'md' },
    { key: 'severity', label: 'Gravité', value: (i) => SEVERITY_OPTIONS.findIndex((s) => s.value === i.severity), sortable: true },
    { key: 'status', label: 'Statut', value: (i) => i.status, sortable: true },
    { key: 'reportedBy', label: 'Déclaré par', value: (i) => this.identity.fullName(i.reportedBy), hideBelow: 'lg' },
    { key: 'reportedAt', label: 'Date', value: (i) => i.reportedAt, sortable: true, hideBelow: 'sm' },
    { key: 'actions', label: '', align: 'right', width: '170px' },
  ];

  protected readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(5)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(10)] }),
    category: new FormControl<Incident['category']>('retard', { nonNullable: true }),
    severity: new FormControl<Incident['severity']>('medium', { nonNullable: true }),
    shipmentId: new FormControl('', { nonNullable: true }),
  });
  protected readonly f = this.form.controls;

  protected readonly options = computed<ChipOption[]>(() => {
    const all = this.ops.incidents();
    const n = (s: Incident['status'][]) => all.filter((i) => s.includes(i.status)).length;
    return [
      { key: 'active', label: 'Actifs', count: n(['open', 'investigating']) }, { key: 'open', label: 'Ouverts', count: n(['open']) }, { key: 'investigating', label: 'En analyse', count: n(['investigating']) },
      { key: 'resolved', label: 'Résolus', count: n(['resolved']) }, { key: 'closed', label: 'Clôturés', count: n(['closed']) }, { key: 'all', label: 'Tous', count: all.length },
    ];
  });
  protected readonly rows = computed(() => {
    const f = this.filter();
    return [...this.ops.incidents()].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
      .filter((i) => f === 'all' || (f === 'active' ? i.status === 'open' || i.status === 'investigating' : i.status === f));
  });
  protected readonly selected = computed(() => this.ops.incidentStore.byId(this.selectedId()) ?? null);

  constructor() {
    effect(() => { if (!this.drawerOpen()) untracked(() => this.selectedId.set(null)); });
  }

  protected next(i: Incident) { return NEXT[i.status]; }
  protected stepIndex(i: Incident): number { return this.steps.findIndex((s) => s.key === i.status); }
  protected shipmentRef(i: Incident): string | null { return i.shipmentId ? this.ops.shipmentById(i.shipmentId)?.reference ?? null : null; }
  protected select(i: Incident): void { this.selectedId.set(i.id); this.drawerOpen.set(true); }

  protected advance(i: Incident): void {
    const n = NEXT[i.status];
    if (!n) return;
    this.ops.setIncidentStatus(i.id, n.to);
    this.toast.success('Incident mis à jour', `${i.title} — ${n.to === 'investigating' ? 'en analyse' : n.to === 'resolved' ? 'résolu' : 'clôturé'}.`);
  }

  protected async reopen(i: Incident): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Rouvrir l’incident ?', message: `« ${i.title} » repassera au statut ouvert et réapparaîtra dans les indicateurs de risque.`, confirmLabel: 'Rouvrir' }))) return;
    this.ops.setIncidentStatus(i.id, 'open');
    this.toast.info('Incident rouvert', i.title);
  }

  protected async openNc(i: Incident): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Ouvrir une non-conformité ?', message: `Une non-conformité de gravité « ${SEVERITY_OPTIONS.find((s) => s.value === i.severity)?.label} » sera créée à partir de cet incident.`, confirmLabel: 'Ouvrir la non-conformité' }))) return;
    const owner = this.identity.staff().find((u) => u.roleKey === 'compliance_officer')?.id ?? i.reportedBy;
    const nc = this.registry.createNc({ title: `Incident : ${i.title}`, description: i.description, severity: i.severity, source: 'incident', dueAt: addDaysStr(todayStr(), 30), ownerId: owner, shipmentId: i.shipmentId });
    this.toast.success('Non-conformité ouverte', nc.reference);
    this.drawerOpen.set(false);
    void this.router.navigate(['/app/compliance/non-conformities']);
  }

  protected openForm(): void {
    this.form.reset({ title: '', description: '', category: 'retard', severity: 'medium', shipmentId: '' });
    this.formOpen.set(true);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const inc = this.ops.createIncident({ title: v.title.trim(), description: v.description.trim(), category: v.category, severity: v.severity, shipmentId: v.shipmentId || undefined });
    this.toast.success('Incident signalé', inc.title);
    this.formOpen.set(false);
  }
}
