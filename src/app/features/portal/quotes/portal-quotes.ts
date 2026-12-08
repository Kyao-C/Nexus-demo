import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MODE_LABEL, Quote } from '../../../core/models/operations.model';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { NX_UI, formatXof } from '../../../shared/ui';
import { CustomerService } from '../../customers/customers.service';
import { PortalService } from '../portal.service';
import { modeIcon } from '../tracking';
import { QuoteRequestModal } from '../ui/quote-request-modal';

@Component({
  selector: 'nx-portal-quotes',
  imports: [DatePipe, QuoteRequestModal, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Mes devis" subtitle="Demandez un devis pour une nouvelle expédition et suivez son traitement.">
        <button type="button" class="btn btn-primary" (click)="formOpen.set(true)"><nx-icon name="plus" [size]="16" />Nouvelle demande</button>
      </nx-page-header>

      @if (portal.loading()) {
        <nx-skeleton variant="cards" [count]="3" [height]="120" />
      } @else {
        <div class="grid gap-4 lg:grid-cols-2">
          @for (q of quotes(); track q.id) {
            <article class="card card-pad flex flex-col gap-4">
              <div class="flex items-start gap-3">
                <nx-tone-icon [icon]="icon(q.mode)" tone="info" [size]="42" />
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2"><b class="mono text-[14px] text-ink">{{ q.reference }}</b><nx-status kind="quote" [value]="q.status" /></div>
                  <p class="mt-0.5 truncate text-[13px] font-semibold text-ink">{{ q.originLabel }} → {{ q.destinationLabel }}</p>
                  <p class="truncate text-xs text-muted">{{ q.goods ?? q.subject }} · {{ modeLabel[q.mode] }}</p>
                </div>
                <div class="text-right">
                  @if (q.amountXof) { <b class="mono block text-[15px] text-ink">{{ q.amountXof | xof }}</b><span class="text-[11px] text-muted">Valable jusqu'au {{ q.validUntil | date: 'dd MMM y' }}</span> }
                  @else { <span class="text-xs font-medium text-muted">Chiffrage en cours</span> }
                </div>
              </div>
              <footer class="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <span class="text-xs text-muted">Demandé le {{ q.createdAt | date: 'dd MMM y' }}</span>
                @if (q.status === 'sent') {
                  <div class="flex gap-2">
                    <button type="button" class="btn btn-secondary btn-sm" (click)="decide(q, 'rejected')">Refuser</button>
                    <button type="button" class="btn btn-primary btn-sm" (click)="decide(q, 'accepted')"><nx-icon name="check" [size]="15" />Accepter le devis</button>
                  </div>
                }
              </footer>
            </article>
          } @empty {
            <div class="card lg:col-span-2"><nx-empty icon="quote" title="Aucune demande de devis" text="Faites votre première demande en quelques clics."><button type="button" class="btn btn-primary btn-sm" (click)="formOpen.set(true)">Nouvelle demande</button></nx-empty></div>
          }
        </div>
      }
    </div>
    <nx-quote-request-modal [(open)]="formOpen" />
  `,
})
export class PortalQuotes {
  protected readonly portal = inject(PortalService);
  private readonly customers = inject(CustomerService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly modeLabel = MODE_LABEL;
  protected readonly icon = modeIcon;
  protected readonly formOpen = signal(inject(ActivatedRoute).snapshot.queryParamMap.has('new'));
  protected readonly quotes = computed(() => this.portal.quotes());

  protected async decide(q: Quote, status: 'accepted' | 'rejected'): Promise<void> {
    const accept = status === 'accepted';
    const ok = await this.confirm.ask({
      title: accept ? `Accepter le devis ${q.reference} ?` : `Refuser le devis ${q.reference} ?`,
      message: accept ? `Vous acceptez l'offre de ${formatXof(q.amountXof)}. Votre équipe commerciale ouvrira le dossier correspondant.` : 'Votre transitaire sera informé de votre décision.',
      confirmLabel: accept ? 'Accepter' : 'Refuser',
      tone: accept ? 'primary' : 'danger',
    });
    if (!ok) return;
    this.customers.setQuoteStatus(q.id, status);
    this.toast.success(accept ? 'Devis accepté' : 'Devis refusé', q.reference);
  }
}
