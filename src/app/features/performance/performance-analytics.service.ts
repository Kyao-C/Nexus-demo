import { Injectable, computed, inject, signal } from '@angular/core';
import { Agency } from '../../core/models/tenant.model';
import { Client, Expense, Invoice, OperationType, Shipment } from '../../core/models/operations.model';
import { ACTIVE_STATUSES, OperationsService, effectiveInvoiceStatus, todayIso } from '../../core/services/operations.service';
import { IdentityService } from '../../core/services/audit-notification-identity.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { formatXof } from '../../shared/pipes/format.pipes';

/* ==========================================================================
   Nexus Performance — calculs purs (sans dépendance Angular), partagés avec le
   tableau de bord. Toutes les valeurs proviennent d'OperationsService : les
   chiffres sont donc cohérents avec les modules Operations, Finance et Customer.
   ========================================================================== */

export type PeriodKey = '30d' | '90d' | '12m' | 'custom';

export interface PerfFilters {
  period: PeriodKey;
  /** Bornes de la période personnalisée (AAAA-MM-JJ). */
  from: string;
  to: string;
  agencyId: string;
  type: OperationType | 'all';
}

export interface DateRange { from: string; to: string }

export interface AnalyticsData {
  shipments: Shipment[];
  invoices: Invoice[];
  expenses: Expense[];
  clients: Client[];
  today: string;
}

export interface Bucket { label: string; from: string; to: string }

export const PERIOD_LABEL: Record<PeriodKey, string> = { '30d': '30 jours', '90d': '90 jours', '12m': '12 mois', custom: 'Personnalisée' };
const PERIOD_PHRASE: Record<Exclude<PeriodKey, 'custom'>, string> = { '30d': 'les 30 derniers jours', '90d': 'les 90 derniers jours', '12m': 'les 12 derniers mois' };
export const PERIOD_DAYS: Record<Exclude<PeriodKey, 'custom'>, number> = { '30d': 30, '90d': 90, '12m': 365 };

/* ------------------------------------------------------------------ dates */

export function addDaysIso(iso: string, days: number): string {
  return new Date(Date.parse(iso.slice(0, 10) + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
}

/** Nombre de jours entre deux dates (a → b). */
export function diffDays(a: string, b: string): number {
  return Math.round((Date.parse(b.slice(0, 10) + 'T00:00:00Z') - Date.parse(a.slice(0, 10) + 'T00:00:00Z')) / 86_400_000);
}

export const inRange = (iso: string | undefined | null, r: DateRange): boolean => !!iso && iso.slice(0, 10) >= r.from && iso.slice(0, 10) <= r.to;

/** Période courante et période précédente de même durée. */
export function resolveRanges(f: Pick<PerfFilters, 'period' | 'from' | 'to'>, today: string): { current: DateRange; previous: DateRange } {
  let current: DateRange;
  if (f.period === 'custom' && f.from && f.to) {
    const [from, to] = f.from <= f.to ? [f.from, f.to] : [f.to, f.from];
    current = { from, to };
  } else {
    const days = PERIOD_DAYS[f.period === 'custom' ? '90d' : f.period];
    current = { from: addDaysIso(today, -(days - 1)), to: today };
  }
  const len = diffDays(current.from, current.to) + 1;
  const prevTo = addDaysIso(current.from, -1);
  return { current, previous: { from: addDaysIso(prevTo, -(len - 1)), to: prevTo } };
}

const monthLabel = (iso: string): string => new Date(iso + 'T00:00:00Z').toLocaleDateString('fr-FR', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const dayLabel = (iso: string): string => new Date(iso + 'T00:00:00Z').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', timeZone: 'UTC' });

/** Découpage de l'axe temporel : hebdomadaire pour les courtes périodes, mensuel sinon. */
export function buildBuckets(range: DateRange): Bucket[] {
  const out: Bucket[] = [];
  if (diffDays(range.from, range.to) + 1 <= 35) {
    for (let from = range.from; from <= range.to; from = addDaysIso(from, 7)) {
      out.push({ label: dayLabel(from), from, to: addDaysIso(from, 6) < range.to ? addDaysIso(from, 6) : range.to });
    }
    return out;
  }
  let cursor = range.from.slice(0, 7) + '-01';
  while (cursor <= range.to) {
    const d = new Date(cursor + 'T00:00:00Z');
    const monthEnd = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    out.push({ label: monthLabel(cursor), from: cursor < range.from ? range.from : cursor, to: monthEnd > range.to ? range.to : monthEnd });
    cursor = addDaysIso(monthEnd, 1);
  }
  return out;
}

/** Découpage en `n` tranches égales (sparklines). */
export function evenBuckets(range: DateRange, n = 12): Bucket[] {
  const len = diffDays(range.from, range.to) + 1;
  const size = Math.max(1, Math.ceil(len / n));
  const out: Bucket[] = [];
  for (let from = range.from; from <= range.to; from = addDaysIso(from, size)) {
    const to = addDaysIso(from, size - 1) < range.to ? addDaysIso(from, size - 1) : range.to;
    out.push({ label: dayLabel(from), from, to });
  }
  return out;
}

/* -------------------------------------------------------- périmètre métier */

export const isBillable = (i: Invoice): boolean => i.status !== 'cancelled' && i.status !== 'draft';
export const isCommitted = (e: Expense): boolean => e.status !== 'rejected' && e.status !== 'draft';
export const isDone = (s: Shipment): boolean => s.status === 'closed' || s.status === 'delivered';

/** Dossiers non archivés correspondant aux filtres agence / type (indépendamment de la période). */
export function scopeShipments(shipments: Shipment[], f: Pick<PerfFilters, 'agencyId' | 'type'>): Shipment[] {
  return shipments.filter((s) => !s.archived && (f.agencyId === 'all' || s.agencyId === f.agencyId) && (f.type === 'all' || s.type === f.type));
}

/** Un dossier échu dans la période est « dans les délais » s'il est livré/clôturé sans dépassement. */
export function dueCohort(scoped: Shipment[], range: DateRange, today: string): Shipment[] {
  return scoped.filter((s) => s.status !== 'draft' && s.status !== 'cancelled' && s.dueAt <= today && inRange(s.dueAt, range));
}
export const isOnTime = (s: Shipment): boolean => isDone(s) && (!s.closedAt || s.closedAt <= s.dueAt);

export function pct(part: number, total: number): number | null {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : null;
}

/** Variation relative en % (null si la base de comparaison est nulle). */
export function deltaPct(current: number, previous: number): number | null {
  return previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null;
}

/* -------------------------------------------------------------------- KPI */

export interface PerfKpis {
  revenue: number;
  expenses: number;
  margin: number;
  marginRate: number | null;
  shipments: number;
  closed: number;
  avgCost: number;
  avgLeadDays: number | null;
  onTimeRate: number | null;
  /** Instantané à la date du jour (non comparable entre périodes). */
  receivables: number;
  overdue: number;
  active: number;
  agents: number;
  perAgent: number;
}

export function computeKpis(d: AnalyticsData, f: Pick<PerfFilters, 'agencyId' | 'type'>, range: DateRange): PerfKpis {
  const scoped = scopeShipments(d.shipments, f);
  const ids = new Set(scoped.map((s) => s.id));
  const invoices = d.invoices.filter((i) => ids.has(i.shipmentId) && isBillable(i));
  const revenue = invoices.filter((i) => inRange(i.issuedAt, range)).reduce((n, i) => n + i.amountXof, 0);
  const committed = d.expenses.filter((e) => ids.has(e.shipmentId) && isCommitted(e));
  const expenses = committed.filter((e) => inRange(e.date, range)).reduce((n, e) => n + e.amountXof, 0);

  const cohort = scoped.filter((s) => inRange(s.openedAt, range));
  const cohortIds = new Set(cohort.map((s) => s.id));
  const cohortCost = committed.filter((e) => cohortIds.has(e.shipmentId)).reduce((n, e) => n + e.amountXof, 0);

  const closed = scoped.filter((s) => s.closedAt && inRange(s.closedAt, range));
  const leads = closed.map((s) => diffDays(s.openedAt, s.closedAt!));
  const due = dueCohort(scoped, range, d.today);
  const handlers = new Set(cohort.map((s) => s.agentId ?? s.managerId));
  const outstanding = invoices.filter((i) => ['sent', 'partial', 'overdue'].includes(i.status));

  return {
    revenue, expenses, margin: revenue - expenses, marginRate: revenue > 0 ? Math.round(((revenue - expenses) / revenue) * 1000) / 10 : null,
    shipments: cohort.length, closed: closed.length,
    avgCost: cohort.length ? Math.round(cohortCost / cohort.length) : 0,
    avgLeadDays: leads.length ? Math.round((leads.reduce((a, b) => a + b, 0) / leads.length) * 10) / 10 : null,
    onTimeRate: pct(due.filter(isOnTime).length, due.length),
    receivables: outstanding.reduce((n, i) => n + (i.amountXof - i.paidXof), 0),
    overdue: outstanding.filter((i) => effectiveInvoiceStatus(i) === 'overdue').reduce((n, i) => n + (i.amountXof - i.paidXof), 0),
    active: scoped.filter((s) => ACTIVE_STATUSES.includes(s.status)).length,
    agents: handlers.size, perAgent: handlers.size ? Math.round((cohort.length / handlers.size) * 10) / 10 : 0,
  };
}

/* ------------------------------------------------------------ séries temps */

export interface TimeSeries {
  labels: string[];
  revenue: number[];
  expenses: number[];
  margin: number[];
  leadDays: number[];
  onTime: number[];
  byType: Record<OperationType, number[]>;
}

/** Complète les valeurs manquantes par la dernière valeur connue (courbe continue). */
function fillForward(values: (number | null)[]): number[] {
  const firstKnown = values.find((v) => v !== null) ?? 0;
  let last = firstKnown;
  return values.map((v) => { if (v !== null) last = v; return last; });
}

export function computeSeries(d: AnalyticsData, f: Pick<PerfFilters, 'agencyId' | 'type'>, range: DateRange, buckets = buildBuckets(range)): TimeSeries {
  const scoped = scopeShipments(d.shipments, f);
  const ids = new Set(scoped.map((s) => s.id));
  const invoices = d.invoices.filter((i) => ids.has(i.shipmentId) && isBillable(i));
  const expenses = d.expenses.filter((e) => ids.has(e.shipmentId) && isCommitted(e));
  const revenue = buckets.map((b) => invoices.filter((i) => inRange(i.issuedAt, b)).reduce((n, i) => n + i.amountXof, 0));
  const spent = buckets.map((b) => expenses.filter((e) => inRange(e.date, b)).reduce((n, e) => n + e.amountXof, 0));
  const types: OperationType[] = ['import', 'export', 'transport', 'transit'];
  const byType = Object.fromEntries(types.map((t) => [t, buckets.map((b) => scoped.filter((s) => s.type === t && inRange(s.openedAt, b)).length)])) as Record<OperationType, number[]>;
  const lead = buckets.map((b) => {
    const closed = scoped.filter((s) => s.closedAt && inRange(s.closedAt, b));
    return closed.length ? Math.round((closed.reduce((n, s) => n + diffDays(s.openedAt, s.closedAt!), 0) / closed.length) * 10) / 10 : null;
  });
  const onTime = buckets.map((b) => {
    const due = dueCohort(scoped, b, d.today);
    return pct(due.filter(isOnTime).length, due.length);
  });
  return { labels: buckets.map((b) => b.label), revenue, expenses: spent, margin: revenue.map((v, i) => v - spent[i]), leadDays: fillForward(lead), onTime: fillForward(onTime), byType };
}

/* -------------------------------------------------- agences / agents / clients */

export interface AgencyRow { id: string; name: string; city: string; kpis: PerfKpis }

export function computeAgencies(d: AnalyticsData, f: Pick<PerfFilters, 'type'>, range: DateRange, agencies: Agency[]): AgencyRow[] {
  return agencies.map((a) => ({ id: a.id, name: a.name, city: a.city, kpis: computeKpis(d, { agencyId: a.id, type: f.type }, range) }));
}

export interface AgentRow { userId: string; handled: number; closed: number; active: number; late: number; avgLeadDays: number | null; onTimeRate: number | null; revenue: number }

export function computeAgents(d: AnalyticsData, f: Pick<PerfFilters, 'agencyId' | 'type'>, range: DateRange): AgentRow[] {
  const scoped = scopeShipments(d.shipments, f);
  const groups = new Map<string, Shipment[]>();
  for (const s of scoped.filter((x) => inRange(x.openedAt, range) && x.status !== 'draft')) {
    const key = s.agentId ?? s.managerId;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  const revenueByShipment = new Map<string, number>();
  for (const i of d.invoices.filter(isBillable)) revenueByShipment.set(i.shipmentId, (revenueByShipment.get(i.shipmentId) ?? 0) + i.amountXof);
  return [...groups.entries()].map(([userId, list]) => {
    const done = list.filter(isDone);
    const leads = done.filter((s) => s.closedAt).map((s) => diffDays(s.openedAt, s.closedAt!));
    const due = dueCohort(list, { from: '0000-01-01', to: d.today }, d.today);
    return {
      userId, handled: list.length, closed: done.length, active: list.filter((s) => ACTIVE_STATUSES.includes(s.status)).length,
      late: list.filter((s) => !isDone(s) && s.status !== 'cancelled' && s.dueAt < d.today).length,
      avgLeadDays: leads.length ? Math.round((leads.reduce((a, b) => a + b, 0) / leads.length) * 10) / 10 : null,
      onTimeRate: pct(due.filter(isOnTime).length, due.length),
      revenue: list.reduce((n, s) => n + (revenueByShipment.get(s.id) ?? 0), 0),
    };
  }).sort((a, b) => b.handled - a.handled || b.closed - a.closed || b.revenue - a.revenue);
}

export interface ClientRow { clientId: string; name: string; revenue: number; shipments: number; due: number; overdue: number }

export function computeTopClients(d: AnalyticsData, f: Pick<PerfFilters, 'agencyId' | 'type'>, range: DateRange, limit = 6): ClientRow[] {
  const scoped = scopeShipments(d.shipments, f);
  const ids = new Set(scoped.map((s) => s.id));
  const rows = new Map<string, ClientRow>();
  const row = (id: string): ClientRow => {
    let r = rows.get(id);
    if (!r) { r = { clientId: id, name: d.clients.find((c) => c.id === id)?.name ?? '—', revenue: 0, shipments: 0, due: 0, overdue: 0 }; rows.set(id, r); }
    return r;
  };
  for (const s of scoped.filter((x) => inRange(x.openedAt, range))) row(s.clientId).shipments += 1;
  for (const i of d.invoices.filter((x) => ids.has(x.shipmentId) && isBillable(x))) {
    if (inRange(i.issuedAt, range)) row(i.clientId).revenue += i.amountXof;
    if (['sent', 'partial', 'overdue'].includes(i.status)) {
      const rest = i.amountXof - i.paidXof;
      row(i.clientId).due += rest;
      if (effectiveInvoiceStatus(i) === 'overdue') row(i.clientId).overdue += rest;
    }
  }
  return [...rows.values()].filter((r) => r.revenue > 0 || r.due > 0).sort((a, b) => b.revenue - a.revenue).slice(0, limit);
}

export function countByType(d: AnalyticsData, f: Pick<PerfFilters, 'agencyId' | 'type'>, range: DateRange): Record<OperationType, number> {
  const out: Record<OperationType, number> = { import: 0, export: 0, transport: 0, transit: 0 };
  for (const s of scopeShipments(d.shipments, f).filter((x) => inRange(x.openedAt, range))) out[s.type] += 1;
  return out;
}

/* ------------------------------------------------------------ comparaison */

export interface ComparisonRow {
  key: string;
  label: string;
  kind: 'xof' | 'count' | 'days' | 'pct';
  current: number | null;
  previous: number | null;
  /** Variation en % (ou en points pour les taux). */
  delta: number | null;
  deltaUnit: '%' | 'pts';
  /** Une hausse est-elle favorable ? */
  upIsGood: boolean;
}

export function compareKpis(cur: PerfKpis, prev: PerfKpis): ComparisonRow[] {
  const rel = (key: string, label: string, kind: ComparisonRow['kind'], c: number | null, p: number | null, upIsGood = true): ComparisonRow => ({
    key, label, kind, current: c, previous: p, upIsGood, deltaUnit: '%', delta: c !== null && p !== null ? deltaPct(c, p) : null,
  });
  const pts = (key: string, label: string, c: number | null, p: number | null): ComparisonRow => ({
    key, label, kind: 'pct', current: c, previous: p, upIsGood: true, deltaUnit: 'pts', delta: c !== null && p !== null ? Math.round((c - p) * 10) / 10 : null,
  });
  return [
    rel('revenue', 'Chiffre d’affaires', 'xof', cur.revenue, prev.revenue),
    rel('expenses', 'Dépenses engagées', 'xof', cur.expenses, prev.expenses, false),
    rel('margin', 'Marge brute', 'xof', cur.margin, prev.margin),
    pts('marginRate', 'Taux de marge', cur.marginRate, prev.marginRate),
    rel('shipments', 'Dossiers ouverts', 'count', cur.shipments, prev.shipments),
    rel('avgCost', 'Coût moyen par dossier', 'xof', cur.avgCost, prev.avgCost, false),
    rel('avgLead', 'Délai moyen de traitement', 'days', cur.avgLeadDays, prev.avgLeadDays, false),
    pts('onTime', 'Dossiers dans les délais', cur.onTimeRate, prev.onTimeRate),
  ];
}

/* ------------------------------------------------------- synthèse direction */

export interface SummaryMessage { icon: string; tone: 'success' | 'warning' | 'danger' | 'info'; title: string; text: string }

export interface SummaryContext {
  cur: PerfKpis;
  prev: PerfKpis;
  agencies: AgencyRow[];
  agents: AgentRow[];
  clients: ClientRow[];
  types: Record<OperationType, number>;
  agentName: (id: string) => string;
  periodLabel: string;
}

const fmtPct = (n: number | null): string => (n === null ? '—' : `${n.toLocaleString('fr-FR')} %`);
const signed = (n: number): string => `${n > 0 ? '+' : ''}${n.toLocaleString('fr-FR')}`;
const TYPE_NAME: Record<OperationType, string> = { import: 'import', export: 'export', transport: 'transport', transit: 'transit' };

/** Cinq messages clés rédigés en langage naturel à partir des chiffres. */
export function buildSummary(c: SummaryContext): SummaryMessage[] {
  const out: SummaryMessage[] = [];
  const revDelta = deltaPct(c.cur.revenue, c.prev.revenue);
  out.push({
    icon: 'banknote', tone: revDelta === null ? 'info' : revDelta >= 0 ? 'success' : 'warning', title: 'Chiffre d’affaires',
    text: c.cur.revenue === 0
      ? `Aucune facture émise sur ${c.periodLabel}.`
      : `${formatXof(c.cur.revenue, 'compact')} facturés sur ${c.periodLabel}` + (revDelta === null ? ', sans période de référence comparable.' : `, soit ${revDelta >= 0 ? 'une hausse' : 'une baisse'} de ${Math.abs(revDelta).toLocaleString('fr-FR')} % par rapport à la période précédente.`),
  });

  const rateGap = c.cur.marginRate !== null && c.prev.marginRate !== null ? Math.round((c.cur.marginRate - c.prev.marginRate) * 10) / 10 : null;
  out.push({
    icon: 'piggy-bank', tone: c.cur.margin >= 0 ? (rateGap !== null && rateGap < 0 ? 'warning' : 'success') : 'danger', title: 'Marge brute',
    text: `La marge brute atteint ${formatXof(c.cur.margin, 'compact')} (${fmtPct(c.cur.marginRate)} du chiffre d’affaires)` + (rateGap === null ? '.' : `, ${rateGap >= 0 ? 'en progression' : 'en recul'} de ${Math.abs(rateGap).toLocaleString('fr-FR')} pt${Math.abs(rateGap) >= 2 ? 's' : ''}.`)
      + ` Les dépenses engagées s’élèvent à ${formatXof(c.cur.expenses, 'compact')}.`,
  });

  const topType = (Object.entries(c.types) as [OperationType, number][]).sort((a, b) => b[1] - a[1])[0];
  const totalTypes = Object.values(c.types).reduce((a, b) => a + b, 0);
  out.push({
    icon: 'package', tone: c.cur.onTimeRate !== null && c.cur.onTimeRate < 70 ? 'warning' : 'info', title: 'Activité et délais',
    text: `${c.cur.shipments} dossier${c.cur.shipments > 1 ? 's' : ''} ouvert${c.cur.shipments > 1 ? 's' : ''}` + (topType && totalTypes ? `, dont ${Math.round((topType[1] / totalTypes) * 100)} % en ${TYPE_NAME[topType[0]]}` : '')
      + `. Délai moyen de traitement : ${c.cur.avgLeadDays === null ? 'non mesurable (aucune clôture)' : `${c.cur.avgLeadDays.toLocaleString('fr-FR')} jours`} ; ${fmtPct(c.cur.onTimeRate)} des dossiers échus sont dans les délais. Coût moyen par dossier : ${formatXof(c.cur.avgCost, 'compact')}.`,
  });

  const ranked = [...c.agencies].filter((a) => a.kpis.revenue > 0).sort((a, b) => b.kpis.margin - a.kpis.margin);
  const bestAgent = c.agents[0];
  let team = '';
  if (ranked.length >= 2) {
    const worst = ranked[ranked.length - 1];
    team = `${ranked[0].name} réalise la meilleure marge (${formatXof(ranked[0].kpis.margin, 'compact')}) ; ${worst.name} est en retrait (${formatXof(worst.kpis.margin, 'compact')}).`;
  } else if (ranked.length === 1) team = `${ranked[0].name} concentre l’essentiel de la marge (${formatXof(ranked[0].kpis.margin, 'compact')}).`;
  else team = 'Aucune agence ne dégage de chiffre d’affaires sur la période.';
  out.push({
    icon: 'users', tone: 'info', title: 'Agences et équipes',
    text: `${team}` + (bestAgent ? ` Meilleure productivité : ${c.agentName(bestAgent.userId)} (${bestAgent.handled} dossiers, ${bestAgent.closed} aboutis).` : ''),
  });

  const topDebtor = [...c.clients].sort((a, b) => b.due - a.due)[0];
  const overdueShare = c.cur.receivables > 0 ? Math.round((c.cur.overdue / c.cur.receivables) * 100) : 0;
  out.push({
    icon: 'wallet', tone: overdueShare >= 40 ? 'danger' : overdueShare >= 20 ? 'warning' : 'success', title: 'Créances clients',
    text: c.cur.receivables === 0
      ? 'Aucune créance en cours : tous les clients sont à jour.'
      : `Les créances atteignent ${formatXof(c.cur.receivables, 'compact')}, dont ${formatXof(c.cur.overdue, 'compact')} en retard (${overdueShare} %).` + (topDebtor && topDebtor.due > 0 ? ` Premier débiteur : ${topDebtor.name} (${formatXof(topDebtor.due, 'compact')}) — relance prioritaire recommandée.` : ''),
  });
  return out;
}

/* ------------------------------------------------------------------- CSV */

export interface CsvReport {
  periodLabel: string;
  cur: PerfKpis;
  prev: PerfKpis;
  comparison: ComparisonRow[];
  series: TimeSeries;
  agencies: AgencyRow[];
  agents: AgentRow[];
  clients: ClientRow[];
  agentName: (id: string) => string;
}

const cell = (v: string | number | null | undefined): string => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV compatible Excel (séparateur « ; », BOM ajouté par l'appelant). */
export function buildCsv(r: CsvReport): string {
  const rows: (string | number | null)[][] = [];
  rows.push(['Kyao Nexus — Rapport de performance'], ['Période', r.periodLabel], []);
  rows.push(['Indicateur', 'Période courante', 'Période précédente', 'Variation', 'Unité de variation']);
  for (const c of r.comparison) rows.push([c.label, c.current, c.previous, c.delta, c.deltaUnit]);
  rows.push(['Créances clients (FCFA)', r.cur.receivables], ['dont en retard (FCFA)', r.cur.overdue], []);
  rows.push(['Évolution', 'Chiffre d’affaires (FCFA)', 'Dépenses (FCFA)', 'Marge brute (FCFA)', 'Délai moyen (jours)', 'Dossiers dans les délais (%)']);
  r.series.labels.forEach((l, i) => rows.push([l, r.series.revenue[i], r.series.expenses[i], r.series.margin[i], r.series.leadDays[i], r.series.onTime[i]]));
  rows.push([], ['Agence', 'Dossiers', 'CA (FCFA)', 'Dépenses (FCFA)', 'Marge (FCFA)', 'Taux de marge (%)', 'Délai moyen (jours)', 'Dans les délais (%)']);
  for (const a of r.agencies) rows.push([a.name, a.kpis.shipments, a.kpis.revenue, a.kpis.expenses, a.kpis.margin, a.kpis.marginRate, a.kpis.avgLeadDays, a.kpis.onTimeRate]);
  rows.push([], ['Agent', 'Dossiers traités', 'Aboutis', 'En retard', 'Délai moyen (jours)', 'CA associé (FCFA)']);
  for (const a of r.agents) rows.push([r.agentName(a.userId), a.handled, a.closed, a.late, a.avgLeadDays, a.revenue]);
  rows.push([], ['Client', 'CA (FCFA)', 'Dossiers', 'Créances (FCFA)', 'dont en retard (FCFA)']);
  for (const c of r.clients) rows.push([c.name, c.revenue, c.shipments, c.due, c.overdue]);
  return rows.map((row) => row.map(cell).join(';')).join('\r\n');
}

/* ===================================================== service Angular */

export interface PerfReport {
  range: DateRange;
  previousRange: DateRange;
  periodLabel: string;
  cur: PerfKpis;
  prev: PerfKpis;
  comparison: ComparisonRow[];
  series: TimeSeries;
  agencies: AgencyRow[];
  agents: AgentRow[];
  clients: ClientRow[];
  types: Record<OperationType, number>;
  summary: SummaryMessage[];
}

const fmtDate = (iso: string): string => new Date(iso + 'T00:00:00Z').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** État (filtres) et rapport calculé du module Performance. */
@Injectable({ providedIn: 'root' })
export class PerformanceAnalyticsService {
  private readonly ops = inject(OperationsService);
  private readonly tenant = inject(TenantContextService);
  private readonly identity = inject(IdentityService);

  readonly filters = signal<PerfFilters>({ period: '90d', from: addDaysIso(todayIso(), -29), to: todayIso(), agencyId: 'all', type: 'all' });
  readonly loading = this.ops.loading;
  readonly agencies = computed(() => this.tenant.tenant()?.agencies ?? []);

  /** Filtres effectifs : une agence inconnue (changement de tenant) retombe sur « toutes ». */
  readonly effective = computed<PerfFilters>(() => {
    const f = this.filters();
    return this.agencies().some((a) => a.id === f.agencyId) ? f : { ...f, agencyId: 'all' };
  });

  readonly data = computed<AnalyticsData>(() => ({
    shipments: this.ops.shipments(), invoices: this.ops.invoices(), expenses: this.ops.expenses(), clients: this.ops.clients(), today: todayIso(),
  }));

  readonly report = computed<PerfReport>(() => {
    const d = this.data();
    const f = this.effective();
    const { current, previous } = resolveRanges(f, d.today);
    const cur = computeKpis(d, f, current);
    const prev = computeKpis(d, f, previous);
    const agencies = computeAgencies(d, f, current, this.agencies());
    const agents = computeAgents(d, f, current);
    const clients = computeTopClients(d, f, current);
    const types = countByType(d, f, current);
    const periodLabel = f.period === 'custom' ? `la période du ${fmtDate(current.from)} au ${fmtDate(current.to)}` : PERIOD_PHRASE[f.period];
    const agentName = (id: string): string => this.identity.fullName(id);
    return {
      range: current, previousRange: previous, periodLabel, cur, prev, comparison: compareKpis(cur, prev), series: computeSeries(d, f, current),
      agencies, agents, clients, types, summary: buildSummary({ cur, prev, agencies, agents, clients, types, agentName, periodLabel }),
    };
  });

  patch(changes: Partial<PerfFilters>): void { this.filters.update((f) => ({ ...f, ...changes })); }

  exportCsv(): string {
    const r = this.report();
    return buildCsv({ ...r, agentName: (id) => this.identity.fullName(id) });
  }
}
