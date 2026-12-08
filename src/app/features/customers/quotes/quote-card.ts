import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MODE_LABEL, Quote, QuoteStatus } from '../../../core/models/operations.model';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { OperationsService } from '../../../core/services/operations.service';
import { NX_UI } from '../../../shared/ui';
import { modeIcon } from '../../portal/tracking';
import { QUOTE_COLUMNS } from '../customers.service';

/** Carte d'un devis dans le pipeline (glissable, actions de chiffrage et de transformation). */
@Component({
  selector: 'nx-quote-card',
  imports: [DatePipe, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <article class="rounded-xl border border-line bg-surface p-3 shadow-card transition-shadow hover:shadow-pop" [class.cursor-grab]="canWrite()">
      <div class="flex items-start justify-between gap-2">
        <b class="mono text-[12.5px] text-ink">{{ quote().reference }}</b>
        @if (quote().source === 'portal') { <nx-badge tone="cyan">Portail</nx-badge> }
      </div>
      <p class="mt-1 truncate text-[13px] font-semibold text-ink">{{ clientName() }}</p>
      <p class="flex items-center gap-1.5 truncate text-xs text-muted"><nx-icon [name]="icon()" [size]="13" />{{ quote().originLabel }} → {{ quote().destinationLabel }}</p>
      <p class="mt-0.5 truncate text-xs text-faint">{{ quote().goods ?? quote().subject }} · {{ modeLabel[quote().mode] }}</p>
      <div class="mt-2.5 flex items-end justify-between gap-2">
        @if (quote().amountXof) { <b class="mono text-[13px] text-ink">{{ quote().amountXof | xof: 'compact' }}</b> } @else { <span class="text-xs font-medium text-warning">À chiffrer</span> }
        <span class="text-[11px] text-muted">Valide {{ quote().validUntil | date: 'dd MMM' }}</span>
      </div>
      <div class="mt-3 flex items-center gap-1.5 border-t border-line pt-2.5">
        <nx-avatar [text]="owner()" [size]="22" color="#64748B" />
        <span class="flex-1"></span>
        @if (canWrite()) {
          @if (priceable()) { <button type="button" class="btn btn-secondary btn-sm !h-7 !px-2.5" (click)="price.emit(quote())">Chiffrer</button> }
          @if (quote().status === 'accepted') {
            <button type="button" class="btn btn-primary btn-sm !h-7 !px-2.5" [disabled]="!canConvert()" [attr.title]="canConvert() ? null : 'Droit d’écriture sur Operations requis'" (click)="convert.emit(quote())">Créer le dossier</button>
          }
          <select class="select select-sm !h-7 !w-auto !py-0 !text-xs" aria-label="Déplacer le devis" [value]="quote().status" (change)="onMove($any($event.target))">
            @for (c of columns; track c.status) { <option [value]="c.status" [selected]="c.status === quote().status">{{ c.label }}</option> }
          </select>
        }
      </div>
    </article>
  `,
})
export class QuoteCard {
  private readonly ops = inject(OperationsService);
  private readonly identity = inject(IdentityService);

  readonly quote = input.required<Quote>();
  readonly canWrite = input(false);
  readonly canConvert = input(false);
  readonly price = output<Quote>();
  readonly convert = output<Quote>();
  readonly move = output<{ quote: Quote; status: QuoteStatus }>();

  protected readonly columns = QUOTE_COLUMNS;
  protected readonly modeLabel = MODE_LABEL;
  protected readonly clientName = computed(() => this.ops.clientName(this.quote().clientId));
  protected readonly icon = computed(() => modeIcon(this.quote().mode));
  protected readonly owner = computed(() => this.identity.initials(this.quote().assignedTo));
  protected onMove(select: HTMLSelectElement): void {
    const status = select.value as QuoteStatus;
    select.value = this.quote().status;
    this.move.emit({ quote: this.quote(), status });
  }

  protected readonly priceable = computed(() => ['new', 'in_progress', 'sent'].includes(this.quote().status));
}
