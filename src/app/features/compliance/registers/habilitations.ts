import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Habilitation } from '../../../core/models/compliance.model';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { ComplianceService } from '../../../core/services/compliance.service';
import { ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { addDaysStr, daysUntil, dueLabel, todayStr } from '../shared/compliance-helpers';
import { ComplianceRegistry, habilitationStatus } from '../shared/compliance-registry.service';
import { ChipOption, FilterChips } from '../shared/filter-chips';

@Component({
  selector: 'cp-habilitations',
  imports: [...NX_UI, DatePipe, ReactiveFormsModule, FilterChips],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Compliance" title="Habilitations" subtitle="Agréments, cartes professionnelles et autorisations par collaborateur : anticipez les expirations et renouvelez-les en un clic.">
        @if (registry.canManage()) { <button type="button" class="btn btn-primary" (click)="openForm()"><nx-icon name="plus" [size]="16" />Enregistrer une habilitation</button> }
      </nx-page-header>

      @if (alerts().expired || alerts().expiring) {
        <div class="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-[13px]" role="alert">
          <nx-icon name="triangle-alert" [size]="18" class="text-warning" />
          <p class="flex-1 text-ink"><b>{{ alerts().expired }}</b> habilitation(s) expirée(s) et <b>{{ alerts().expiring }}</b> expirant sous 60 jours nécessitent une action.</p>
          <button type="button" class="btn btn-secondary btn-sm" (click)="filter.set('alert')">Afficher les alertes</button>
        </div>
      }

      <nx-table [columns]="columns" [rows]="rows()" [loading]="core.loading()" searchPlaceholder="Rechercher un collaborateur ou une habilitation…" emptyIcon="key" emptyTitle="Aucune habilitation" emptyText="Aucune habilitation ne correspond à ce filtre.">
        <div toolbar class="flex w-full flex-wrap items-center gap-2"><cp-filter-chips [options]="options()" [(value)]="filter" label="Filtre" /></div>
        <ng-template nxCell="user" let-row>
          <div class="flex items-center gap-2.5"><nx-avatar [text]="identity.initials(row.userId)" [color]="identity.byId(row.userId)?.avatarColor ?? '#2563EB'" [size]="30" />
            <div class="min-w-0"><p class="truncate font-medium text-ink">{{ identity.fullName(row.userId) }}</p><p class="truncate text-xs text-muted">{{ identity.byId(row.userId)?.jobTitle }}</p></div></div>
        </ng-template>
        <ng-template nxCell="label" let-row><span class="text-ink">{{ row.label }}</span></ng-template>
        <ng-template nxCell="expiresAt" let-row><span class="mono">{{ row.expiresAt | date: 'dd MMM y' }}</span></ng-template>
        <ng-template nxCell="due" let-row><nx-badge [tone]="due(row).tone">{{ due(row).text }}</nx-badge></ng-template>
        <ng-template nxCell="status" let-row><nx-status kind="habilitation" [value]="status(row)" /></ng-template>
        <ng-template nxCell="actions" let-row>
          @if (registry.canManage()) { <button type="button" class="btn btn-soft btn-sm" (click)="openRenew(row)"><nx-icon name="refresh-cw" [size]="14" />Renouveler</button> }
        </ng-template>
      </nx-table>
    </div>

    <nx-modal [(open)]="renewOpen" title="Renouveler l’habilitation" [subtitle]="target() ? target()!.label + ' — ' + identity.fullName(target()!.userId) : ''" [width]="460">
      <form id="renew-hab" [formGroup]="renewForm" (ngSubmit)="renew()">
        <label class="label" for="rh-date">Nouvelle date d’expiration <span class="text-danger">*</span></label>
        <input id="rh-date" type="date" class="input" formControlName="expiresAt" [min]="today" />
        @if (renewForm.controls.expiresAt.invalid && renewForm.controls.expiresAt.touched) { <p class="error mt-1">Choisissez une date postérieure à aujourd’hui.</p> }
        <div class="mt-3 flex gap-2">@for (m of [6, 12, 24]; track m) { <button type="button" class="chip" (click)="preset(m)">+{{ m }} mois</button> }</div>
      </form>
      <div footer><button type="button" class="btn btn-secondary" (click)="renewOpen.set(false)">Annuler</button><button type="submit" form="renew-hab" class="btn btn-primary">Confirmer le renouvellement</button></div>
    </nx-modal>

    <nx-modal [(open)]="formOpen" title="Enregistrer une habilitation" [width]="540">
      <form id="hab-form" [formGroup]="form" class="grid gap-4 sm:grid-cols-2" (ngSubmit)="save()">
        <div class="sm:col-span-2"><label class="label" for="hb-user">Collaborateur</label><select id="hb-user" class="select" formControlName="userId">@for (u of identity.staff(); track u.id) { <option [value]="u.id">{{ u.firstName }} {{ u.lastName }} — {{ u.jobTitle }}</option> }</select></div>
        <div class="sm:col-span-2"><label class="label" for="hb-label">Habilitation <span class="text-danger">*</span></label><input id="hb-label" class="input" formControlName="label" placeholder="Habilitation portuaire (zone sous douane)" />
          @if (f.label.invalid && f.label.touched) { <p class="error mt-1">Intitulé requis (5 caractères minimum).</p> }</div>
        <div class="sm:col-span-2"><label class="label" for="hb-by">Délivrée par <span class="text-danger">*</span></label><input id="hb-by" class="input" formControlName="issuedBy" />
          @if (f.issuedBy.invalid && f.issuedBy.touched) { <p class="error mt-1">Autorité émettrice requise.</p> }</div>
        <div><label class="label" for="hb-from">Délivrée le</label><input id="hb-from" type="date" class="input" formControlName="issuedAt" /></div>
        <div><label class="label" for="hb-to">Expire le <span class="text-danger">*</span></label><input id="hb-to" type="date" class="input" formControlName="expiresAt" />
          @if (f.expiresAt.invalid && f.expiresAt.touched) { <p class="error mt-1">Date d’expiration postérieure à la délivrance requise.</p> }</div>
      </form>
      <div footer><button type="button" class="btn btn-secondary" (click)="formOpen.set(false)">Annuler</button><button type="submit" form="hab-form" class="btn btn-primary">Enregistrer</button></div>
    </nx-modal>
  `,
})
export class HabilitationsPage {
  protected readonly core = inject(ComplianceService);
  protected readonly registry = inject(ComplianceRegistry);
  protected readonly identity = inject(IdentityService);
  private readonly toast = inject(ToastService);

  protected readonly today = todayStr();
  protected readonly filter = signal('all');
  protected readonly renewOpen = signal(false);
  protected readonly formOpen = signal(false);
  protected readonly target = signal<Habilitation | null>(null);

  protected readonly columns: Column<Habilitation>[] = [
    { key: 'user', label: 'Collaborateur', value: (h) => this.identity.fullName(h.userId), sortable: true },
    { key: 'label', label: 'Habilitation', value: (h) => h.label, sortable: true },
    { key: 'issuedBy', label: 'Délivrée par', value: (h) => h.issuedBy, hideBelow: 'xl' },
    { key: 'expiresAt', label: 'Expire le', value: (h) => h.expiresAt, sortable: true, hideBelow: 'sm' },
    { key: 'due', label: 'Alerte', value: (h) => daysUntil(h.expiresAt), sortable: true },
    { key: 'status', label: 'Statut', value: (h) => habilitationStatus(h.expiresAt), hideBelow: 'md' },
    { key: 'actions', label: '', align: 'right', width: '140px' },
  ];

  protected readonly renewForm = new FormGroup({ expiresAt: new FormControl('', { nonNullable: true, validators: [Validators.required, (c) => (daysUntil(c.value) > 0 ? null : { past: true })] }) });
  protected readonly form = new FormGroup({
    userId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    label: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(5)] }),
    issuedBy: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    issuedAt: new FormControl('', { nonNullable: true }),
    expiresAt: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  protected readonly f = this.form.controls;

  protected readonly alerts = computed(() => {
    const list = this.core.habilitations();
    return { expired: list.filter((h) => habilitationStatus(h.expiresAt) === 'expired').length, expiring: list.filter((h) => habilitationStatus(h.expiresAt) === 'expiring').length };
  });
  protected readonly options = computed<ChipOption[]>(() => {
    const a = this.alerts();
    const total = this.core.habilitations().length;
    return [{ key: 'all', label: 'Toutes', count: total }, { key: 'alert', label: 'Alertes', count: a.expired + a.expiring }, { key: 'expired', label: 'Expirées', count: a.expired }, { key: 'valid', label: 'Valides', count: total - a.expired - a.expiring }];
  });
  protected readonly rows = computed(() => {
    const f = this.filter();
    return [...this.core.habilitations()].sort((a, b) => a.expiresAt.localeCompare(b.expiresAt)).filter((h) => {
      const s = habilitationStatus(h.expiresAt);
      return f === 'all' || (f === 'alert' ? s !== 'valid' : s === f);
    });
  });

  protected status(h: Habilitation): Habilitation['status'] { return habilitationStatus(h.expiresAt); }
  protected due(h: Habilitation) { return dueLabel(h.expiresAt); }

  protected openRenew(h: Habilitation): void {
    this.target.set(h);
    this.renewForm.reset({ expiresAt: addDaysStr(todayStr(), 365) });
    this.renewOpen.set(true);
  }
  protected preset(months: number): void { this.renewForm.controls.expiresAt.setValue(addDaysStr(todayStr(), months * 30)); }

  protected renew(): void {
    this.renewForm.markAllAsTouched();
    const h = this.target();
    if (!h || this.renewForm.invalid) return;
    const date = this.renewForm.getRawValue().expiresAt;
    this.registry.renewHabilitation(h.id, date);
    this.toast.success('Habilitation renouvelée', `${h.label} — valable jusqu’au ${date}.`);
    this.renewOpen.set(false);
  }

  protected openForm(): void {
    this.form.reset({ userId: this.identity.staff()[0]?.id ?? '', label: '', issuedBy: 'Autorité compétente', issuedAt: todayStr(), expiresAt: addDaysStr(todayStr(), 365) });
    this.formOpen.set(true);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    const v = this.form.getRawValue();
    if (v.issuedAt && v.expiresAt && v.expiresAt <= v.issuedAt) this.form.controls.expiresAt.setErrors({ past: true });
    if (this.form.invalid) return;
    this.registry.createHabilitation({ ...v, label: v.label.trim(), issuedBy: v.issuedBy.trim(), issuedAt: v.issuedAt || todayStr() });
    this.toast.success('Habilitation enregistrée', v.label);
    this.formOpen.set(false);
  }
}
