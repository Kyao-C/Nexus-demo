import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Control } from '../../../core/models/compliance.model';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { ComplianceService } from '../../../core/services/compliance.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { addDaysStr, daysUntil, todayStr } from '../shared/compliance-helpers';
import { ComplianceRegistry } from '../shared/compliance-registry.service';
import { ChipOption, FilterChips } from '../shared/filter-chips';

type RunResult = 'pass' | 'partial' | 'fail';

@Component({
  selector: 'cp-controls',
  imports: [...NX_UI, DatePipe, ReactiveFormsModule, FilterChips],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Compliance" title="Contrôles internes" subtitle="Planning des contrôles récurrents. L’exécution met à jour le résultat, reprogramme la prochaine échéance et alimente le journal d’audit.">
        @if (registry.canManage()) { <button type="button" class="btn btn-primary" (click)="openForm()"><nx-icon name="plus" [size]="16" />Planifier un contrôle</button> }
      </nx-page-header>

      <section class="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <nx-stat label="Contrôles planifiés" [value]="core.controls().length" icon="list-checks" tone="info" hint="Au registre" />
        <nx-stat label="À exécuter sous 7 jours" [value]="stats().due" icon="calendar-clock" [tone]="stats().due ? 'warning' : 'success'" hint="Échéance proche ou dépassée" />
        <nx-stat label="Taux de conformité" [value]="stats().rate" unit="%" icon="shield-check" [tone]="stats().rate >= 80 ? 'success' : 'warning'" hint="Dernières exécutions" />
        <nx-stat label="Non conformes" [value]="stats().failed" icon="triangle-alert" [tone]="stats().failed ? 'danger' : 'success'" hint="Dernier résultat" />
      </section>

      <nx-table [columns]="columns" [rows]="rows()" [loading]="core.loading()" searchPlaceholder="Rechercher un contrôle…" emptyIcon="list-checks" emptyTitle="Aucun contrôle" emptyText="Aucun contrôle ne correspond à ce filtre.">
        <div toolbar class="flex w-full flex-wrap items-center gap-2"><cp-filter-chips [options]="options()" [(value)]="filter" label="Filtre" /></div>
        <ng-template nxCell="title" let-row><div><p class="font-medium text-ink">{{ row.title }}</p><p class="text-xs text-muted">{{ row.scope }} · {{ row.frequency }}</p></div></ng-template>
        <ng-template nxCell="lastRunAt" let-row>@if (row.lastRunAt) { <span class="mono">{{ row.lastRunAt | date: 'dd MMM y' }}</span> } @else { <span class="text-muted">Jamais</span> }</ng-template>
        <ng-template nxCell="nextRunAt" let-row><span class="mono" [class.text-danger]="late(row)">{{ row.nextRunAt | date: 'dd MMM y' }}</span>@if (late(row)) { <span class="ml-1 text-[11px] font-semibold text-danger">en retard</span> }</ng-template>
        <ng-template nxCell="result" let-row><nx-status kind="control" [value]="row.result" /></ng-template>
        <ng-template nxCell="actions" let-row>
          <div class="flex justify-end gap-1">
            @if (registry.canManage()) {
              <button type="button" class="btn btn-soft btn-sm" (click)="openRun(row)"><nx-icon name="play" [size]="14" />Exécuter</button>
              <button type="button" class="btn btn-ghost btn-icon btn-sm text-danger" aria-label="Supprimer le contrôle" (click)="remove(row)"><nx-icon name="trash2" [size]="15" /></button>
            }
          </div>
        </ng-template>
      </nx-table>
    </div>

    <nx-modal [(open)]="runOpen" title="Exécuter le contrôle" [subtitle]="target()?.title" [width]="500">
      <form id="run-form" [formGroup]="runForm" class="grid gap-4" (ngSubmit)="run()">
        <fieldset><legend class="label">Résultat du contrôle</legend>
          <div class="grid gap-2 sm:grid-cols-3">
            @for (o of results; track o.value) {
              <label class="flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-[13px] font-semibold transition" [class]="runForm.controls.result.value === o.value ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink hover:bg-surface-2'">
                <input type="radio" class="sr-only" formControlName="result" [value]="o.value" />{{ o.label }}
              </label>
            }
          </div>
        </fieldset>
        <div><label class="label" for="rn-note">Observations @if (runForm.controls.result.value !== 'pass') { <span class="text-danger">*</span> }</label>
          <textarea id="rn-note" class="textarea" rows="3" formControlName="note" placeholder="Constats, écarts, pièces examinées…"></textarea>
          @if (runForm.controls.note.invalid && runForm.controls.note.touched) { <p class="error mt-1">Précisez les écarts constatés.</p> }</div>
        @if (runForm.controls.result.value === 'fail') { <p class="flex items-start gap-2 rounded-xl bg-danger/8 p-3 text-xs text-danger"><nx-icon name="triangle-alert" [size]="15" />Un échec ouvre automatiquement une non-conformité assignée au responsable du contrôle.</p> }
      </form>
      <div footer><button type="button" class="btn btn-secondary" (click)="runOpen.set(false)">Annuler</button><button type="submit" form="run-form" class="btn btn-primary">Enregistrer le résultat</button></div>
    </nx-modal>

    <nx-modal [(open)]="formOpen" title="Planifier un contrôle" [width]="540">
      <form id="control-form" [formGroup]="form" class="grid gap-4 sm:grid-cols-2" (ngSubmit)="save()">
        <div class="sm:col-span-2"><label class="label" for="ct-title">Intitulé <span class="text-danger">*</span></label><input id="ct-title" class="input" formControlName="title" />
          @if (f.title.invalid && f.title.touched) { <p class="error mt-1">Intitulé requis (5 caractères minimum).</p> }</div>
        <div><label class="label" for="ct-scope">Périmètre <span class="text-danger">*</span></label><input id="ct-scope" class="input" formControlName="scope" placeholder="Douane, Finance…" />
          @if (f.scope.invalid && f.scope.touched) { <p class="error mt-1">Périmètre requis.</p> }</div>
        <div><label class="label" for="ct-freq">Fréquence</label><select id="ct-freq" class="select" formControlName="frequency"><option value="quotidien">Quotidien</option><option value="hebdomadaire">Hebdomadaire</option><option value="mensuel">Mensuel</option><option value="trimestriel">Trimestriel</option></select></div>
        <div><label class="label" for="ct-owner">Responsable</label><select id="ct-owner" class="select" formControlName="ownerId">@for (u of identity.staff(); track u.id) { <option [value]="u.id">{{ u.firstName }} {{ u.lastName }}</option> }</select></div>
        <div><label class="label" for="ct-next">Première exécution <span class="text-danger">*</span></label><input id="ct-next" type="date" class="input" formControlName="nextRunAt" />
          @if (f.nextRunAt.invalid && f.nextRunAt.touched) { <p class="error mt-1">Date requise.</p> }</div>
      </form>
      <div footer><button type="button" class="btn btn-secondary" (click)="formOpen.set(false)">Annuler</button><button type="submit" form="control-form" class="btn btn-primary">Planifier</button></div>
    </nx-modal>
  `,
})
export class ControlsPage {
  protected readonly core = inject(ComplianceService);
  protected readonly registry = inject(ComplianceRegistry);
  protected readonly identity = inject(IdentityService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  protected readonly results: { value: RunResult; label: string }[] = [{ value: 'pass', label: 'Conforme' }, { value: 'partial', label: 'Partiel' }, { value: 'fail', label: 'Non conforme' }];
  protected readonly filter = signal('all');
  protected readonly runOpen = signal(false);
  protected readonly formOpen = signal(false);
  protected readonly target = signal<Control | null>(null);

  protected readonly columns: Column<Control>[] = [
    { key: 'title', label: 'Contrôle', value: (c) => `${c.title} ${c.scope}`, sortable: true },
    { key: 'owner', label: 'Responsable', value: (c) => this.identity.fullName(c.ownerId), hideBelow: 'lg' },
    { key: 'lastRunAt', label: 'Dernière exécution', value: (c) => c.lastRunAt, sortable: true, hideBelow: 'md' },
    { key: 'nextRunAt', label: 'Prochaine échéance', value: (c) => c.nextRunAt, sortable: true },
    { key: 'result', label: 'Résultat', value: (c) => c.result, sortable: true },
    { key: 'actions', label: '', align: 'right', width: '150px' },
  ];

  protected readonly runForm = new FormGroup({
    result: new FormControl<RunResult>('pass', { nonNullable: true }),
    note: new FormControl('', { nonNullable: true }),
  });
  protected readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(5)] }),
    scope: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    frequency: new FormControl<Control['frequency']>('mensuel', { nonNullable: true }),
    ownerId: new FormControl('', { nonNullable: true }),
    nextRunAt: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  protected readonly f = this.form.controls;

  protected readonly stats = computed(() => {
    const list = this.core.controls();
    const done = list.filter((c) => c.result !== 'planned');
    return {
      due: list.filter((c) => daysUntil(c.nextRunAt) <= 7).length,
      failed: list.filter((c) => c.result === 'fail').length,
      rate: done.length ? Math.round((done.filter((c) => c.result === 'pass').length / done.length) * 100) : 100,
    };
  });
  protected readonly options = computed<ChipOption[]>(() => {
    const all = this.core.controls();
    return [
      { key: 'all', label: 'Tous', count: all.length }, { key: 'due', label: 'À exécuter (7 j)', count: this.stats().due },
      { key: 'fail', label: 'Non conformes', count: all.filter((c) => c.result === 'fail').length }, { key: 'pass', label: 'Conformes', count: all.filter((c) => c.result === 'pass').length },
    ];
  });
  protected readonly rows = computed(() => {
    const f = this.filter();
    return [...this.core.controls()].sort((a, b) => a.nextRunAt.localeCompare(b.nextRunAt)).filter((c) => f === 'all' || (f === 'due' ? daysUntil(c.nextRunAt) <= 7 : c.result === f));
  });

  protected late(c: Control): boolean { return daysUntil(c.nextRunAt) < 0; }

  protected openRun(c: Control): void {
    this.target.set(c);
    this.runForm.reset({ result: 'pass', note: '' });
    this.runOpen.set(true);
  }

  protected run(): void {
    const c = this.target();
    const v = this.runForm.getRawValue();
    if (v.result !== 'pass' && v.note.trim().length < 5) {
      this.runForm.controls.note.setErrors({ required: true });
      this.runForm.controls.note.markAsTouched();
      return;
    }
    if (!c) return;
    const nc = this.registry.runControl(c.id, v.result, v.note.trim());
    this.runOpen.set(false);
    if (nc) this.toast.warning('Contrôle non conforme', `Non-conformité ${nc.reference} ouverte automatiquement.`);
    else this.toast.success('Contrôle enregistré', `${c.title} — ${this.results.find((r) => r.value === v.result)?.label}.`);
  }

  protected openForm(): void {
    this.form.reset({ title: '', scope: '', frequency: 'mensuel', ownerId: this.identity.staff()[0]?.id ?? '', nextRunAt: addDaysStr(todayStr(), 7) });
    this.formOpen.set(true);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const c = this.registry.createControl({ ...v, title: v.title.trim(), scope: v.scope.trim() });
    this.toast.success('Contrôle planifié', c.title);
    this.formOpen.set(false);
  }

  protected async remove(c: Control): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Supprimer le contrôle ?', message: `« ${c.title} » sera retiré du planning.`, confirmLabel: 'Supprimer', tone: 'danger' }))) return;
    this.registry.deleteControl(c.id);
    this.toast.success('Contrôle supprimé', c.title);
  }
}
