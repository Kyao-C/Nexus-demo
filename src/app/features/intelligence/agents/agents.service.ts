import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AgentKey, AgentRun } from '../../../core/models/ai.model';
import { AuditService } from '../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../core/services/auth.service';
import { ACTIVE_STATUSES, OperationsService } from '../../../core/services/operations.service';
import { TenantStoreFactory } from '../../../core/services/tenant-store';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { formatXof } from '../../../shared/pipes/format.pipes';
import { Tone } from '../../../shared/ui';
import { DocumentAnalysisService } from '../documents/document-analysis.service';
import { InsightsService } from '../insights/insights.service';
import { AGENTS, AGENT_BY_KEY } from './agents.catalog';

export interface AgentIndicator { label: string; value: string; tone?: Tone }
export interface AgentStats { runs: number; successRate: number | null; avgMs: number | null; lastAt: string | null }

const PROBLEM_DOCS = ['missing', 'rejected', 'expired'];
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n > 1 ? many : one}`;
const allEnabled = (): Record<AgentKey, boolean> => Object.fromEntries(AGENTS.map((a) => [a.key, true])) as Record<AgentKey, boolean>;

/** Agents IA (simulés) : statut activable, indicateurs calculés sur les données du tenant et historique d'exécutions persisté. */
@Injectable({ providedIn: 'root' })
export class AgentsService {
  private readonly ops = inject(OperationsService);
  private readonly insights = inject(InsightsService);
  private readonly docs = inject(DocumentAnalysisService);
  private readonly audit = inject(AuditService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly stores = inject(TenantStoreFactory);
  private readonly runStore = this.stores.create('agentRuns');
  private readonly quotes = this.stores.create('quotes');
  private readonly claims = this.stores.create('claims');

  readonly loading = this.runStore.loading;
  readonly runs = computed(() => [...this.runStore.items()].sort((a, b) => b.at.localeCompare(a.at)));
  readonly enabled = signal<Record<AgentKey, boolean>>(allEnabled());
  readonly running = signal<ReadonlySet<AgentKey>>(new Set());
  readonly activeCount = computed(() => AGENTS.filter((a) => this.enabled()[a.key]).length);

  private seq = 0;

  constructor() {
    effect(() => {
      this.stores.tenantId();
      untracked(() => { this.seq++; this.enabled.set(allEnabled()); this.running.set(new Set()); });
    });
  }

  runsFor(key: AgentKey): AgentRun[] { return this.runs().filter((r) => r.agentKey === key); }

  stats(key: AgentKey): AgentStats {
    const list = this.runsFor(key);
    if (!list.length) return { runs: 0, successRate: null, avgMs: null, lastAt: null };
    return {
      runs: list.length, successRate: Math.round((list.filter((r) => r.status === 'success').length / list.length) * 100),
      avgMs: Math.round(list.reduce((n, r) => n + r.durationMs, 0) / list.length), lastAt: list[0].at,
    };
  }

  /** Indicateurs métier de l'agent, calculés en direct sur les données du tenant. */
  indicators(key: AgentKey): AgentIndicator[] {
    const k = this.ops.kpis();
    switch (key) {
      case 'transit': return [{ label: 'Dossiers surveillés', value: String(k.active) }, { label: 'À risque', value: String(this.insights.risks().filter((r) => r.score >= 4).length), tone: 'warning' }];
      case 'document': return [{ label: 'Pièces à régulariser', value: String(this.problemDocs().length), tone: 'warning' }, { label: 'Analysés (session)', value: String(this.docs.analyses().length) }];
      case 'customer': return [{ label: 'Réclamations ouvertes', value: String(this.openClaims()), tone: this.openClaims() ? 'warning' : 'success' }, { label: 'Clients actifs', value: String(this.ops.clients().filter((c) => c.status === 'active').length) }];
      case 'finance': return [{ label: 'Créances ouvertes', value: formatXof(k.receivablesXof, 'compact') }, { label: 'En retard', value: formatXof(k.overdueXof, 'compact'), tone: k.overdueXof ? 'danger' : 'success' }];
      case 'commercial': return [{ label: 'Devis en cours', value: String(this.openQuotes()) }, { label: 'Prospects', value: String(this.ops.clients().filter((c) => c.status === 'prospect').length), tone: 'info' }];
      case 'management': return [{ label: 'Santé de l’activité', value: `${this.insights.health().score}/100`, tone: this.insights.health().tone }, { label: 'Insights ouverts', value: String(this.insights.counts().total) }];
    }
  }

  /** Bascule le statut ; la mise en pause demande une confirmation. */
  async toggle(key: AgentKey): Promise<void> {
    const on = !this.enabled()[key];
    if (!on) {
      const ok = await this.confirm.ask({ title: `Mettre ${AGENT_BY_KEY[key].name} en pause ?`, message: 'L’agent ne pourra plus être exécuté tant qu’il n’aura pas été réactivé. L’historique est conservé.', confirmLabel: 'Mettre en pause', tone: 'danger' });
      if (!ok) return;
    }
    this.setEnabled(key, on);
  }

  setEnabled(key: AgentKey, on: boolean): void {
    this.enabled.update((e) => ({ ...e, [key]: on }));
    const name = AGENT_BY_KEY[key].name;
    this.audit.log({ action: on ? 'Activation d’un agent IA' : 'Désactivation d’un agent IA', resourceType: 'agent', resourceId: key, resourceLabel: name });
    this.toast.success(on ? `${name} activé` : `${name} désactivé`, on ? 'L’agent peut de nouveau être exécuté.' : 'L’agent est en pause : aucune exécution ne sera lancée.');
  }

  /** Lance une exécution simulée : le résultat est calculé sur les données réelles du tenant puis enregistré comme `AgentRun`. */
  async launch(key: AgentKey): Promise<AgentRun | null> {
    const def = AGENT_BY_KEY[key];
    const tenantId = this.auth.tenantId();
    if (!tenantId || this.running().has(key)) return null;
    if (!this.enabled()[key]) { this.toast.warning('Agent désactivé', `Activez ${def.name} pour lancer une exécution.`); return null; }
    const run = this.seq;
    this.running.update((s) => new Set(s).add(key));
    const duration = 900 + Math.round(Math.random() * 600);
    await new Promise((r) => setTimeout(r, duration));
    if (run !== this.seq) return null;
    const result = this.compute(key);
    const entry: AgentRun = { id: `${tenantId}-run-${Date.now()}`, tenantId, agentKey: key, at: new Date().toISOString(), task: def.task, outcome: result.outcome, durationMs: duration, status: result.status };
    this.runStore.upsert(entry);
    this.running.update((s) => { const n = new Set(s); n.delete(key); return n; });
    this.audit.log({ action: 'Exécution d’un agent IA (simulée)', resourceType: 'agent', resourceId: key, resourceLabel: def.name, context: result.outcome });
    this.toast.success(`${def.name} — exécution terminée`, result.outcome);
    return entry;
  }

  /* ---------------------------------------------------------------- calculs */

  private problemDocs() {
    const live = new Set(this.ops.liveShipments().filter((s) => !['closed', 'cancelled'].includes(s.status)).map((s) => s.id));
    return this.ops.documents().filter((d) => d.shipmentId && live.has(d.shipmentId) && PROBLEM_DOCS.includes(d.status));
  }
  private openClaims(): number { return this.claims.items().filter((c) => c.status === 'open' || c.status === 'in_review').length; }
  private openQuotes(): number { return this.quotes.items().filter((q) => ['new', 'in_progress', 'sent'].includes(q.status)).length; }

  private compute(key: AgentKey): { outcome: string; status: AgentRun['status'] } {
    const k = this.ops.kpis();
    switch (key) {
      case 'transit': {
        const risks = this.insights.risks().filter((r) => r.score >= 4);
        return { outcome: `${plural(risks.length, 'dossier')} à risque identifié${risks.length > 1 ? 's' : ''}, dont ${k.late} en retard`, status: risks.length ? 'warning' : 'success' };
      }
      case 'document': {
        const docs = this.problemDocs();
        const files = new Set(docs.map((d) => d.shipmentId)).size;
        return { outcome: docs.length ? `${plural(docs.length, 'document')} à régulariser sur ${plural(files, 'dossier')}` : 'Aucune anomalie documentaire détectée', status: docs.length ? 'warning' : 'success' };
      }
      case 'customer': {
        const clients = new Set(this.ops.liveShipments().filter((s) => ACTIVE_STATUSES.includes(s.status)).map((s) => s.clientId)).size;
        return { outcome: `${plural(clients, 'message')} de suivi préparé${clients > 1 ? 's' : ''} · ${plural(this.openClaims(), 'réclamation ouverte', 'réclamations ouvertes')}`, status: 'success' };
      }
      case 'finance': {
        const unusual = this.insights.insights().filter((i) => i.type === 'unusual_expense').length;
        return { outcome: `${formatXof(k.receivablesXof, 'compact')} à encaisser dont ${formatXof(k.overdueXof, 'compact')} en retard · ${plural(unusual, 'dépense inhabituelle')}`, status: k.overdueXof || unusual ? 'warning' : 'success' };
      }
      case 'commercial': {
        const prospects = this.ops.clients().filter((c) => c.status === 'prospect').length;
        return { outcome: `${plural(this.openQuotes(), 'devis')} en cours à prioriser · ${plural(prospects, 'prospect')} à qualifier`, status: 'success' };
      }
      case 'management': {
        const h = this.insights.health();
        return { outcome: `Synthèse générée : santé ${h.score}/100 (${h.label.toLowerCase()}) · ${plural(this.insights.counts().total, 'insight')} ouvert${this.insights.counts().total > 1 ? 's' : ''} · CA 30 j ${formatXof(k.revenue30dXof, 'compact')}`, status: h.tone === 'success' ? 'success' : 'warning' };
      }
    }
  }
}
