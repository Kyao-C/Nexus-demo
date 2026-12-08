import { Invoice } from '../../../core/models/operations.model';
import { effectiveInvoiceStatus } from '../../../core/services/operations.service';

export interface ClientFinance {
  outstandingXof: number;
  overdueXof: number;
  openInvoices: number;
  billedXof: number;
}

/** Encours, impayés et facturation cumulée d'un client, calculés à partir de ses factures. */
export function clientFinance(invoices: Invoice[], clientId: string): ClientFinance {
  const res: ClientFinance = { outstandingXof: 0, overdueXof: 0, openInvoices: 0, billedXof: 0 };
  for (const i of invoices) {
    if (i.clientId !== clientId || i.status === 'cancelled' || i.status === 'draft') continue;
    res.billedXof += i.amountXof;
    const rest = i.amountXof - i.paidXof;
    if (rest <= 0 || i.status === 'paid') continue;
    res.outstandingXof += rest;
    res.openInvoices += 1;
    if (effectiveInvoiceStatus(i) === 'overdue') res.overdueXof += rest;
  }
  return res;
}
