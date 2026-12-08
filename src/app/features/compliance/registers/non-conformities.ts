import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NonConformity } from '../../../core/models/compliance.model';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { ComplianceService } from '../../../core/services/compliance.service';
import { OperationsService } from '../../../core/services/operations.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { SEVERITY_OPTIONS, SOURCE_LABEL, addDaysStr, daysUntil, todayStr } from '../shared/compliance-helpers';
import { ComplianceRegistry } from '../shared/compliance-registry.service';
import { ChipOption, FilterChips } from '../shared/filter-chips';
import { ActionFormModal } from './action-form-modal';

const NEXT_LABEL: Record<NonConformity['status'], { label: string; icon: string } | null> = {
  open: { label: 'Lancer l’analyse', icon: 'search' },
  analysis: { label: 'Passer aux actions', icon: 'target' },
  action: { label: 'Clôturer', icon: 'lock' },
  closed: null,
};

@Component({
  selector: 'cp-non-conformities',
  imports: [...NX_UI, DatePipe, RouterLink, ReactiveFormsModule, FilterChips, ActionFormModal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Compliance" title="Non-conformités" subtitle="Cycle de traitement : ouverture, analyse des causes, actions correctives puis clôture.">
        @if (registry.canManage()) { <button type="button" class="btn btn-primary" (click)="openForm()"><nx-icon name="plus" [size]="16" />Ouvrir une non-conformité</button> }
      </nx-page-header>

      <nx-table [columns]="columns" [rows]="rows()" [loading]="core.loading()" [clickable]="true" searchPlaceholder="Rechercher une non-conformité…" emptyIcon="file-warning" emptyTitle="Aucune non-conformité" emptyText="Aucune non-conformité ne correspond à ce filtre." (rowClick)="select($event)">
        <div toolbar class="flex w-full flex-wrap items-center gap-2"><cp-filter-chips [options]="options()" [(value)]="filter" label="Statut" /></div>
        <ng-template nxCell="reference" let-row><span class="mono font-semibold text-brand">{{ row.reference }}</span></ng-template>
        <ng-template nxCell="title" let-row><span class="font-medium text-ink">{{ row.title }}</span></ng-template>
        <ng-template nxCell="severity" let-row><nx-status kind="severity" [value]="row.severity" /></ng-template>
        <ng-template nxCell="status" let-row><nx-status kind="nc" [value]="row.status" /></ng-template>
        <ng-template nxCell="dueAt" let-row><span class="mono" [class.text-danger]="late(row)">{{ row.dueAt | date: 'dd MMM y' }}</span>@if (late(row)) { <span class="ml-1 text-[11px] font-semibold text-danger">retard</span> }</ng-template>
        <ng-template nxCell="actions" let-row>
          @if (registry.canManage() && next(row); as n) { <button type="button" class="btn btn-soft btn-sm" (click)="$event.stopPropagation(); advance(row)"><nx-icon [name]="n.icon" [size]="14" />{{ n.label }}</button> }
        </ng-template>
      </nx-table>
    </div>

    <nx-drawer [(open)]="drawerOpen" [title]="selected()?.reference ?? 'Non-conformité'" [subtitle]="selected()?.title" [width]="560">
      @if (selected(); as n) {
        <div class="flex flex-wrap items-center gap-2"><nx-status kind="nc" [value]="n.status" /><nx-status kind="severity" [value]="n.severity" /><nx-badge tone="info">{{ sourceLabel[n.source] }}</nx-badge></div>
        <p class="mt-4 text-[13.5px] leading-relaxed text-ink">{{ n.description }}</p>
        <div class="mt-5"><nx-stepper [steps]="steps" [current]="stepIndex(n)" /></div>
        <dl class="mt-5 grid grid-cols-2 gap-4 text-[13px]">
          <div><dt class="eyebrow">Responsable</dt><dd class="mt-1 font-medium text-ink">{{ identity.fullName(n.ownerId) }}</dd></div>
          <div><dt class="eyebrow">Détectée le</dt><dd class="mt-1 font-medium text-ink">{{ n.detectedAt | date: 'dd MMM y' }}</dd></div>
          <div><dt class="eyebrow">Échéance</dt><dd class="mt-1 font-medium" [class]="late(n) ? 'text-danger' : 'text-ink'">{{ n.dueAt | date: 'dd MMM y' }}</dd></div>
          @if (shipmentRef(n); as ref) { <div><dt class="eyebrow">Dossier</dt><dd class="mt-1"><a class="font-semibold text-brand hover:underline" [routerLink]="['/app/operations/shipments', n.shipmentId]">{{ ref }}</a></dd></div> }
        </dl>
        <div class="mt-7 mb-3 flex items-center justify-between"><h3 class="eyebrow">Actions correctives ({{ linked().length }})</h3>
          @if (registry.canManage()) { <button type="button" class="btn btn-ghost btn-sm" (click)="actionOpen.set(true)"><nx-icon name="plus" [size]="14" />Ajouter</button> }</div>
        @if (!linked().length) { <p class="rounded-xl bg-surface-2 p-4 text-[13px] text-muted">Aucune action corrective liée. Ajoutez-en au moins une avant la clôture.</p> }
        <ul class="space-y-3">
          @for (a of linked(); track a.id) {
            <li class="rounded-xl border border-line p-3"><div class="flex items-center justify-between gap-2"><p class="text-[13px] font-semibold text-ink">{{ a.title }}</p><nx-status kind="action" [value]="a.status" /></div>
              <div class="mt-2 flex items-center gap-3"><nx-progress [value]="a.progress" /><span class="mono text-xs text-muted">{{ a.progress }}%</span></div>
              <p class="mt-1 text-xs text-muted">{{ identity.fullName(a.ownerId) }} · échéance {{ a.dueAt | date: 'dd MMM y' }}</p></li>
          }
        </ul>
      }
      <div footer class="flex w-full flex-wrap items-center justify-between gap-2">
        @if (registry.canManage() && selected(); as n) {
          @if (n.status === 'closed') { <button type="button" class="btn btn-secondary btn-sm" (click)="reopen(n)">Rouvrir</button> } @else { <span></span> }
          @if (next(n); as nx) { <button type="button" class="btn btn-primary btn-sm" (click)="advance(n)"><nx-icon [name]="nx.icon" [size]="14" />{{ nx.label }}</button> }
        } @else { <button type="button" class="btn btn-secondary" (click)="drawerOpen.set(false)">Fermer</button> }
      </div>
    </nx-drawer>

    <nx-modal [(open)]="formOpen" title="Ouvrir une non-conformité" [width]="580">
      <form id="nc-form" [formGroup]="form" class="grid gap-4 sm:grid-cols-2" (ngSubmit)="save()">
        <div class="sm:col-span-2"><label class="label" for="nc-title">Intitulé <span class="text-danger">*</span></label><input id="nc-title" class="input" formControlName="title" />
          @if (f.title.invalid && f.title.touched) { <p class="error mt-1">Intitulé requis (5 caractères minimum).</p> }</div>
        <div class="sm:col-span-2"><label class="label" for="nc-desc">Description <span class="text-danger">*</span></label><textarea id="nc-desc" class="textarea" rows="3" formControlName="description"></textarea>
          @if (f.description.invalid && f.description.touched) { <p class="error mt-1">Décrivez l’écart constaté (10 caractères minimum).</p> }</div>
        <div><label class="label" for="nc-sev">Gravité</label><select id="nc-sev" class="select" formControlName="severity">@for (s of severities; track s.value) { <option [value]="s.value">{{ s.label }}</option> }</select></div>
        <div><label class="label" for="nc-src">Source</label><select id="nc-src" class="select" formControlName="source">@for (s of sources; track s) { <option [value]="s">{{ sourceLabel[s] }}</option> }</select></div>
        <div><label class="label" for="nc-owner">Responsable</label><select id="nc-owner" class="select" formControlName="ownerId">@for (u of identity.staff(); track u.id) { <option [value]="u.id">{{ u.firstName }} {{ u.lastName }}</option> }</select></div>
        <div><label class="label" for="nc-due">Échéance de traitement <span class="text-danger">*</span></label><input id="nc-due" type="date" class="input" formControlName="dueAt" />
          @if (f.dueAt.invalid && f.dueAt.touched) { <p class="error mt-1">Échéance requise.</p> }</div>
        <div class="sm:col-span-2"><label class="label" for="nc-ship">Dossier concerné (facultatif)</label><select id="nc-ship" class="select" formControlName="shipmentId"><option value="">Aucun</option>@for (s of ops.liveShipments(); track s.id) { <option [value]="s.id">{{ s.reference }} — {{ s.goods }}</option> }</select></div>
      </form>
      <div footer><button type="button" class="btn btn-secondary" (click)="formOpen.set(false)">Annuler</button><button type="submit" form="nc-form" class="btn btn-primary">Ouvrir</button></div>
    </nx-modal>

    <cp-action-form-modal [(open)]="actionOpen" [nonConformityId]="selectedId() ?? ''" />
  `,
})
export class NonConformitiesPage {
  protected readonly core = inject(ComplianceService);
  protected readonly ops = inject(OperationsService);
  protected readonly registry = inject(ComplianceRegistry);
  protected readonly identity = inject(IdentityService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  protected readonly severities = SEVERITY_OPTIONS;
  protected readonly sourceLabel = SOURCE_LABEL;
  protected readonly sources = Object.keys(SOURCE_LABEL) as NonConformity['source'][];
  protected readonly steps = [{ key: 'open', label: 'Ouverte' }, { key: 'analysis', label: 'Analyse' }, { key: 'action', label: 'Actions' }, { key: 'closed', label: 'Clôturée' }];
  protected readonly filter = signal('active');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly formOpen = signal(false);
  protected readonly actionOpen = signal(false);

  protected readonly columns: Column<NonConformity>[] = [
    { key: 'reference', label: 'Réf.', value: (n) => n.reference, sortable: true, width: '120px' },
    { key: 'title', label: 'Non-conformité', value: (n) => n.title, sortable: true },
    { key: 'severity', label: 'Gravité', value: (n) => SEVERITY_OPTIONS.findIndex((s) => s.value === n.severity), sortable: true },
    { key: 'source', label: 'Source', value: (n) => SOURCE_LABEL[n.source], hideBelow: 'lg' },
    { key: 'owner', label: 'Responsable', value: (n) => this.identity.fullName(n.ownerId), hideBelow: 'lg' },
    { key: 'status', label: 'Statut', value: (n) => n.status, sortable: true },
    { key: 'dueAt', label: 'Échéance', value: (n) => n.dueAt, sortable: true, hideBelow: 'sm' },
    { key: 'actions', label: '', align: 'right', width: '170px' },
  ];

  protected readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(5)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(10)] }),
    severity: new FormControl<NonConformity['severity']>('medium', { nonNullable: true }),
    source: new FormControl<NonConformity['source']>('audit interne', { nonNullable: true }),
    ownerId: new FormControl('', { nonNullable: true }),
    dueAt: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    shipmentId: new FormControl('', { nonNullable: true }),
  });
  protected readonly f = this.form.controls;

  protected readonly options = computed<ChipOption[]>(() => {
    const all = this.core.nonConformities();
    const n = (s: NonConformity['status']) => all.filter((x) => x.status === s).length;
    return [
      { key: 'active', label: 'Actives', count: all.length - n('closed') }, { key: 'open', label: 'Ouvertes', count: n('open') }, { key: 'analysis', label: 'En analyse', count: n('analysis') },
      { key: 'action', label: 'Actions en cours', count: n('action') }, { key: 'closed', label: 'Clôturées', count: n('closed') }, { key: 'all', label: 'Toutes', count: all.length },
    ];
  });
  protected readonly rows = computed(() => {
    const f = this.filter();
    return this.core.nonConformities().filter((n) => f === 'all' || (f === 'active' ? n.status !== 'closed' : n.status === f));
  });
  protected readonly selected = computed(() => this.core.ncStore.byId(this.selectedId()) ?? null);
  protected readonly linked = computed(() => this.core.actionPlans().filter((a) => a.nonConformityId === this.selectedId()));

  constructor() {
    effect(() => { if (!this.drawerOpen()) untracked(() => this.selectedId.set(null)); });
  }

  protected next(n: NonConformity) { return NEXT_LABEL[n.status]; }
  protected stepIndex(n: NonConformity): number { return this.steps.findIndex((s) => s.key === n.status); }
  protected late(n: NonConformity): boolean { return n.status !== 'closed' && daysUntil(n.dueAt) < 0; }
  protected shipmentRef(n: NonConformity): string | null { return n.shipmentId ? this.ops.shipmentById(n.shipmentId)?.reference ?? null : null; }
  protected select(n: NonConformity): void { this.selectedId.set(n.id); this.drawerOpen.set(true); }

  protected openForm(): void {
    this.form.reset({ title: '', description: '', severity: 'medium', source: 'audit interne', ownerId: this.identity.staff()[0]?.id ?? '', dueAt: addDaysStr(todayStr(), 30), shipmentId: '' });
    this.formOpen.set(true);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const nc = this.registry.createNc({ ...v, title: v.title.trim(), description: v.description.trim(), shipmentId: v.shipmentId || undefined });
    this.toast.success('Non-conformité ouverte', nc.reference);
    this.formOpen.set(false);
  }

  protected async advance(n: NonConformity): Promise<void> {
    if (n.status === 'action' && !(await this.confirm.ask({ title: 'Clôturer la non-conformité ?', message: `${n.reference} sera marquée comme clôturée et retirée de la cartographie des risques.`, confirmLabel: 'Clôturer' }))) return;
    const r = this.registry.advanceNc(n.id);
    if (!r.ok) { this.toast.warning('Étape impossible', r.message); return; }
    this.toast.success('Non-conformité mise à jour', `${n.reference} — ${this.core.ncStore.byId(n.id)?.status === 'closed' ? 'clôturée' : 'étape suivante'}.`);
  }

  protected async reopen(n: NonConformity): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Rouvrir la non-conformité ?', message: `${n.reference} repassera en analyse.`, confirmLabel: 'Rouvrir' }))) return;
    this.registry.reopenNc(n.id);
    this.toast.info('Non-conformité rouverte', n.reference);
  }
}
