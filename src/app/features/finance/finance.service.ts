import { Injectable, computed, inject, signal } from '@angular/core';
import { Expense, ExpenseCategory, Invoice } from '../../core/models/operations.model';
import { OperationsService, effectiveInvoiceStatus, todayIso } from '../../core/services/operations.service';
import { DonutSlice } from '../../shared/charts/charts';
import { daysBetween, isoDaysFromNow } from '../operations/common/ops-utils';

export type FinancePeriod = 30 | 90 | 365;

export interface AgingBucket { key: string; label: string; amountXof: number; count: number; color: string }
export interface OpenInvoice { invoice: Invoice; rest: number; overdue: boolean; daysOverdue: number; clientName: string; shipmentRef: string }
export interface ClientReceivable { clientId: string; name: string; dueXof: number; overdueXof: number; invoices: number; oldestDays: number }
export interface CashWeek { label: string; inflow: number; outflow: number; net: number; cumulative: number }

export const EXPENSE_CATEGORY_COLOR: Record<ExpenseCategory, string> = {
  douane: 'var(--brand)', port: 'var(--cyan)', transport: 'var(--violet)', manutention: 'var(--success)', assurance: 'var(--warning)', stockage: 'var(--navy)', 'frais bancaires': 'var(--danger)', autre: 'var(--faint)',
};

const OPEN_STATUSES = ['sent', 'partial', 'overdue'];
/** Part des factures déjà échues supposée encaissée dans la fenêtre de prévision (hypothèse de simulation). */
const OVERDUE_COLLECTION_RATE = 0.6;

/** Indicateurs financiers dérivés des données du tenant actif (OperationsService) : aucune donnée en dur. */
@Injectable({ providedIn: 'root' })
export class FinanceService {
  private readonly ops = inject(OperationsService);

  readonly period = signal<FinancePeriod>(30);

  private invoicesBetween(fromDays: number, toDays: number): Invoice[] {
    const from = isoDaysFromNow(-fromDays);
    const to = isoDaysFromNow(-toDays);
    return this.ops.invoices().filter((i) => i.status !== 'cancelled' && i.status !== 'draft' && i.issuedAt >= from && i.issuedAt < (toDays === 0 ? '9999' : to));
  }

  private expensesBetween(fromDays: number, toDays: number): Expense[] {
    const from = isoDaysFromNow(-fromDays);
    const to = isoDaysFromNow(-toDays);
    return this.ops.expenses().filter((e) => e.status !== 'rejected' && e.status !== 'draft' && e.date >= from && e.date < (toDays === 0 ? '9999' : to));
  }

  readonly openInvoices = computed<OpenInvoice[]>(() =>
    this.ops.invoices().filter((i) => OPEN_STATUSES.includes(i.status)).map((invoice) => {
      const overdue = effectiveInvoiceStatus(invoice) === 'overdue';
      return {
        invoice, rest: invoice.amountXof - invoice.paidXof, overdue, daysOverdue: overdue ? Math.max(0, daysBetween(invoice.dueAt, todayIso())) : 0,
        clientName: this.ops.clientName(invoice.clientId), shipmentRef: this.ops.shipmentById(invoice.shipmentId)?.reference ?? '—',
      };
    }),
  );

  readonly kpis = computed(() => {
    const n = this.period();
    const rev = this.invoicesBetween(n, 0).reduce((s, i) => s + i.amountXof, 0);
    const prevRev = this.invoicesBetween(n * 2, n).reduce((s, i) => s + i.amountXof, 0);
    const exp = this.expensesBetween(n, 0).reduce((s, e) => s + e.amountXof, 0);
    const prevExp = this.expensesBetween(n * 2, n).reduce((s, e) => s + e.amountXof, 0);
    const margin = rev - exp;
    const prevMargin = prevRev - prevExp;
    const open = this.openInvoices();
    const receivables = open.reduce((s, o) => s + o.rest, 0);
    const overdue = open.filter((o) => o.overdue).reduce((s, o) => s + o.rest, 0);
    const rev90 = this.invoicesBetween(90, 0).reduce((s, i) => s + i.amountXof, 0);
    const collected = this.ops.invoices().filter((i) => i.status !== 'cancelled' && i.status !== 'draft').reduce((s, i) => s + i.paidXof, 0);
    const delta = (cur: number, prev: number): number | null => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);
    return {
      revenue: rev, revenueDelta: delta(rev, prevRev), expenses: exp, expensesDelta: delta(exp, prevExp),
      margin, marginRate: rev ? Math.round((margin / rev) * 100) : 0, marginDelta: delta(margin, prevMargin),
      receivables, overdue, overdueRate: receivables ? Math.round((overdue / receivables) * 100) : 0, overdueCount: open.filter((o) => o.overdue).length,
      dso: rev90 ? Math.round((receivables / rev90) * 90) : 0, collected,
    };
  });

  /** Ancienneté des créances ouvertes depuis la date d'émission. */
  readonly aging = computed<AgingBucket[]>(() => {
    const defs = [
      { key: '0-30', label: '0 – 30 j', min: 0, max: 30, color: 'var(--success)' },
      { key: '31-60', label: '31 – 60 j', min: 31, max: 60, color: 'var(--cyan)' },
      { key: '61-90', label: '61 – 90 j', min: 61, max: 90, color: 'var(--warning)' },
      { key: '90+', label: '90 j et +', min: 91, max: Infinity, color: 'var(--danger)' },
    ];
    const open = this.openInvoices();
    return defs.map((d) => {
      const list = open.filter((o) => { const age = daysBetween(o.invoice.issuedAt, todayIso()); return age >= d.min && age <= d.max; });
      return { key: d.key, label: d.label, color: d.color, amountXof: list.reduce((s, o) => s + o.rest, 0), count: list.length };
    });
  });

  readonly receivablesByClient = computed<ClientReceivable[]>(() => {
    const today = todayIso();
    return this.ops.receivablesByClient().map((r) => {
      const ages = this.openInvoices().filter((o) => o.invoice.clientId === r.clientId).map((o) => daysBetween(o.invoice.issuedAt, today));
      return { ...r, oldestDays: ages.length ? Math.max(...ages) : 0 };
    });
  });

  /** Factures échues triées par priorité : montant restant pondéré par le retard. */
  readonly priorityInvoices = computed<OpenInvoice[]>(() =>
    this.openInvoices().filter((o) => o.overdue).sort((a, b) => b.rest * (1 + b.daysOverdue / 30) - a.rest * (1 + a.daysOverdue / 30)),
  );

  readonly expensesByCategory = computed(() => {
    const totals = new Map<ExpenseCategory, number>();
    for (const e of this.expensesBetween(this.period(), 0)) totals.set(e.category, (totals.get(e.category) ?? 0) + e.amountXof);
    const slices: DonutSlice[] = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ label: c.charAt(0).toUpperCase() + c.slice(1), value: v, color: EXPENSE_CATEGORY_COLOR[c] }));
    return { slices, total: slices.reduce((s, x) => s + x.value, 0) };
  });

  /** Revenus facturés et dépenses sur les 6 derniers mois. */
  readonly monthly = computed(() => {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, k) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - k), 1);
      return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleDateString('fr-FR', { month: 'short' }) };
    });
    const inv = this.ops.invoices().filter((i) => i.status !== 'cancelled' && i.status !== 'draft');
    const exp = this.ops.expenses().filter((e) => e.status !== 'rejected' && e.status !== 'draft');
    return {
      labels: months.map((m) => m.label),
      revenue: months.map((m) => inv.filter((i) => i.issuedAt.startsWith(m.key)).reduce((s, i) => s + i.amountXof, 0)),
      expenses: months.map((m) => exp.filter((e) => e.date.startsWith(m.key)).reduce((s, e) => s + e.amountXof, 0)),
    };
  });

  /** Trésorerie prévisionnelle sur 6 semaines : encaissements aux échéances, décaissements = dépenses à payer + rythme moyen. */
  readonly cashflow = computed<CashWeek[]>(() => {
    const weeks = 6;
    const inflow = new Array<number>(weeks).fill(0);
    const outflow = new Array<number>(weeks).fill(0);
    const today = todayIso();
    for (const o of this.openInvoices()) {
      if (o.overdue) { inflow[1] += o.rest * OVERDUE_COLLECTION_RATE; continue; }
      const w = Math.min(weeks - 1, Math.max(0, Math.floor(daysBetween(today, o.invoice.dueAt) / 7)));
      inflow[w] += o.rest;
    }
    const toPay = this.ops.expenses().filter((e) => e.status === 'approved' || e.status === 'pending_approval');
    toPay.forEach((e, k) => { outflow[Math.min(1, k % 2)] += e.amountXof; });
    const paid = this.ops.expenses().filter((e) => e.status === 'paid' && e.date >= isoDaysFromNow(-56)).reduce((s, e) => s + e.amountXof, 0);
    const baseline = paid / 8;
    let cumulative = 0;
    return Array.from({ length: weeks }, (_, w) => {
      const out = outflow[w] + baseline;
      const net = inflow[w] - out;
      cumulative += net;
      return { label: w === 0 ? 'Sem. en cours' : `S+${w}`, inflow: Math.round(inflow[w]), outflow: Math.round(out), net: Math.round(net), cumulative: Math.round(cumulative) };
    });
  });
}
