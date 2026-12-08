import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Quote, QuoteStatus } from '../../../core/models/operations.model';
import { OperationsService } from '../../../core/services/operations.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { FunnelStage, NX_UI, formatXof } from '../../../shared/ui';
import { CustomerService, QUOTE_COLUMNS } from '../customers.service';
import { QuoteCard } from './quote-card';
import { QuoteCreateModal } from './quote-create-modal';
import { QuotePriceModal } from './quote-price-modal';

const COLOR: Record<QuoteStatus, string> = { new: 'var(--brand)', in_progress: 'var(--warning)', sent: 'var(--cyan)', accepted: 'var(--success)', rejected: 'var(--danger)' };

/** Pipeline commercial : KPI, entonnoir et tableau kanban (glisser-déposer ou liste de statuts). */
@Component({
  selector: 'nx-quotes-board',
  imports: [QuoteCard, QuoteCreateModal, QuotePriceModal, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <nx-stat label="Pipeline pondéré" [value]="customers.pipeline().weightedXof | xof: 'compact'" icon="target" tone="info" hint="Montant × probabilité d'étape" />
        <nx-stat label="Devis ouverts" [value]="customers.pipeline().openCount" icon="quote" tone="warning" [hint]="(customers.pipeline().openXof | xof: 'compact') + ' en jeu'" />
        <nx-stat label="Devis acceptés" [value]="customers.pipeline().acceptedXof | xof: 'compact'" icon="circle-check" tone="success" hint="Montant signé" />
        <nx-stat label="Taux de conversion" [value]="customers.pipeline().conversion" unit="%" icon="percent" tone="cyan" hint="Acceptés / décidés" />
      </div>
      <article class="card card-pad flex items-center gap-4">
        <nx-funnel [stages]="funnel()" [width]="120" [height]="110" />
        <ul class="min-w-0 flex-1 space-y-1 text-xs">
          @for (f of funnel(); track f.label) { <li class="flex items-center justify-between gap-2"><span class="flex items-center gap-1.5 truncate text-muted"><span class="size-2 shrink-0 rounded-full" [style.background]="f.color"></span>{{ f.label }}</span><b class="text-ink">{{ f.value }}</b></li> }
        </ul>
      </article>
    </div>

    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <p class="text-[13px] text-muted">{{ customers.quotes().length }} devis · glissez une carte vers une colonne pour changer son statut.</p>
      @if (canWrite()) { <button type="button" class="btn btn-primary btn-sm" (click)="createOpen.set(true)"><nx-icon name="plus" [size]="15" />Nouveau devis</button> }
    </div>

    @if (customers.loading()) {
      <nx-skeleton variant="cards" [count]="5" [height]="200" />
    } @else {
      <div class="-mx-1 flex gap-3 overflow-x-auto px-1 pb-3">
        @for (col of columns(); track col.status) {
          <section class="flex w-[290px] shrink-0 flex-col rounded-2xl border border-line bg-surface-2 transition-colors" [class.!border-brand]="dropTarget() === col.status"
            (dragover)="onDragOver($event, col.status)" (dragleave)="dropTarget.set(null)" (drop)="onDrop($event, col.status)">
            <header class="flex items-center gap-2 px-3.5 py-3">
              <span class="size-2.5 rounded-full" [style.background]="col.color"></span><b class="text-[13px] text-ink">{{ col.label }}</b>
              <span class="rounded-full bg-line px-1.5 text-[11px] font-semibold text-muted">{{ col.items.length }}</span>
              <span class="mono ml-auto text-xs text-muted">{{ col.total | xof: 'compact' }}</span>
            </header>
            <div class="flex min-h-24 flex-1 flex-col gap-2.5 px-2.5 pb-3">
              @for (q of col.items; track q.id) {
                <div [attr.draggable]="canWrite()" (dragstart)="dragId.set(q.id)" (dragend)="dragId.set(null); dropTarget.set(null)" [class.opacity-50]="dragId() === q.id">
                  <nx-quote-card [quote]="q" [canWrite]="canWrite()" [canConvert]="canConvert()" (price)="priceTarget.set($event); priceOpen.set(true)" (convert)="toShipment($event)" (move)="changeStatus($event.quote, $event.status)" />
                </div>
              } @empty { <p class="grid flex-1 place-items-center py-6 text-xs text-faint">Aucun devis</p> }
            </div>
          </section>
        }
      </div>
    }

    <nx-quote-create-modal [(open)]="createOpen" />
    <nx-quote-price-modal [(open)]="priceOpen" [quote]="priceTarget()" />
  `,
})
export class QuotesBoard {
  protected readonly customers = inject(CustomerService);
  private readonly ops = inject(OperationsService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly canWrite = input(false);
  readonly canConvert = input(false);

  protected readonly createOpen = signal(false);
  protected readonly priceOpen = signal(false);
  protected readonly priceTarget = signal<Quote | null>(null);
  protected readonly dragId = signal<string | null>(null);
  protected readonly dropTarget = signal<QuoteStatus | null>(null);

  protected readonly columns = computed(() => QUOTE_COLUMNS.map((c) => {
    const items = this.customers.quotes().filter((q) => q.status === c.status);
    return { ...c, color: COLOR[c.status], items, total: items.reduce((n, q) => n + q.amountXof, 0) };
  }));

  protected readonly funnel = computed<FunnelStage[]>(() => {
    const cols = this.columns();
    return cols.filter((c) => c.status !== 'rejected').map((c) => ({ label: c.label, value: c.items.length, color: c.color }));
  });

  protected onDragOver(e: DragEvent, status: QuoteStatus): void {
    if (!this.canWrite() || !this.dragId()) return;
    e.preventDefault();
    this.dropTarget.set(status);
  }

  protected onDrop(e: DragEvent, status: QuoteStatus): void {
    e.preventDefault();
    const q = this.customers.quoteStore.byId(this.dragId());
    this.dragId.set(null);
    this.dropTarget.set(null);
    if (q) void this.changeStatus(q, status);
  }

  protected async changeStatus(q: Quote, status: QuoteStatus): Promise<void> {
    if (q.status === status) return;
    if ((status === 'accepted' || status === 'rejected') && !(await this.confirmDecision(q, status))) return;
    this.customers.setQuoteStatus(q.id, status);
    const label = QUOTE_COLUMNS.find((c) => c.status === status)!.label;
    this.toast.success(`Devis ${q.reference} → ${label}`, status === 'sent' ? 'Le client en est informé dans son portail.' : undefined);
  }

  private confirmDecision(q: Quote, status: QuoteStatus): Promise<boolean> {
    const accepted = status === 'accepted';
    return this.confirm.ask({
      title: accepted ? `Marquer ${q.reference} comme accepté ?` : `Marquer ${q.reference} comme refusé ?`,
      message: `${this.ops.clientName(q.clientId)} — ${formatXof(q.amountXof)}. Cette décision est enregistrée dans le journal d'audit.`,
      confirmLabel: accepted ? 'Marquer accepté' : 'Marquer refusé',
      tone: accepted ? 'primary' : 'danger',
    });
  }

  /** Transformation en dossier : l'assistant de création est ouvert avec les données du devis. */
  protected toShipment(q: Quote): void {
    void this.router.navigate(['/app/operations/shipments/new'], {
      queryParams: { quoteId: q.id, clientId: q.clientId, origin: q.originLabel, destination: q.destinationLabel, mode: q.mode, goods: q.goods ?? q.subject, weightKg: q.weightKg, volumeM3: q.volumeM3 },
    });
  }
}
