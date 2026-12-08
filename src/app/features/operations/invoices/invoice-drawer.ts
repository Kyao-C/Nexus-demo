import { ChangeDetectionStrategy, Component, computed, inject, input, model, output } from '@angular/core';
import { Invoice } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { effectiveInvoiceStatus } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { DunningService } from '../common/dunning.service';
import { printElement } from '../common/ops-utils';
import { INVOICE_PRINT_ID, InvoiceSheet } from './invoice-sheet';

/** Aperçu d'une facture avec impression, export PDF (fictif), paiement et relance. */
@Component({
  selector: 'nx-invoice-drawer',
  imports: [...NX_UI, InvoiceSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-drawer [(open)]="open" [title]="invoice()?.number ?? 'Facture'" subtitle="Aperçu de la facture" [width]="760">
      @if (invoice(); as inv) {
        <div class="mb-4 flex flex-wrap items-center gap-2"><nx-status kind="invoice" [value]="status()" /></div>
        <nx-invoice-sheet [invoice]="inv" />
      }
      <div footer class="!flex-wrap">
        @if (invoice() && canRemind()) { <button type="button" class="btn btn-secondary" (click)="remind()"><nx-icon name="send" [size]="16" />Relancer le client</button> }
        @if (invoice() && canPay()) { <button type="button" class="btn btn-secondary" (click)="pay.emit(invoice()!)"><nx-icon name="banknote" [size]="16" />Enregistrer un paiement</button> }
        <button type="button" class="btn btn-secondary" (click)="downloadPdf()"><nx-icon name="download" [size]="16" />Télécharger PDF</button>
        <button type="button" class="btn btn-primary" (click)="print()"><nx-icon name="printer" [size]="16" />Imprimer</button>
      </div>
    </nx-drawer>
  `,
})
export class InvoiceDrawer {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly dunning = inject(DunningService);

  readonly open = model(false);
  readonly invoice = input<Invoice | null>(null);
  readonly pay = output<Invoice>();

  protected readonly status = computed(() => (this.invoice() ? effectiveInvoiceStatus(this.invoice()!) : 'draft'));
  protected readonly canPay = computed(() => this.auth.can('finance:write') && ['sent', 'partial', 'overdue'].includes(this.status()));
  protected readonly canRemind = computed(() => this.auth.can('finance:write') && this.status() === 'overdue');

  protected print(): void {
    const el = document.getElementById(INVOICE_PRINT_ID);
    if (el) printElement(el, this.invoice()?.number ?? 'Facture');
    else window.print();
  }

  protected downloadPdf(): void {
    const inv = this.invoice();
    if (inv) this.toast.success('PDF généré (simulation)', `${inv.number}.pdf est prêt — aucun fichier réel n’est produit dans la démonstration.`);
  }

  protected remind(): void {
    const inv = this.invoice();
    if (inv) void this.dunning.remind(inv.clientId, inv.id);
  }
}
