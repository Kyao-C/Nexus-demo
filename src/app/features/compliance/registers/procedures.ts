import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Procedure } from '../../../core/models/compliance.model';
import { AuditService, IdentityService } from '../../../core/services/audit-notification-identity.service';
import { ComplianceService } from '../../../core/services/compliance.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { CATEGORY_LABEL, addDaysStr, dueLabel, todayStr } from '../shared/compliance-helpers';
import { ComplianceRegistry } from '../shared/compliance-registry.service';
import { ChipOption, FilterChips } from '../shared/filter-chips';

@Component({
  selector: 'cp-procedures',
  imports: [...NX_UI, DatePipe, ReactiveFormsModule, FilterChips],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Compliance" title="Procédures" subtitle="Référentiel des procédures opérationnelles : versions, responsables et revues périodiques.">
        @if (registry.canManage()) { <button type="button" class="btn btn-primary" (click)="openForm()"><nx-icon name="plus" [size]="16" />Nouvelle procédure</button> }
      </nx-page-header>

      <nx-table [columns]="columns" [rows]="rows()" [loading]="core.loading()" [clickable]="true" searchPlaceholder="Rechercher une procédure…" emptyIcon="clipboard-list" emptyTitle="Aucune procédure" (rowClick)="select($event)">
        <div toolbar class="flex w-full flex-wrap items-center gap-2"><cp-filter-chips [options]="statusOptions()" [(value)]="status" label="Statut" /></div>
        <ng-template nxCell="code" let-row><span class="mono font-semibold text-brand">{{ row.code }}</span></ng-template>
        <ng-template nxCell="title" let-row><span class="font-medium text-ink">{{ row.title }}</span></ng-template>
        <ng-template nxCell="status" let-row><nx-status kind="procedure" [value]="row.status" /></ng-template>
        <ng-template nxCell="review" let-row><nx-badge [tone]="review(row).tone">{{ row.reviewAt | date: 'dd MMM y' }}</nx-badge></ng-template>
        <ng-template nxCell="actions" let-row>
          <div class="flex justify-end gap-1">
            <button type="button" class="btn btn-ghost btn-icon btn-sm" aria-label="Consulter" (click)="$event.stopPropagation(); select(row)"><nx-icon name="eye" [size]="15" /></button>
            @if (registry.canManage()) { <button type="button" class="btn btn-ghost btn-icon btn-sm" aria-label="Modifier" (click)="$event.stopPropagation(); openForm(row)"><nx-icon name="pencil" [size]="15" /></button> }
          </div>
        </ng-template>
      </nx-table>
    </div>

    <nx-drawer [(open)]="drawerOpen" [title]="selected()?.code ?? 'Procédure'" [subtitle]="selected()?.title" [width]="560">
      @if (selected(); as p) {
        <div class="flex flex-wrap items-center gap-2"><nx-status kind="procedure" [value]="p.status" /><nx-badge tone="info">Version {{ p.version }}</nx-badge><nx-badge>{{ categoryLabel[p.category] }}</nx-badge></div>
        <dl class="mt-5 grid grid-cols-2 gap-4 text-[13px]">
          <div><dt class="eyebrow">Responsable</dt><dd class="mt-1 font-medium text-ink">{{ identity.fullName(p.owner) }}</dd></div>
          <div><dt class="eyebrow">Dernière mise à jour</dt><dd class="mt-1 font-medium text-ink">{{ p.updatedAt | date: 'dd MMM y' }}</dd></div>
          <div><dt class="eyebrow">Prochaine revue</dt><dd class="mt-1"><nx-badge [tone]="review(p).tone">{{ p.reviewAt | date: 'dd MMM y' }} · {{ review(p).text }}</nx-badge></dd></div>
        </dl>
        <h3 class="eyebrow mt-7 mb-3">Historique des versions et revues</h3>
        @if (!history().length) { <p class="rounded-xl bg-surface-2 p-4 text-[13px] text-muted">Aucun événement enregistré dans cette session pour cette procédure. Version actuelle : {{ p.version }} ({{ p.updatedAt | date: 'dd MMM y' }}).</p> }
        <ol class="space-y-3 border-l border-line pl-4">
          @for (e of history(); track e.id) {
            <li class="relative"><i class="absolute top-1.5 -left-[21px] size-2.5 rounded-full bg-brand ring-4 ring-surface"></i>
              <p class="text-[13px] font-semibold text-ink">{{ e.action }}</p><p class="text-xs text-muted">{{ e.userName }} · {{ e.at | ago }}@if (e.context) { · {{ e.context }} }</p></li>
          }
        </ol>
      }
      <div footer class="flex w-full flex-wrap items-center justify-between gap-2">
        @if (registry.canManage() && selected(); as p) {
          <button type="button" class="btn btn-ghost btn-sm text-danger" (click)="remove(p)"><nx-icon name="trash2" [size]="14" />Supprimer</button>
          <div class="flex flex-wrap gap-2">
            @if (p.status !== 'retired') { <button type="button" class="btn btn-secondary btn-sm" (click)="retire(p)">Retirer</button> }
            <button type="button" class="btn btn-secondary btn-sm" (click)="markReviewed(p)"><nx-icon name="check" [size]="14" />Revue effectuée</button>
            <button type="button" class="btn btn-primary btn-sm" (click)="newVersion(p)"><nx-icon name="refresh-cw" [size]="14" />Nouvelle version</button>
          </div>
        } @else { <button type="button" class="btn btn-secondary" (click)="drawerOpen.set(false)">Fermer</button> }
      </div>
    </nx-drawer>

    <nx-modal [(open)]="formOpen" [title]="editing() ? 'Modifier la procédure' : 'Nouvelle procédure'" [width]="600">
      <form [formGroup]="form" id="procedure-form" class="grid gap-4 sm:grid-cols-2" (ngSubmit)="save()">
        <div><label class="label" for="pr-code">Code <span class="text-danger">*</span></label><input id="pr-code" class="input mono" formControlName="code" placeholder="PRO-DOU-10" />
          @if (f.code.invalid && f.code.touched) { <p class="error mt-1">Code requis.</p> }</div>
        <div><label class="label" for="pr-cat">Catégorie</label><select id="pr-cat" class="select" formControlName="category">@for (c of categories; track c) { <option [value]="c">{{ categoryLabel[c] }}</option> }</select></div>
        <div class="sm:col-span-2"><label class="label" for="pr-title">Intitulé <span class="text-danger">*</span></label><input id="pr-title" class="input" formControlName="title" />
          @if (f.title.invalid && f.title.touched) { <p class="error mt-1">Intitulé requis (5 caractères minimum).</p> }</div>
        <div><label class="label" for="pr-owner">Responsable</label><select id="pr-owner" class="select" formControlName="owner">@for (u of identity.staff(); track u.id) { <option [value]="u.id">{{ u.firstName }} {{ u.lastName }}</option> }</select></div>
        <div><label class="label" for="pr-status">Statut</label><select id="pr-status" class="select" formControlName="status"><option value="draft">Brouillon</option><option value="active">Active</option><option value="review">En revue</option><option value="retired">Retirée</option></select></div>
        <div><label class="label" for="pr-review">Prochaine revue <span class="text-danger">*</span></label><input id="pr-review" type="date" class="input" formControlName="reviewAt" />
          @if (f.reviewAt.invalid && f.reviewAt.touched) { <p class="error mt-1">Date de revue requise.</p> }</div>
      </form>
      <div footer><button type="button" class="btn btn-secondary" (click)="formOpen.set(false)">Annuler</button><button type="submit" form="procedure-form" class="btn btn-primary">{{ editing() ? 'Enregistrer' : 'Créer la procédure' }}</button></div>
    </nx-modal>
  `,
})
export class ProceduresPage {
  protected readonly core = inject(ComplianceService);
  protected readonly registry = inject(ComplianceRegistry);
  protected readonly identity = inject(IdentityService);
  private readonly audit = inject(AuditService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  protected readonly categoryLabel = CATEGORY_LABEL;
  protected readonly categories = Object.keys(CATEGORY_LABEL) as Procedure['category'][];
  protected readonly status = signal('all');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<Procedure | null>(null);

  protected readonly columns: Column<Procedure>[] = [
    { key: 'code', label: 'Code', value: (p) => p.code, sortable: true, width: '110px' },
    { key: 'title', label: 'Procédure', value: (p) => p.title, sortable: true },
    { key: 'category', label: 'Catégorie', value: (p) => CATEGORY_LABEL[p.category], sortable: true, hideBelow: 'md' },
    { key: 'owner', label: 'Responsable', value: (p) => this.identity.fullName(p.owner), hideBelow: 'lg' },
    { key: 'version', label: 'Version', value: (p) => p.version, hideBelow: 'sm', width: '80px' },
    { key: 'status', label: 'Statut', value: (p) => p.status, sortable: true },
    { key: 'review', label: 'Prochaine revue', value: (p) => p.reviewAt, sortable: true, hideBelow: 'sm' },
    { key: 'actions', label: '', align: 'right', width: '90px' },
  ];

  protected readonly form = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(5)] }),
    category: new FormControl<Procedure['category']>('douane', { nonNullable: true }),
    owner: new FormControl('', { nonNullable: true }),
    status: new FormControl<Procedure['status']>('draft', { nonNullable: true }),
    reviewAt: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  protected readonly f = this.form.controls;

  protected readonly statusOptions = computed<ChipOption[]>(() => {
    const all = this.core.procedures();
    return [{ key: 'all', label: 'Toutes', count: all.length }, ...(['active', 'review', 'draft', 'retired'] as const).map((k) => ({
      key: k, label: { active: 'Actives', review: 'En revue', draft: 'Brouillons', retired: 'Retirées' }[k], count: all.filter((p) => p.status === k).length,
    }))];
  });
  protected readonly rows = computed(() => this.core.procedures().filter((p) => this.status() === 'all' || p.status === this.status()));
  protected readonly selected = computed(() => this.core.procedureStore.byId(this.selectedId()) ?? null);
  protected readonly history = computed(() => {
    const id = this.selectedId();
    return this.audit.events().filter((e) => e.resourceType === 'procédure' && e.resourceId === id).slice(0, 10);
  });

  constructor() {
    effect(() => { if (!this.drawerOpen()) untracked(() => this.selectedId.set(null)); });
  }

  protected review(p: Procedure) { return dueLabel(p.reviewAt); }
  protected select(p: Procedure): void { this.selectedId.set(p.id); this.drawerOpen.set(true); }

  protected openForm(p?: Procedure): void {
    this.editing.set(p ?? null);
    this.form.reset(p
      ? { code: p.code, title: p.title, category: p.category, owner: p.owner, status: p.status, reviewAt: p.reviewAt }
      : { code: '', title: '', category: 'douane', owner: this.identity.staff()[0]?.id ?? '', status: 'draft', reviewAt: addDaysStr(todayStr(), 180) });
    this.formOpen.set(true);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const saved = this.registry.saveProcedure({ ...v, code: v.code.trim().toUpperCase(), title: v.title.trim() }, this.editing()?.id);
    this.toast.success(this.editing() ? 'Procédure modifiée' : 'Procédure créée', `${saved.code} — version ${saved.version}`);
    this.formOpen.set(false);
  }

  protected newVersion(p: Procedure): void {
    this.registry.publishVersion(p.id);
    this.toast.success('Nouvelle version publiée', `${p.code} est passée en version ${this.core.procedureStore.byId(p.id)?.version}.`);
  }

  protected markReviewed(p: Procedure): void {
    this.registry.completeReview(p.id);
    this.toast.success('Revue enregistrée', 'Prochaine revue planifiée dans 12 mois.');
  }

  protected async retire(p: Procedure): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Retirer la procédure ?', message: `${p.code} ne sera plus applicable. Elle reste consultable dans le registre.`, confirmLabel: 'Retirer', tone: 'danger' }))) return;
    this.registry.setProcedureStatus(p.id, 'retired');
    this.toast.info('Procédure retirée', p.code);
  }

  protected async remove(p: Procedure): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Supprimer la procédure ?', message: `${p.code} — ${p.title} sera définitivement supprimée du registre.`, confirmLabel: 'Supprimer', tone: 'danger' }))) return;
    this.registry.deleteProcedure(p.id);
    this.drawerOpen.set(false);
    this.toast.success('Procédure supprimée', p.code);
  }
}
