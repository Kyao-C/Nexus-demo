import { Injectable, computed, inject } from '@angular/core';
import { OperationType, Shipment, ShipmentStatus, STATUS_LABEL, OPERATION_TYPE_LABEL } from '../../../core/models/operations.model';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { ACTIVE_STATUSES, OperationsService, PENDING_STATUSES, todayIso } from '../../../core/services/operations.service';
import { Tone } from '../../../shared/ui/badge';
import { ChartSeries, DonutSlice } from '../../../shared/charts/charts';
import { ALL_STATUSES, STATUS_COLOR, TYPE_COLOR } from '../shared/shipment-meta';

const MONTHS_SHOWN = 6;
const TERMINAL: ShipmentStatus[] = ['closed', 'delivered', 'cancelled'];
const TYPES: OperationType[] = ['import', 'export', 'transport', 'transit'];

export interface ActionReason { label: string; tone: Tone }
export interface ActionItem { shipment: Shipment; clientName: string; reasons: ActionReason[]; score: number }
export interface StatusSlice { status: ShipmentStatus; label: string; value: number; color: string; share: number }

const shiftDays = (iso: string, days: number): string => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * Agrégats de la vue d'ensemble Operations. Tout est calculé à partir des dossiers, dépenses et factures du tenant actif :
 * les séries (sparklines, graphiques) reflètent donc fidèlement les mêmes données que les listes.
 */
@Injectable({ providedIn: 'root' })
export class OperationsAnalyticsService {
  private readonly ops = inject(OperationsService);
  private readonly tenantCtx = inject(TenantContextService);

  /** Six derniers mois (mois courant inclus) : clé AAAA-MM, libellé court et dernier jour. */
  readonly months = computed(() => {
    const now = new Date();
    const fmt = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
    return Array.from({ length: MONTHS_SHOWN }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (MONTHS_SHOWN - 1 - i), 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      const end = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;
      return { key, label: fmt.format(d).replace('.', ''), end };
    });
  });
  readonly monthLabels = computed(() => this.months().map((m) => m.label));

  /** Dossiers réellement ouverts (hors brouillons), archivés compris pour l'historique. */
  private readonly opened = computed(() => this.ops.shipments().filter((s) => s.status !== 'draft'));

  /** Date de fin estimée d'un dossier terminé (la clôture réelle si elle est renseignée). */
  private endDate(s: Shipment): string | undefined {
    if (s.closedAt) return s.closedAt;
    if (!TERMINAL.includes(s.status)) return undefined;
    const guess = s.eta > s.openedAt ? s.eta : s.openedAt;
    return guess > todayIso() ? todayIso() : guess;
  }

  private perMonth(items: Shipment[], dateOf: (s: Shipment) => string | undefined): number[] {
    const keys = this.months().map((m) => m.key);
    const out = keys.map(() => 0);
    for (const s of items) {
      const d = dateOf(s);
      const i = d ? keys.indexOf(d.slice(0, 7)) : -1;
      if (i >= 0) out[i]++;
    }
    return out;
  }

  readonly openedPerMonth = computed(() => this.perMonth(this.opened(), (s) => s.openedAt));
  readonly closedPerMonth = computed(() => this.perMonth(this.opened().filter((s) => s.status === 'closed'), (s) => this.endDate(s)));

  /** Stock de dossiers en cours à la fin de chaque mois. */
  readonly activeStock = computed(() =>
    this.months().map((m) => this.opened().filter((s) => s.status !== 'cancelled' && s.openedAt <= m.end && (this.endDate(s) ?? '9999') > m.end).length),
  );

  /* ------------------------------------------------------------ graphiques */

  readonly evolutionSeries = computed<ChartSeries[]>(() => [
    { name: 'Ouvertures', color: 'var(--brand)', data: this.openedPerMonth() },
    { name: 'Clôtures', color: 'var(--success)', data: this.closedPerMonth() },
  ]);

  readonly volumeSeries = computed<ChartSeries[]>(() =>
    TYPES.map((t) => ({ name: OPERATION_TYPE_LABEL[t], color: TYPE_COLOR[t], data: this.perMonth(this.opened().filter((s) => s.type === t), (s) => s.openedAt) }))
      .filter((s) => s.data.some((v) => v > 0)),
  );

  readonly typeSlices = computed<DonutSlice[]>(() => {
    const live = this.opened().filter((s) => !s.archived);
    return TYPES.map((t) => ({ label: OPERATION_TYPE_LABEL[t], color: TYPE_COLOR[t], value: live.filter((s) => s.type === t).length })).filter((s) => s.value > 0);
  });
  readonly typeTotal = computed(() => this.typeSlices().reduce((n, s) => n + s.value, 0));

  readonly statusSlices = computed<StatusSlice[]>(() => {
    const live = this.ops.liveShipments();
    const total = Math.max(1, live.length);
    return ALL_STATUSES.map((status) => {
      const value = live.filter((s) => s.status === status).length;
      return { status, label: STATUS_LABEL[status], value, color: STATUS_COLOR[status], share: Math.round((value / total) * 100) };
    }).filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
  });

  readonly agencyLabels = computed(() => (this.tenantCtx.tenant()?.agencies ?? []).map((a) => a.name.replace(/^Agence\s+/i, '')));
  readonly agencySeries = computed<ChartSeries[]>(() => {
    const agencies = this.tenantCtx.tenant()?.agencies ?? [];
    const live = this.ops.liveShipments();
    const count = (id: string, f: (s: Shipment) => boolean): number => live.filter((s) => s.agencyId === id && f(s)).length;
    return [
      { name: 'En cours', color: 'var(--brand)', data: agencies.map((a) => count(a.id, (s) => ACTIVE_STATUSES.includes(s.status))) },
      { name: 'En retard', color: 'var(--danger)', data: agencies.map((a) => count(a.id, (s) => this.ops.isLate(s))) },
      { name: 'Clôturés', color: 'var(--success)', data: agencies.map((a) => count(a.id, (s) => s.status === 'closed')) },
    ];
  });

  /* ------------------------------------------------------------ indicateurs */

  private monthlySum<T>(items: T[], dateOf: (x: T) => string, amountOf: (x: T) => number): number[] {
    const keys = this.months().map((m) => m.key);
    const out = keys.map(() => 0);
    for (const x of items) { const i = keys.indexOf(dateOf(x).slice(0, 7)); if (i >= 0) out[i] += amountOf(x); }
    return out;
  }

  private readonly billableExpenses = computed(() => this.ops.expenses().filter((e) => e.status !== 'rejected' && e.status !== 'draft'));
  private readonly billedInvoices = computed(() => this.ops.invoices().filter((i) => i.status !== 'cancelled' && i.status !== 'draft'));

  private pct(current: number, previous: number): number | null {
    if (previous <= 0) return null;
    return Math.round(((current - previous) / previous) * 100);
  }

  readonly kpi = computed(() => {
    const base = this.ops.kpis();
    const today = todayIso();
    const expenses = this.billableExpenses();
    const invoices = this.billedInvoices();
    const monthStart = today.slice(0, 7) + '-01';
    const prevMonthStart = shiftDays(monthStart, -1).slice(0, 7) + '-01';
    const prevSameDay = shiftDays(prevMonthStart, Number(today.slice(8, 10)) - 1);
    const mtd = expenses.filter((e) => e.date >= monthStart && e.date <= today).reduce((n, e) => n + e.amountXof, 0);
    const prevMtd = expenses.filter((e) => e.date >= prevMonthStart && e.date <= prevSameDay).reduce((n, e) => n + e.amountXof, 0);
    const d30 = shiftDays(today, -30);
    const d60 = shiftDays(today, -60);
    const rev = invoices.filter((i) => i.issuedAt > d30).reduce((n, i) => n + i.amountXof, 0);
    const revPrev = invoices.filter((i) => i.issuedAt > d60 && i.issuedAt <= d30).reduce((n, i) => n + i.amountXof, 0);
    const closed = this.opened().filter((s) => s.status === 'closed');
    const closed30 = closed.filter((s) => (this.endDate(s) ?? '') > d30).length;
    const closedPrev = closed.filter((s) => { const e = this.endDate(s) ?? ''; return e > d60 && e <= d30; }).length;
    const live = this.ops.liveShipments();
    const inProgress = live.filter((s) => ['in_transit', 'arrived', 'customs', 'released', 'unloading'].includes(s.status));
    const late = live.filter((s) => this.ops.isLate(s));
    const pending = live.filter((s) => PENDING_STATUSES.includes(s.status));
    return {
      ...base,
      sparkActive: this.activeStock(),
      sparkPending: this.perMonth(pending, (s) => s.openedAt),
      sparkLate: this.perMonth(late, (s) => s.dueAt),
      sparkClosed: this.closedPerMonth(),
      sparkInProgress: this.perMonth(inProgress, (s) => s.openedAt),
      sparkExpenses: this.monthlySum(expenses, (e) => e.date, (e) => e.amountXof),
      sparkRevenue: this.monthlySum(invoices, (i) => i.issuedAt, (i) => i.amountXof),
      expensesDelta: this.pct(mtd, prevMtd),
      revenueDelta: this.pct(rev, revPrev),
      closedDelta: this.pct(closed30, closedPrev),
      closed30,
      urgent: live.filter((s) => s.priority === 'urgent' && !TERMINAL.includes(s.status)).length,
    };
  });

  /* ------------------------------------------------------- actions à mener */

  /** Dossiers nécessitant une action : retards, incidents, documents à régulariser, échéances proches… */
  readonly actionItems = computed<ActionItem[]>(() => {
    const today = todayIso();
    const soon = shiftDays(today, 3);
    const docIssues = new Map<string, number>();
    for (const d of this.ops.documents()) {
      if (d.shipmentId && ['missing', 'expired', 'rejected'].includes(d.status)) docIssues.set(d.shipmentId, (docIssues.get(d.shipmentId) ?? 0) + 1);
    }
    const incidents = new Map<string, number>();
    for (const i of this.ops.incidents()) {
      if (i.shipmentId && (i.status === 'open' || i.status === 'investigating')) incidents.set(i.shipmentId, (incidents.get(i.shipmentId) ?? 0) + 1);
    }
    const items: ActionItem[] = [];
    for (const s of this.ops.liveShipments()) {
      if (TERMINAL.includes(s.status)) continue;
      const reasons: ActionReason[] = [];
      let score = 0;
      const late = this.ops.daysLate(s);
      if (late) { reasons.push({ label: `En retard de ${late} j`, tone: 'danger' }); score += 100 + late; }
      const inc = incidents.get(s.id);
      if (inc) { reasons.push({ label: inc > 1 ? `${inc} incidents ouverts` : 'Incident ouvert', tone: 'danger' }); score += 60; }
      if (s.priority === 'urgent') { reasons.push({ label: 'Priorité urgente', tone: 'warning' }); score += 40; }
      const docs = docIssues.get(s.id);
      if (docs) { reasons.push({ label: docs > 1 ? `${docs} documents à régulariser` : 'Document à régulariser', tone: 'warning' }); score += 30; }
      if (!late && s.status !== 'draft' && s.dueAt >= today && s.dueAt <= soon) { reasons.push({ label: 'Échéance sous 3 j', tone: 'warning' }); score += 25; }
      if (s.status === 'on_hold') { reasons.push({ label: 'Dossier en attente', tone: 'warning' }); score += 20; }
      if (s.status === 'draft') { reasons.push({ label: 'Brouillon à finaliser', tone: 'info' }); score += 5; }
      if (reasons.length) items.push({ shipment: s, clientName: this.ops.clientName(s.clientId), reasons, score });
    }
    return items.sort((a, b) => b.score - a.score);
  });
}
