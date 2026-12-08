import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { ValidationRequest } from '../../../core/models/compliance.model';
import { ComplianceService } from '../../../core/services/compliance.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI, TabItem } from '../../../shared/ui';
import { ChipOption, FilterChips } from '../shared/filter-chips';
import { VALIDATION_TYPE_META } from '../shared/compliance-helpers';
import { DecisionModal } from './decision-modal';
import { ValidationCard } from './validation-card';
import { ValidationRequestModal } from './validation-request-modal';

@Component({
  selector: 'cp-validations',
  imports: [...NX_UI, FilterChips, ValidationCard, DecisionModal, ValidationRequestModal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Compliance" title="Workflows de validation" subtitle="Dépenses, dossiers sensibles, documents et opérations : chaque demande suit un circuit multi-niveaux tracé dans le journal d’audit.">
        <button type="button" class="btn btn-primary" (click)="requestOpen.set(true)"><nx-icon name="plus" [size]="16" />Soumettre une demande</button>
      </nx-page-header>

      <nx-tabs [tabs]="tabs()" [(active)]="tab" />

      <div class="my-4 flex flex-wrap items-center gap-3">
        <label class="relative min-w-52 flex-1 sm:max-w-xs">
          <nx-icon name="search" [size]="16" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
          <input class="input input-sm !pl-9" type="search" placeholder="Rechercher une demande…" [value]="query()" (input)="query.set($any($event.target).value)" />
        </label>
        <cp-filter-chips [options]="typeOptions()" [(value)]="type" label="Type de validation" />
      </div>

      @if (core.loading()) {
        <div class="space-y-4"><nx-skeleton variant="block" [height]="220" /><nx-skeleton variant="block" [height]="220" /></div>
      } @else if (!visible().length) {
        <div class="card"><nx-empty icon="check-check" title="Aucune demande dans cette vue" [text]="emptyText()">
          <button type="button" class="btn btn-secondary btn-sm" (click)="requestOpen.set(true)">Soumettre une demande</button>
        </nx-empty></div>
      } @else {
        <div class="space-y-4">
          @for (v of visible(); track v.id) {
            <cp-validation-card [v]="v" [highlight]="focus() === v.id" (approve)="decide(v, 'approve')" (reject)="decide(v, 'reject')" />
          }
        </div>
      }
    </div>

    <cp-decision-modal [(open)]="decisionOpen" [request]="current()" [mode]="mode()" (decided)="apply($event)" />
    <cp-validation-request-modal [(open)]="requestOpen" />
  `,
})
export class ValidationsPage {
  protected readonly core = inject(ComplianceService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);

  protected readonly tab = signal('mine');
  protected readonly type = signal('all');
  protected readonly query = signal('');
  protected readonly requestOpen = signal(false);
  protected readonly decisionOpen = signal(false);
  protected readonly current = signal<ValidationRequest | null>(null);
  protected readonly mode = signal<'approve' | 'reject'>('approve');

  private readonly params = toSignal(this.route.queryParamMap);
  protected readonly focus = computed(() => this.params()?.get('focus') ?? null);

  private readonly processed = computed(() => this.core.validations().filter((v) => v.status !== 'pending'));
  protected readonly tabs = computed<TabItem[]>(() => [
    { key: 'mine', label: 'À traiter par moi', icon: 'user-check', count: this.core.myPendingValidations().length },
    { key: 'pending', label: 'En attente', icon: 'hourglass', count: this.core.pendingValidations().length },
    { key: 'done', label: 'Traitées', icon: 'check-check', count: this.processed().length },
  ]);

  protected readonly typeOptions = computed<ChipOption[]>(() => [
    { key: 'all', label: 'Tous' },
    ...Object.entries(VALIDATION_TYPE_META).map(([key, m]) => ({ key, label: m.label, count: this.core.validations().filter((v) => v.type === key).length })),
  ]);

  protected readonly visible = computed(() => {
    const t = this.tab();
    const q = this.query().trim().toLowerCase();
    const base = t === 'mine' ? this.core.myPendingValidations() : t === 'pending' ? this.core.pendingValidations() : this.processed();
    return base.filter((v) => (this.type() === 'all' || v.type === this.type()) && (!q || `${v.title} ${v.description} ${v.resourceLabel}`.toLowerCase().includes(q)));
  });

  protected readonly emptyText = computed(() => this.tab() === 'mine' ? 'Aucune demande n’attend votre décision pour le moment.' : 'Modifiez vos filtres ou soumettez une nouvelle demande.');

  constructor() {
    // Depuis le tableau de bord : ouvre l'onglet qui contient la demande ciblée.
    effect(() => {
      const id = this.focus();
      const list = this.core.validations();
      if (!id) return;
      const v = list.find((x) => x.id === id);
      if (v) untracked(() => this.tab.set(v.status !== 'pending' ? 'done' : this.core.canAct(v) ? 'mine' : 'pending'));
    });
  }

  protected decide(v: ValidationRequest, mode: 'approve' | 'reject'): void {
    this.current.set(v);
    this.mode.set(mode);
    this.decisionOpen.set(true);
  }

  protected apply(e: { id: string; approved: boolean; comment: string }): void {
    const before = this.core.validations().find((v) => v.id === e.id);
    if (!before || !this.core.canAct(before)) {
      this.toast.error('Action non autorisée', 'Votre niveau hiérarchique ne permet pas de traiter cette demande.');
      return;
    }
    if (e.approved) this.core.approve(e.id, e.comment || undefined);
    else this.core.reject(e.id, e.comment);
    const after = this.core.validations().find((v) => v.id === e.id);
    if (!after) return;
    if (after.status === 'approved') this.toast.success('Demande approuvée', 'Validation finale : la ressource a été mise à jour.');
    else if (after.status === 'rejected') this.toast.warning('Demande rejetée', 'Le demandeur a été notifié.');
    else this.toast.success(`Niveau ${before.currentLevel} validé`, `Transmise au niveau ${after.currentLevel} (${after.levels[after.currentLevel - 1].label}).`);
  }
}
