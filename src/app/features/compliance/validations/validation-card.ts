import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ValidationLevel, ValidationRequest } from '../../../core/models/compliance.model';
import { AuthService } from '../../../core/services/auth.service';
import { ComplianceService } from '../../../core/services/compliance.service';
import { OperationsService } from '../../../core/services/operations.service';
import { NX_UI } from '../../../shared/ui';
import { VALIDATION_TYPE_META } from '../shared/compliance-helpers';

/** Carte détaillée d'une demande de validation avec stepper des niveaux. */
@Component({
  selector: 'cp-validation-card',
  imports: [...NX_UI, DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="card overflow-hidden" [class.ring-2]="highlight()" [class.ring-brand]="highlight()">
      <header class="flex flex-wrap items-start gap-3 px-5 py-4">
        <nx-tone-icon [icon]="meta().icon" [size]="40" [tone]="v().status === 'rejected' ? 'danger' : v().status === 'approved' ? 'success' : 'warning'" />
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="text-[14.5px] font-semibold text-ink">{{ v().title }}</h3>
            <nx-badge tone="info">{{ meta().label }}</nx-badge>
            <nx-status kind="validation" [value]="v().status" />
          </div>
          <p class="mt-1 text-[13px] text-muted">{{ v().description }}</p>
          <p class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            <span class="inline-flex items-center gap-1.5"><nx-icon name="user" [size]="13" />Demandé par {{ core.userName(v().requestedBy) }}</span>
            <span class="inline-flex items-center gap-1.5"><nx-icon name="clock" [size]="13" />{{ v().requestedAt | date: 'dd MMM y, HH:mm' }}</span>
            @if (link(); as l) { <a class="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline" [routerLink]="l"><nx-icon name="link" [size]="13" />{{ v().resourceLabel || 'Ressource liée' }}</a> }
            @else if (v().resourceLabel) { <span class="inline-flex items-center gap-1.5"><nx-icon name="link" [size]="13" />{{ v().resourceLabel }}</span> }
          </p>
        </div>
        @if (v().amountXof) { <div class="text-right"><p class="text-[11px] font-medium uppercase tracking-wide text-faint">Montant</p><p class="mono text-lg font-bold text-ink">{{ v().amountXof | xof: 'compact' }}</p></div> }
      </header>

      <div class="border-t border-line bg-surface-2 px-5 py-4">
        <p class="eyebrow mb-3">Circuit de validation · {{ v().levels.length }} niveaux</p>
        <ol class="grid gap-3" [style.grid-template-columns]="'repeat(auto-fit, minmax(190px, 1fr))'">
          @for (l of v().levels; track l.level; let last = $last) {
            <li class="relative rounded-xl border bg-surface p-3" [class]="levelBorder(l)">
              <div class="flex items-center gap-2.5">
                <span class="grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold" [class]="levelNode(l)">
                  @switch (l.status) {
                    @case ('approved') { <nx-icon name="check" [size]="14" [stroke]="2.5" /> }
                    @case ('rejected') { <nx-icon name="x" [size]="14" [stroke]="2.5" /> }
                    @default { {{ l.level }} }
                  }
                </span>
                <div class="min-w-0"><p class="truncate text-[13px] font-semibold text-ink">{{ l.label }}</p><nx-status kind="validation" [value]="l.status" /></div>
              </div>
              @if (l.userId) { <p class="mt-2 text-xs text-muted">{{ core.userName(l.userId) }}@if (l.at) { · {{ l.at | date: 'dd MMM, HH:mm' }} }</p> }
              @else if (l.status === 'pending') { <p class="mt-2 text-xs font-medium text-warning">Décision attendue</p> }
              @if (l.comment) { <p class="mt-2 rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs italic text-muted">« {{ l.comment }} »</p> }
            </li>
          }
        </ol>
      </div>

      @if (v().status === 'pending') {
        <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
          @if (canAct()) {
            <p class="text-xs text-muted">Votre décision est attendue au niveau {{ v().currentLevel }}.</p>
            <div class="flex gap-2">
              <button type="button" class="btn btn-danger btn-sm" (click)="reject.emit(v())"><nx-icon name="x" [size]="14" />Rejeter</button>
              <button type="button" class="btn btn-primary btn-sm" (click)="approve.emit(v())"><nx-icon name="check" [size]="14" />Approuver</button>
            </div>
          } @else {
            <p class="inline-flex items-center gap-2 text-xs text-muted"><nx-icon name="lock" [size]="13" />{{ reason() }}</p>
          }
        </footer>
      }
    </article>
  `,
})
export class ValidationCard {
  protected readonly core = inject(ComplianceService);
  private readonly auth = inject(AuthService);
  private readonly ops = inject(OperationsService);

  readonly v = input.required<ValidationRequest>();
  readonly highlight = input(false);
  readonly approve = output<ValidationRequest>();
  readonly reject = output<ValidationRequest>();

  protected readonly meta = computed(() => VALIDATION_TYPE_META[this.v().type]);
  protected readonly canAct = computed(() => this.core.canAct(this.v()));

  protected readonly reason = computed(() => {
    const v = this.v();
    if (v.requestedBy === this.auth.user()?.id) return 'Vous êtes à l’origine de cette demande : un autre valideur doit intervenir.';
    if (!this.auth.can('compliance:validate')) return 'Votre rôle ne vous permet pas de valider des demandes.';
    return `En attente du niveau ${v.currentLevel} — ${v.levels[v.currentLevel - 1]?.label}.`;
  });

  protected readonly link = computed<string[] | null>(() => {
    const v = this.v();
    const shipmentId = v.resourceType === 'shipment' ? v.resourceId
      : v.resourceType === 'expense' ? this.ops.expenses().find((e) => e.id === v.resourceId)?.shipmentId
        : this.ops.documents().find((d) => d.id === v.resourceId)?.shipmentId;
    return shipmentId ? ['/app/operations/shipments', shipmentId] : null;
  });

  protected levelNode(l: ValidationLevel): string {
    return { approved: 'bg-success text-white', rejected: 'bg-danger text-white', pending: 'bg-brand text-brand-ink ring-4 ring-brand/15', waiting: 'bg-line text-muted' }[l.status];
  }
  protected levelBorder(l: ValidationLevel): string {
    return { approved: 'border-success/40', rejected: 'border-danger/40', pending: 'border-brand/50', waiting: 'border-line' }[l.status];
  }
}
