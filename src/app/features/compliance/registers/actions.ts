import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActionPlan } from '../../../core/models/compliance.model';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { ComplianceService } from '../../../core/services/compliance.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { daysUntil } from '../shared/compliance-helpers';
import { ComplianceRegistry } from '../shared/compliance-registry.service';
import { ChipOption, FilterChips } from '../shared/filter-chips';
import { ActionFormModal } from './action-form-modal';

@Component({
  selector: 'cp-action-plans',
  imports: [...NX_UI, DatePipe, FilterChips, ActionFormModal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Compliance" title="Plans d’action" subtitle="Actions correctives et préventives : ajustez la progression, suivez les échéances et reliez-les aux non-conformités.">
        @if (registry.canManage()) { <button type="button" class="btn btn-primary" (click)="formOpen.set(true)"><nx-icon name="plus" [size]="16" />Nouvelle action</button> }
      </nx-page-header>

      <section class="mb-5 grid gap-4 sm:grid-cols-3">
        <nx-stat label="Actions en cours" [value]="counts().running" icon="target" tone="info" hint="Planifiées ou en cours" />
        <nx-stat label="En retard" [value]="counts().late" icon="clock" [tone]="counts().late ? 'danger' : 'success'" hint="Échéance dépassée" />
        <nx-stat label="Avancement moyen" [value]="counts().avg" unit="%" icon="trending-up" tone="cyan" hint="Toutes actions ouvertes" />
      </section>

      <nx-table [columns]="columns" [rows]="rows()" [loading]="core.loading()" searchPlaceholder="Rechercher une action…" emptyIcon="target" emptyTitle="Aucune action" emptyText="Aucune action ne correspond à ce filtre.">
        <div toolbar class="flex w-full flex-wrap items-center gap-2"><cp-filter-chips [options]="options()" [(value)]="filter" label="Statut" /></div>
        <ng-template nxCell="title" let-row><div><p class="font-medium text-ink">{{ row.title }}</p>@if (ncRef(row); as ref) { <p class="mono text-xs text-brand">{{ ref }}</p> }</div></ng-template>
        <ng-template nxCell="dueAt" let-row><span class="mono" [class.text-danger]="isLate(row)">{{ row.dueAt | date: 'dd MMM y' }}</span></ng-template>
        <ng-template nxCell="progress" let-row>
          <div class="flex min-w-44 items-center gap-3">
            @if (registry.canManage() && row.status !== 'done') {
              <input type="range" min="0" max="100" step="5" class="h-1.5 w-full cursor-pointer accent-[var(--brand)]" [value]="row.progress" [attr.aria-label]="'Progression de ' + row.title" (change)="setProgress(row, +$any($event.target).value)" />
            } @else { <nx-progress [value]="row.progress" /> }
            <span class="mono w-10 text-right text-xs font-semibold text-ink">{{ row.progress }}%</span>
          </div>
        </ng-template>
        <ng-template nxCell="status" let-row><nx-status kind="action" [value]="row.status" /></ng-template>
        <ng-template nxCell="actions" let-row>
          @if (registry.canManage()) {
            <div class="flex justify-end gap-1">
              @if (row.status !== 'done') { <button type="button" class="btn btn-soft btn-sm" (click)="complete(row)"><nx-icon name="check" [size]="14" />Terminer</button> }
              <button type="button" class="btn btn-ghost btn-icon btn-sm text-danger" aria-label="Supprimer l’action" (click)="remove(row)"><nx-icon name="trash2" [size]="15" /></button>
            </div>
          }
        </ng-template>
      </nx-table>
    </div>

    <cp-action-form-modal [(open)]="formOpen" />
  `,
})
export class ActionPlansPage {
  protected readonly core = inject(ComplianceService);
  protected readonly registry = inject(ComplianceRegistry);
  private readonly identity = inject(IdentityService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  protected readonly filter = signal('open');
  protected readonly formOpen = signal(false);

  protected readonly columns: Column<ActionPlan>[] = [
    { key: 'title', label: 'Action', value: (a) => `${a.title} ${this.ncRef(a) ?? ''}`, sortable: true },
    { key: 'owner', label: 'Responsable', value: (a) => this.identity.fullName(a.ownerId), hideBelow: 'lg' },
    { key: 'dueAt', label: 'Échéance', value: (a) => a.dueAt, sortable: true, hideBelow: 'sm' },
    { key: 'progress', label: 'Progression', value: (a) => a.progress, sortable: true },
    { key: 'status', label: 'Statut', value: (a) => a.status, sortable: true },
    { key: 'actions', label: '', align: 'right', width: '150px' },
  ];

  protected readonly counts = computed(() => {
    const open = this.core.actionPlans().filter((a) => a.status !== 'done');
    return { running: open.length, late: open.filter((a) => a.status === 'late' || daysUntil(a.dueAt) < 0).length, avg: open.length ? Math.round(open.reduce((n, a) => n + a.progress, 0) / open.length) : 100 };
  });
  protected readonly options = computed<ChipOption[]>(() => {
    const all = this.core.actionPlans();
    const n = (s: ActionPlan['status']) => all.filter((a) => a.status === s).length;
    return [
      { key: 'open', label: 'Ouvertes', count: all.length - n('done') }, { key: 'late', label: 'En retard', count: n('late') }, { key: 'in_progress', label: 'En cours', count: n('in_progress') },
      { key: 'planned', label: 'Planifiées', count: n('planned') }, { key: 'done', label: 'Terminées', count: n('done') }, { key: 'all', label: 'Toutes', count: all.length },
    ];
  });
  protected readonly rows = computed(() => {
    const f = this.filter();
    return this.core.actionPlans().filter((a) => f === 'all' || (f === 'open' ? a.status !== 'done' : a.status === f));
  });

  protected ncRef(a: ActionPlan): string | null { return a.nonConformityId ? this.core.ncStore.byId(a.nonConformityId)?.reference ?? null : null; }
  protected isLate(a: ActionPlan): boolean { return a.status !== 'done' && daysUntil(a.dueAt) < 0; }

  protected setProgress(a: ActionPlan, value: number): void {
    this.registry.setActionProgress(a.id, value);
    if (value >= 100) this.toast.success('Action terminée', a.title);
    else this.toast.info('Progression mise à jour', `${a.title} — ${value}%`);
  }

  protected async complete(a: ActionPlan): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Marquer comme terminée ?', message: `« ${a.title} » passera à 100 % d’avancement.`, confirmLabel: 'Terminer' }))) return;
    this.setProgress(a, 100);
  }

  protected async remove(a: ActionPlan): Promise<void> {
    if (!(await this.confirm.ask({ title: 'Supprimer l’action ?', message: `« ${a.title} » sera définitivement supprimée.`, confirmLabel: 'Supprimer', tone: 'danger' }))) return;
    this.registry.deleteAction(a.id);
    this.toast.success('Action supprimée', a.title);
  }
}
