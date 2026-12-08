import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { Invoice, Shipment } from '../../../../core/models/operations.model';
import { AuthService } from '../../../../core/services/auth.service';
import { OperationsService, effectiveInvoiceStatus } from '../../../../core/services/operations.service';
import { Column, NX_UI } from '../../../../shared/ui';
import { PaymentForm } from '../../invoices/payment-form';

/** Onglet « Facturation » : factures du dossier, montant suggéré, encaissements. */
@Component({
  selector: 'nx-tab-billing',
  imports: [...NX_UI, DatePipe, PaymentForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-4">
      <div class="grid gap-4 sm:grid-cols-3">
        <nx-stat label="Facturé" [value]="(billed() | xof: 'compact')" icon="banknote" tone="info" [hint]="rows().length + ' facture(s)'" />
        <nx-stat label="Encaissé" [value]="(paid() | xof: 'compact')" icon="circle-check" tone="success" [hint]="billed() ? Math.round((paid() / billed()) * 100) + ' % du facturé' : '—'" />
        <nx-stat label="Reste dû" [value]="(due() | xof: 'compact')" icon="clock" [tone]="overdue() ? 'danger' : 'warning'" [hint]="overdue() ? 'Échéance dépassée sur une facture' : 'Selon les échéances de paiement'" />
      </div>

      @if (canInvoice() && suggested() > 0 && billed() === 0) {
        <div class="flex flex-wrap items-center gap-3 rounded-xl border border-brand/25 bg-brand-soft p-3.5 text-[13px] text-ink">
          <nx-icon name="wand-sparkles" [size]="18" class="shrink-0 text-brand" />
          <p class="min-w-0 flex-1">Aucune facture émise. Montant suggéré d’après les dépenses engagées et la marge : <b class="mono">{{ suggested() | xof }}</b>.</p>
          <button type="button" class="btn btn-primary btn-sm" (click)="add.emit()"><nx-icon name="plus" [size]="14" />Créer la facture</button>
        </div>
      }

      <nx-table [columns]="columns" [rows]="rows()" [searchable]="false" emptyIcon="banknote" emptyTitle="Aucune facture" emptyText="Les factures émises pour ce dossier apparaîtront ici.">
        <div toolbar class="ml-auto">
          @if (canInvoice()) { <button type="button" class="btn btn-primary btn-sm" (click)="add.emit()"><nx-icon name="plus" [size]="15" />Créer une facture</button> }
        </div>
        <ng-template nxCell="number" let-i><span class="mono font-semibold text-ink">{{ i.number }}</span></ng-template>
        <ng-template nxCell="issued" let-i><p class="text-ink">{{ i.issuedAt | date: 'dd MMM y' }}</p><p class="text-xs text-muted">Échéance {{ i.dueAt | date: 'dd MMM y' }}</p></ng-template>
        <ng-template nxCell="amount" let-i><span class="mono font-semibold text-ink">{{ i.amountXof | xof }}</span></ng-template>
        <ng-template nxCell="paid" let-i><p class="mono text-ink">{{ i.paidXof | xof }}</p><p class="text-xs text-muted">Reste {{ i.amountXof - i.paidXof | xof: 'compact' }}</p></ng-template>
        <ng-template nxCell="status" let-i><nx-status kind="invoice" [value]="statusOf(i)" /></ng-template>
        <ng-template nxCell="actions" let-i>
          @if (canInvoice() && payable(i)) { <button type="button" class="btn btn-ghost btn-sm" (click)="pay(i)"><nx-icon name="coins" [size]="15" />Paiement</button> }
        </ng-template>
      </nx-table>
    </div>
    <nx-payment-form [(open)]="payOpen" [invoice]="payInvoice()" />
  `,
})
export class TabBilling {
  private readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);

  readonly shipment = input.required<Shipment>();
  readonly add = output<void>();

  protected readonly Math = Math;
  protected readonly canInvoice = computed(() => this.auth.can('finance:write'));
  protected readonly rows = computed(() => this.ops.invoicesFor(this.shipment().id).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)));
  private readonly live = computed(() => this.rows().filter((i) => i.status !== 'cancelled' && i.status !== 'draft'));
  protected readonly billed = computed(() => this.live().reduce((n, i) => n + i.amountXof, 0));
  protected readonly paid = computed(() => this.live().reduce((n, i) => n + i.paidXof, 0));
  protected readonly due = computed(() => this.billed() - this.paid());
  protected readonly overdue = computed(() => this.live().some((i) => effectiveInvoiceStatus(i) === 'overdue'));
  protected readonly suggested = computed(() => this.ops.suggestedInvoiceAmount(this.shipment().id));

  protected readonly payOpen = signal(false);
  private readonly payId = signal<string | null>(null);
  protected readonly payInvoice = computed(() => this.rows().find((i) => i.id === this.payId()) ?? null);

  protected readonly columns: Column<Invoice>[] = [
    { key: 'number', label: 'N° facture', value: (i) => i.number, sortable: true },
    { key: 'issued', label: 'Émission', value: (i) => i.issuedAt, sortable: true, hideBelow: 'md' },
    { key: 'amount', label: 'Montant', value: (i) => i.amountXof, sortable: true, align: 'right' },
    { key: 'paid', label: 'Encaissé', value: (i) => i.paidXof, align: 'right', hideBelow: 'sm' },
    { key: 'status', label: 'Statut', value: (i) => effectiveInvoiceStatus(i) },
    { key: 'actions', label: '', align: 'right' },
  ];

  protected statusOf(i: Invoice): string { return effectiveInvoiceStatus(i); }
  protected payable(i: Invoice): boolean { return ['sent', 'partial', 'overdue'].includes(i.status) && i.paidXof < i.amountXof; }
  protected pay(i: Invoice): void { this.payId.set(i.id); this.payOpen.set(true); }
}
