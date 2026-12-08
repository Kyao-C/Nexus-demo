import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { OperationsService, ACTIVE_STATUSES, todayIso } from '../../core/services/operations.service';
import { ComplianceService } from '../../core/services/compliance.service';
import { AuditService, IdentityService } from '../../core/services/audit-notification-identity.service';
import { TenantStoreFactory } from '../../core/services/tenant-store';
import { Quote, Shipment, ShipmentStatus, TransportMode, MODE_LABEL } from '../../core/models/operations.model';
import { AuditEvent } from '../../core/models/compliance.model';
import { Tone } from '../../shared/ui';
import { formatXof } from '../../shared/pipes/format.pipes';
import { arcPoints, MapMarker, MapRoute } from '../../shared/ui/map';
import { FunnelStage, DonutSlice } from '../../shared/charts/charts';
import {
  PerformanceAnalyticsService, addDaysIso, computeKpis, computeSeries, deltaPct, evenBuckets, resolveRanges, scopeShipments,
} from '../performance/performance-analytics.service';
import { INTEGRATIONS, IntegrationDef, IntegrationState, simulateHealth } from './dashboard-integrations';

/* ===================================================================== types */

export interface DashKpi {
  key: string;
  label: string;
  icon: string;
  tone: Tone;
  value: string | number;
  hint: string;
  delta: number | null;
  upIsGood: boolean;
  spark: number[];
  link: string;
}

export interface BoardCard { id: string; reference: string; client: string; mode: TransportMode; route: string; dueAt: string; late: boolean; urgent: boolean }
export interface BoardColumn { key: string; label: string; tone: Tone; total: number; cards: BoardCard[] }

export interface TrackedShipment { id: string; reference: string; client: string; mode: TransportMode; route: string; statusLabel: string; late: boolean; eta: string; progress: number }

export interface WorkItem { key: string; label: string; hint: string; count: number; icon: string; tone: Tone; link: string }

const MODE_ICON: Record<TransportMode, string> = { sea: 'ship', air: 'plane', road: 'truck', rail: 'train' };
export const modeIcon = (m: TransportMode): string => MODE_ICON[m];
export const MODE_COLOR: Record<TransportMode, string> = { sea: 'var(--brand)', air: 'var(--violet)', road: 'var(--cyan)', rail: 'var(--warning)' };

const IN_PROGRESS: ShipmentStatus[] = ['in_transit', 'arrived', 'customs', 'released', 'unloading'];

const COLUMNS: { key: string; label: string; tone: Tone; statuses: ShipmentStatus[] }[] = [
  { key: 'opened', label: 'Ouverts', tone: 'info', statuses: ['opened', 'on_hold'] },
  { key: 'transit', label: 'En transit', tone: 'cyan', statuses: ['in_transit'] },
  { key: 'customs', label: 'En douane', tone: 'warning', statuses: ['arrived', 'customs'] },
  { key: 'release', label: 'Mainlevée', tone: 'violet', statuses: ['released', 'unloading'] },
  { key: 'delivered', label: 'Livrés', tone: 'success', statuses: ['delivered'] },
];

const STATUS_NAME: Partial<Record<ShipmentStatus, string>> = { in_transit: 'En transit', arrived: 'Arrivé', customs: 'En douane', released: 'Mainlevée', unloading: 'Déchargement' };

/**
 * Données agrégées du tableau de bord exécutif.
 * Toutes les valeurs dérivent de OperationsService, ComplianceService et AuditService (donc du tenant actif) ;
 * les calculs de période réutilisent ceux du module Performance pour garantir des chiffres cohérents.
 */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly auth = inject(AuthService);
  private readonly ctx = inject(TenantContextService);
  private readonly ops = inject(OperationsService);
  private readonly compliance = inject(ComplianceService);
  private readonly auditSvc = inject(AuditService);
  private readonly identity = inject(IdentityService);
  private readonly analytics = inject(PerformanceAnalyticsService);
  private readonly quoteStore = inject(TenantStoreFactory).create('quotes');

  /* ------------------------------------------------------------- droits */

  readonly canOps = computed(() => this.ctx.canUseModule('operations'));
  readonly canFinance = computed(() => this.canOps() && this.auth.can('finance:read'));
  readonly canQuotes = computed(() => this.ctx.canUseModule('customer'));
  readonly canCompliance = computed(() => this.ctx.canUseModule('compliance'));
  readonly canAudit = computed(() => this.auth.can('audit:read'));
  readonly canPerformance = computed(() => this.ctx.canUseModule('performance'));
  readonly canCreate = computed(() => this.canOps() && this.auth.can('operations:write'));

  readonly loading = computed(() => this.ops.loading() || this.quoteStore.loading());
  readonly today = computed(() => todayIso());

  /* ---------------------------------------------------------------- KPI */

  /** Nombre de dossiers « ouverts » (non terminés) à une date donnée, selon un prédicat optionnel. */
  private openAt(date: string, pred: (s: Shipment) => boolean = () => true): number {
    return this.ops.liveShipments().filter((s) => s.status !== 'draft' && s.status !== 'cancelled' && pred(s) && s.openedAt <= date && (!s.closedAt || s.closedAt > date)).length;
  }

  private readonly weeks = computed(() => evenBuckets({ from: addDaysIso(this.today(), -83), to: this.today() }, 12));

  readonly kpis = computed<DashKpi[]>(() => {
    const today = this.today();
    const weeks = this.weeks();
    const k = this.ops.kpis();
    const ranges = resolveRanges({ period: '30d', from: '', to: '' }, today);
    const all = { agencyId: 'all', type: 'all' } as const;
    const data = this.analytics.data();
    const cur = computeKpis(data, all, ranges.current);
    const prev = computeKpis(data, all, ranges.previous);
    const sea = (s: Shipment): boolean => s.mode === 'sea';
    const air = (s: Shipment): boolean => s.mode === 'air';
    const activeOf = (mode: TransportMode): number => this.ops.liveShipments().filter((s) => s.mode === mode && ACTIVE_STATUSES.includes(s.status)).length;
    const spark = (pred?: (s: Shipment) => boolean): number[] => weeks.map((w) => this.openAt(w.to, pred));
    const closedSpark = weeks.map((w) => this.ops.shipments().filter((s) => s.closedAt && s.closedAt.slice(0, 10) >= w.from && s.closedAt.slice(0, 10) <= w.to).length);
    const trend = (pred?: (s: Shipment) => boolean): number | null => deltaPct(this.openAt(today, pred), this.openAt(addDaysIso(today, -30), pred));
    const share = (n: number): string => (k.active ? `${Math.round((n / k.active) * 100)} % des dossiers actifs` : 'aucun dossier actif');

    const list: DashKpi[] = [
      { key: 'active', label: 'Dossiers actifs', icon: 'package', tone: 'info', value: k.active, hint: `${k.late} en retard · ${k.inTransit} en transit`, delta: trend(), upIsGood: true, spark: spark(), link: '/app/operations/shipments' },
      { key: 'closed', label: 'Dossiers clôturés (30 j)', icon: 'clipboard-check', tone: 'success', value: cur.closed, hint: 'vs 30 jours précédents', delta: deltaPct(cur.closed, prev.closed), upIsGood: true, spark: closedSpark, link: '/app/operations/shipments' },
      { key: 'sea', label: 'Opérations maritimes', icon: 'ship', tone: 'info', value: activeOf('sea'), hint: share(activeOf('sea')), delta: trend(sea), upIsGood: true, spark: spark(sea), link: '/app/operations/tracking' },
      { key: 'air', label: 'Opérations aériennes', icon: 'plane', tone: 'violet', value: activeOf('air'), hint: share(activeOf('air')), delta: trend(air), upIsGood: true, spark: spark(air), link: '/app/operations/tracking' },
    ];
    if (this.canFinance()) {
      list.push({ key: 'revenue', label: 'Chiffre d’affaires (30 j)', icon: 'circle-dollar-sign', tone: 'cyan', value: formatXof(cur.revenue, 'compact'), hint: `${cur.marginRate === null ? '—' : cur.marginRate.toLocaleString('fr-FR') + ' %'} de marge brute`, delta: deltaPct(cur.revenue, prev.revenue), upIsGood: true, spark: computeSeries(data, all, ranges.current, evenBuckets(ranges.current, 12)).revenue, link: '/app/performance' });
    } else {
      list.push({ key: 'late', label: 'Dossiers en retard', icon: 'hourglass', tone: 'danger', value: k.late, hint: 'échéance dépassée', delta: null, upIsGood: false, spark: weeks.map((w) => this.openAt(w.to, (s) => s.dueAt < w.to)), link: '/app/operations/shipments' });
    }
    return list;
  });

  /* ---------------------------------------------------------- kanban */

  readonly board = computed<BoardColumn[]>(() => {
    const live = this.ops.liveShipments();
    return COLUMNS.map((col) => {
      const rows = live.filter((s) => col.statuses.includes(s.status));
      const sorted = [...rows].sort((a, b) => (col.key === 'delivered' ? b.openedAt.localeCompare(a.openedAt) : Number(this.ops.isLate(b)) - Number(this.ops.isLate(a)) || a.dueAt.localeCompare(b.dueAt)));
      return { key: col.key, label: col.label, tone: col.tone, total: rows.length, cards: sorted.slice(0, 3).map((s) => this.toCard(s)) };
    });
  });

  private toCard(s: Shipment): BoardCard {
    return { id: s.id, reference: s.reference, client: this.ops.clientName(s.clientId), mode: s.mode, route: `${s.origin.code} → ${s.destination.code}`, dueAt: s.dueAt, late: this.ops.isLate(s), urgent: s.priority === 'urgent' };
  }

  /* -------------------------------------------------------------- carte */

  readonly tracked = computed<TrackedShipment[]>(() =>
    this.ops.liveShipments().filter((s) => IN_PROGRESS.includes(s.status)).slice(0, 60).map((s) => ({
      id: s.id, reference: s.reference, client: this.ops.clientName(s.clientId), mode: s.mode, route: `${s.origin.city} → ${s.destination.city}`,
      statusLabel: STATUS_NAME[s.status] ?? s.status, late: this.ops.isLate(s), eta: s.eta, progress: s.progress,
    })));

  mapData(modeFilter: TransportMode | 'all', selectedId: string | null): { markers: MapMarker[]; routes: MapRoute[]; count: number } {
    const ids = new Set(this.tracked().filter((t) => modeFilter === 'all' || t.mode === modeFilter).map((t) => t.id));
    const markers: MapMarker[] = [];
    const routes: MapRoute[] = [];
    for (const s of this.ops.liveShipments().filter((x) => ids.has(x.id))) {
      const from: [number, number] = [s.origin.lat, s.origin.lng];
      const to: [number, number] = [s.destination.lat, s.destination.lng];
      const fraction = s.status === 'in_transit' ? Math.min(0.9, Math.max(0.1, s.progress / 55)) : 1;
      const pts = arcPoints(from, to);
      const at = pts[Math.round(fraction * (pts.length - 1))];
      routes.push({ id: s.id, from, to, progress: fraction, color: MODE_COLOR[s.mode], highlighted: s.id === selectedId });
      markers.push({ id: s.id, lat: at[0], lng: at[1], icon: MODE_ICON[s.mode], tone: this.ops.isLate(s) ? 'danger' : s.mode === 'air' ? 'violet' : s.mode === 'road' ? 'cyan' : 'info', label: s.reference });
    }
    return { markers, routes, count: ids.size };
  }

  readonly trackedModes = computed<TransportMode[]>(() => {
    const present = new Set(this.tracked().map((t) => t.mode));
    return (['sea', 'air', 'road', 'rail'] as TransportMode[]).filter((m) => present.has(m));
  });

  /* --------------------------------------------------------------- devis */

  readonly quotes = this.quoteStore.items;

  readonly funnel = computed<{ stages: FunnelStage[]; openAmount: number; conversion: number | null; total: number }>(() => {
    const q: Quote[] = this.quotes();
    const count = (...st: Quote['status'][]): number => q.filter((x) => st.includes(x.status)).length;
    const received = q.length;
    const processed = received - count('new');
    const sent = count('sent', 'accepted', 'rejected');
    const accepted = count('accepted');
    const stages: FunnelStage[] = [
      { label: 'Demandes reçues', value: received, color: 'var(--brand)' },
      { label: 'En traitement', value: processed, color: 'var(--cyan)' },
      { label: 'Devis envoyés', value: sent, color: 'var(--violet)' },
      { label: 'Devis acceptés', value: accepted, color: 'var(--success)' },
    ];
    return {
      stages, total: received,
      openAmount: q.filter((x) => ['new', 'in_progress', 'sent'].includes(x.status)).reduce((n, x) => n + x.amountXof, 0),
      conversion: sent ? Math.round((accepted / sent) * 100) : null,
    };
  });

  /* --------------------------------------------------- douane / conformité */

  readonly workItems = computed<WorkItem[]>(() => {
    const items: WorkItem[] = [];
    if (this.canOps()) {
      const docs = this.ops.documents();
      const live = new Set(this.ops.liveShipments().map((s) => s.id));
      items.push(
        { key: 'declarations', label: 'Déclarations en attente', hint: 'à déposer ou à valider en douane', count: docs.filter((d) => d.kind === 'declaration' && d.status === 'pending' && (!d.shipmentId || live.has(d.shipmentId))).length, icon: 'file-text', tone: 'info', link: '/app/operations/documents' },
        { key: 'customs', label: 'Dossiers en douane', hint: 'formalités en cours', count: this.ops.liveShipments().filter((s) => s.status === 'customs').length, icon: 'landmark', tone: 'warning', link: '/app/operations/tracking' },
        { key: 'documents', label: 'Documents manquants ou expirés', hint: 'à régulariser', count: docs.filter((d) => (d.status === 'missing' || d.status === 'expired') && (!d.shipmentId || live.has(d.shipmentId))).length, icon: 'file-warning', tone: 'danger', link: '/app/operations/documents' },
      );
    }
    if (this.canCompliance()) {
      items.push({ key: 'validations', label: 'Validations en attente', hint: `${this.compliance.myPendingValidations().length} à traiter par vous`, count: this.compliance.pendingValidations().length, icon: 'shield-check', tone: 'violet', link: '/app/compliance/validations' });
    }
    return items;
  });

  /* ------------------------------------------------------------ transport */

  readonly utilization = computed<{ slices: DonutSlice[]; total: number }>(() => {
    const live = this.ops.liveShipments().filter((s) => ACTIVE_STATUSES.includes(s.status));
    const slices = (['sea', 'air', 'road', 'rail'] as TransportMode[]).map((m) => ({ label: MODE_LABEL[m], value: live.filter((s) => s.mode === m).length, color: MODE_COLOR[m] }));
    return { slices: slices.filter((s) => s.value > 0), total: live.length };
  });

  /* ----------------------------------------------------------- ponctualité */

  readonly onTime = computed(() => {
    const today = this.today();
    const f = { agencyId: 'all', type: 'all' } as const;
    const data = this.analytics.data();
    const { current } = resolveRanges({ period: '12m', from: '', to: '' }, today);
    const series = computeSeries(data, f, current);
    const rate30 = computeKpis(data, f, resolveRanges({ period: '30d', from: '', to: '' }, today).current).onTimeRate;
    const rate90 = computeKpis(data, f, resolveRanges({ period: '90d', from: '', to: '' }, today).current).onTimeRate;
    return { labels: series.labels, values: series.onTime, rate30, rate90, scoped: scopeShipments(data.shipments, f).length };
  });

  /* ------------------------------------------------------------ activité */

  readonly activities = computed<(AuditEvent & { initials: string })[]>(() =>
    this.auditSvc.events().slice(0, 7).map((e) => ({ ...e, initials: this.identity.initials(e.userId) })));

  /* -------------------------------------------------------- intégrations */

  private readonly tests = signal<Record<string, { at: string; ok: boolean }>>({});

  readonly integrations = computed<IntegrationState[]>(() => {
    const tenantId = this.auth.tenantId() ?? '';
    const tests = this.tests();
    return INTEGRATIONS.filter((i) => this.integrationVisible(i)).map((i) => {
      const t = tests[`${tenantId}:${i.key}`];
      return { ...i, ...simulateHealth(tenantId, i.key, t) };
    });
  });

  private integrationVisible(i: IntegrationDef): boolean {
    return (!i.module || this.ctx.moduleEnabled(i.module)) && (!i.permission || this.auth.can(i.permission));
  }

  /** Simule un test de connexion : toujours déterministe (aucun appel réseau réel). */
  testIntegration(key: string): boolean {
    const tenantId = this.auth.tenantId() ?? '';
    const state = simulateHealth(tenantId, key);
    const ok = state.status !== 'down';
    this.tests.update((t) => ({ ...t, [`${tenantId}:${key}`]: { at: new Date().toISOString(), ok } }));
    return ok;
  }
}
