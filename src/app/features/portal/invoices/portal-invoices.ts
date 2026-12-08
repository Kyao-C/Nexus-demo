import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Invoice } from '../../../core/models/operations.model';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI, formatXof } from '../../../shared/ui';
import { PortalService } from '../portal.service';

@Component({
  selector: 'nx-portal-invoices',
  imports: [RouterLink, DatePipe, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Factures" subtitle="Consultez, téléchargez et réglez vos factures." />

      <section class="mb-6 grid gap-4 sm:grid-cols-3" aria-label="Synthèse">
        <nx-stat label="Total facturé" [value]="totals().billed | xof: 'compact'" icon="receipt" tone="info" [hint]="portal.invoices().length + ' facture(s)'" />
        <nx-stat label="Reste à payer" [value]="portal.amountDue() | xof: 'compact'" icon="wallet" tone="warning" [hint]="portal.invoicesToPay().length + ' facture(s) ouverte(s)'" />
        <nx-stat label="En retard" [value]="totals().overdue | xof: 'compact'" icon="clock" [tone]="totals().overdue ? 'danger' : 'success'" [hint]="totals().overdue ? 'À régler rapidement' : 'Aucun retard de paiement'" />
      </section>

      <nx-table [columns]="columns" [rows]="portal.invoices()" [loading]="portal.loading()" searchPlaceholder="Rechercher une facture ou un dossier…"
        emptyIcon="receipt" emptyTitle="Aucune facture" emptyText="Vos factures apparaîtront ici dès leur émission.">
        <ng-template nxCell="number" let-row><b class="mono text-[13px] text-ink">{{ $any(row).number }}</b></ng-template>
        <ng-template nxCell="shipment" let-row>
          <a [routerLink]="['/portal/shipments', $any(row).shipmentId]" class="mono text-[13px] font-semibold text-brand hover:underline">{{ portal.shipmentRef($any(row).shipmentId) }}</a>
        </ng-template>
        <ng-template nxCell="issued" let-row><span class="text-muted">{{ $any(row).issuedAt | date: 'dd MMM y' }}</span></ng-template>
        <ng-template nxCell="due" let-row><span [class]="portal.invoiceStatus($any(row)) === 'overdue' ? 'font-semibold text-danger' : 'text-muted'">{{ $any(row).dueAt | date: 'dd MMM y' }}</span></ng-template>
        <ng-template nxCell="amount" let-row><span class="mono text-ink">{{ $any(row).amountXof | xof }}</span></ng-template>
        <ng-template nxCell="rest" let-row><b class="mono" [class]="portal.remaining($any(row)) ? 'text-ink' : 'text-success'">{{ portal.remaining($any(row)) | xof }}</b></ng-template>
        <ng-template nxCell="status" let-row><nx-status kind="invoice" [value]="portal.invoiceStatus($any(row))" /></ng-template>
        <ng-template nxCell="actions" let-row>
          <div class="flex justify-end gap-1.5">
            <button type="button" class="btn btn-secondary btn-icon btn-sm" [attr.aria-label]="'Télécharger ' + $any(row).number" (click)="download($any(row))"><nx-icon name="download" [size]="15" /></button>
            @if (portal.isPayable($any(row))) { <button type="button" class="btn btn-primary btn-sm" (click)="pay($any(row))"><nx-icon name="credit-card" [size]="15" />Payer</button> }
          </div>
        </ng-template>
      </nx-table>
    </div>
  `,
})
export class PortalInvoices {
  protected readonly portal = inject(PortalService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly totals = computed(() => {
    const list = this.portal.invoices();
    return {
      billed: list.reduce((n, i) => n + i.amountXof, 0),
      overdue: list.filter((i) => this.portal.invoiceStatus(i) === 'overdue').reduce((n, i) => n + this.portal.remaining(i), 0),
    };
  });

  protected readonly columns: Column<Invoice>[] = [
    { key: 'number', label: 'Facture', value: (i) => i.number, sortable: true },
    { key: 'shipment', label: 'Dossier', value: (i) => this.portal.shipmentRef(i.shipmentId), sortable: true, hideBelow: 'md' },
    { key: 'issued', label: 'Émission', value: (i) => i.issuedAt, sortable: true, hideBelow: 'lg' },
    { key: 'due', label: 'Échéance', value: (i) => i.dueAt, sortable: true, hideBelow: 'sm' },
    { key: 'amount', label: 'Montant', value: (i) => i.amountXof, sortable: true, align: 'right', hideBelow: 'md' },
    { key: 'rest', label: 'Reste à payer', value: (i) => this.portal.remaining(i), sortable: true, align: 'right' },
    { key: 'status', label: 'Statut', value: (i) => this.portal.invoiceStatus(i) },
    { key: 'actions', label: '', align: 'right', width: '150px' },
  ];

  protected download(invoice: Invoice): void {
    this.portal.downloadInvoice(invoice);
    this.toast.success('Facture téléchargée', invoice.number); 
  }

  protected async pay(invoice: Invoice): Promise<void> {
    const amount = this.portal.remaining(invoice);
    const ok = await this.confirm.ask({
      title: `Régler la facture ${invoice.number} ?`,
      message: `Un paiement de ${formatXof(amount)} sera enregistré (paiement simulé — aucune transaction réelle n'est effectuée).`,
      confirmLabel: 'Payer maintenant',
    });
    if (!ok) return;
    this.portal.pay(invoice, amount);
    this.toast.success('Paiement enregistré', `${invoice.number} — ${formatXof(amount)}`);
  }
}
