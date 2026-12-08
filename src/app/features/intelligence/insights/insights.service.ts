import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AiInsight, InsightType } from '../../../core/models/ai.model';
import { Incident, NexusDocument, Severity, Shipment, ShipmentStatus, STATUS_LABEL } from '../../../core/models/operations.model';
import { AuditService, IdentityService } from '../../../core/services/audit-notification-identity.service';
import { ComplianceService } from '../../../core/services/compliance.service';
import { OperationsService, todayIso } from '../../../core/services/operations.service';
import { TenantStoreFactory } from '../../../core/services/tenant-store';
import { ToastService } from '../../../core/services/ui.service';
import { formatXof } from '../../../shared/pipes/format.pipes';

export const SEVERITY_RANK: Record<Severity, number> = { low: 1, medium: 2, high: 3, critical: 4 };

export interface Insight extends AiInsight {
  /** Libellé court de l'action recommandée. */
  recommendation: string;
  /** Indicateur chiffré mis en avant (montant, nombre de jours…). */
  metric?: string;
  /** Catégorie d'incident proposée si l'utilisateur crée un incident depuis l'insight. */
  incidentCategory: Incident['category'];
  clientId?: string;
}

export interface ShipmentRisk {
  shipment: Shipment;
  score: number;
  level: Severity;
  reasons: string[];
  docIssues: number;
}

export const INSIGHT_TYPE_META: Record<InsightType, { label: string; icon: string; tone: 'danger' | 'warning' | 'info' | 'cyan' | 'violet' }> = {
  delay_risk: { label: 'Risques de retard', icon: 'timer', tone: 'danger' },
  doc_anomaly: { label: 'Anomalies documentaires', icon: 'file-warning', tone: 'warning' },
  unusual_expense: { label: 'Dépenses inhabituelles', icon: 'receipt', tone: 'violet' },
  optimization: { label: 'Optimisations', icon: 'lightbulb', tone: 'cyan' },
  alert: { label: 'Alertes intelligentes', icon: 'siren', tone: 'info' },
};

const DAY = 86_400_000;
/** Écart en jours (a − b) entre deux dates ISO. */
export const dayDiff = (a: string, b: string): number => Math.round((Date.parse(a.slice(0, 10)) - Date.parse(b.slice(0, 10))) / DAY);
const PROBLEM_DOCS = ['missing', 'rejected', 'expired'];
const SHIPPING_STATUSES: ShipmentStatus[] = ['opened', 'in_transit', 'arrived', 'customs', 'released', 'unloading', 'on_hold'];

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Moteur d'insights : tout est calculé à partir des données réelles du tenant (aucun modèle d'IA n'est connecté).
 * Les règles sont déterministes : seuils d'échéance, anomalies documentaires, écart à la médiane de dépenses, etc.
 */
@Injectable({ providedIn: 'root' })
export class InsightsService {
  private readonly ops = inject(OperationsService);
  private readonly comp = inject(ComplianceService);
  private readonly identity = inject(IdentityService);
  private readonly audit = inject(AuditService);
  private readonly toast = inject(ToastService);
  private readonly tenantId = inject(TenantStoreFactory).tenantId;

  /** Insights marqués « traités » (en mémoire pour la session). */
  readonly handled = signal<ReadonlySet<string>>(new Set());

  constructor() {
    effect(() => {
      this.tenantId();
      untracked(() => this.handled.set(new Set()));
    });
  }

  private readonly problemDocs = computed(() => {
    const map = new Map<string, NexusDocument[]>();
    for (const d of this.ops.documents()) {
      if (!d.shipmentId || !PROBLEM_DOCS.includes(d.status)) continue;
      map.set(d.shipmentId, [...(map.get(d.shipmentId) ?? []), d]);
    }
    return map;
  });

  /** Score de risque par dossier actif (retard, documents, incidents, validations, valeur). */
  readonly risks = computed<ShipmentRisk[]>(() => {
    const docs = this.problemDocs();
    const pendingFiles = new Set(this.comp.pendingValidations().filter((v) => v.resourceType === 'shipment').map((v) => v.resourceId));
    const openInc = new Map<string, number>();
    for (const i of this.ops.incidents()) if (i.shipmentId && (i.status === 'open' || i.status === 'investigating')) openInc.set(i.shipmentId, (openInc.get(i.shipmentId) ?? 0) + 1);
    const today = todayIso();
    const list: ShipmentRisk[] = [];
    for (const s of this.ops.liveShipments()) {
      if (!SHIPPING_STATUSES.includes(s.status)) continue;
      let score = 0;
      const reasons: string[] = [];
      const late = this.ops.daysLate(s);
      if (late > 0) { score += 3 + Math.min(4, Math.floor(late / 4)); reasons.push(`Retard de ${late} j sur l’échéance`); }
      else if (dayDiff(s.dueAt, today) <= 3) { score += 2; reasons.push(`Échéance dans ${Math.max(0, dayDiff(s.dueAt, today))} j`); }
      if (s.eta > s.dueAt) { score += 2; reasons.push('ETA postérieure à l’échéance'); }
      if (s.status === 'in_transit' && s.eta < today) { score += 1; reasons.push('ETA dépassée sans arrivée confirmée'); }
      const nDocs = docs.get(s.id)?.length ?? 0;
      if (nDocs) { score += 2; reasons.push(`${nDocs} document${nDocs > 1 ? 's' : ''} à régulariser`); }
      const inc = openInc.get(s.id) ?? 0;
      if (inc) { score += 2; reasons.push(`${inc} incident${inc > 1 ? 's' : ''} ouvert${inc > 1 ? 's' : ''}`); }
      if (pendingFiles.has(s.id)) { score += 1; reasons.push('Validation de conformité en attente'); }
      if (s.status === 'on_hold') { score += 2; reasons.push('Dossier en attente'); }
      if (s.priority === 'urgent') { score += 1; reasons.push('Priorité urgente'); }
      if (s.sensitive) { score += 1; reasons.push('Dossier sensible'); }
      if (score > 0) list.push({ shipment: s, score, reasons, docIssues: nDocs, level: score >= 9 ? 'critical' : score >= 6 ? 'high' : score >= 3 ? 'medium' : 'low' });
    }
    return list.sort((a, b) => b.score - a.score);
  });

  readonly insights = computed<Insight[]>(() => {
    const now = new Date().toISOString();
    const today = todayIso();
    const out: Insight[] = [];
    const push = (i: Omit<Insight, 'createdAt'>): void => { out.push({ ...i, createdAt: now }); };
    const clientOf = (s: Shipment): string => this.ops.clientName(s.clientId);

    /* risques de retard */
    let delays = 0;
    for (const r of this.risks()) {
      const s = r.shipment;
      const late = this.ops.daysLate(s);
      const timing = r.reasons.filter((x) => /Retard|Échéance|ETA|attente/.test(x));
      if (!timing.length || delays >= 12) continue;
      delays++;
      push({
        id: `delay-${s.id}`, type: 'delay_risk', severity: late >= 10 ? 'critical' : late > 0 ? 'high' : r.level === 'low' ? 'low' : 'medium',
        title: late > 0 ? `${s.reference} — retard de ${late} j` : `${s.reference} — risque de dépassement d’échéance`,
        detail: `${clientOf(s)} · ${timing.join(' · ')}. Statut : ${STATUS_LABEL[s.status]}.`, shipmentId: s.id, link: `/app/operations/shipments/${s.id}`,
        recommendation: this.suggestAction(s, r.docIssues), metric: late > 0 ? `+${late} j` : `Éch. ${s.dueAt}`, incidentCategory: 'retard',
      });
    }

    /* anomalies documentaires */
    for (const [shipmentId, docs] of this.problemDocs()) {
      const s = this.ops.shipmentById(shipmentId);
      if (!s || s.archived || ['closed', 'cancelled', 'draft'].includes(s.status)) continue;
      const sensitiveStage = ['arrived', 'customs', 'released'].includes(s.status);
      const worst = docs.some((d) => d.status === 'rejected' || d.status === 'expired');
      push({
        id: `doc-${s.id}`, type: 'doc_anomaly', severity: sensitiveStage ? 'high' : worst ? 'medium' : 'low',
        title: `${s.reference} — ${docs.length} document${docs.length > 1 ? 's' : ''} à régulariser`,
        detail: `${docs.map((d) => `${d.name} (${d.status === 'missing' ? 'manquant' : d.status === 'rejected' ? 'rejeté' : 'expiré'})`).slice(0, 3).join(', ')}${docs.length > 3 ? '…' : ''}`,
        shipmentId: s.id, link: `/app/operations/shipments/${s.id}`, recommendation: 'Redemander ou remplacer les pièces via Document Intelligence', metric: `${docs.length} pièce${docs.length > 1 ? 's' : ''}`,
        incidentCategory: 'document',
      });
    }
    for (const s of this.ops.liveShipments()) {
      if (!['customs', 'released'].includes(s.status)) continue;
      const hasDecl = this.ops.documentsFor(s.id).some((d) => d.kind === 'declaration' && (d.status === 'valid' || d.status === 'pending'));
      if (hasDecl) continue;
      push({
        id: `decl-${s.id}`, type: 'doc_anomaly', severity: 'high', title: `${s.reference} — déclaration en douane introuvable`,
        detail: `Le dossier est « ${STATUS_LABEL[s.status].toLowerCase()} » mais aucune déclaration valide n’est rattachée.`, shipmentId: s.id, link: `/app/operations/shipments/${s.id}`,
        recommendation: 'Déposer la déclaration et la rattacher au dossier', incidentCategory: 'douane',
      });
    }
    for (const d of this.ops.documents().filter((x) => !x.shipmentId && x.expiresAt)) {
      const left = dayDiff(d.expiresAt!, today);
      if (left > 30) continue;
      push({
        id: `docexp-${d.id}`, type: 'doc_anomaly', severity: left < 0 ? 'high' : left <= 14 ? 'medium' : 'low', title: `${d.name} — ${left < 0 ? 'expiré' : `expire dans ${left} j`}`,
        detail: 'Document de conformité de l’entreprise à renouveler.', link: '/app/compliance/documents', recommendation: 'Lancer le renouvellement', metric: left < 0 ? `${-left} j` : `J-${left}`, incidentCategory: 'document',
      });
    }

    /* dépenses inhabituelles (> 2× la médiane de la catégorie) */
    const byCat = new Map<string, number[]>();
    for (const e of this.ops.expenses()) if (e.status !== 'rejected' && e.status !== 'draft') byCat.set(e.category, [...(byCat.get(e.category) ?? []), e.amountXof]);
    const unusual: { ratio: number; insight: Omit<Insight, 'createdAt'> }[] = [];
    for (const e of this.ops.expenses()) {
      const values = byCat.get(e.category) ?? [];
      if (e.status === 'rejected' || e.status === 'draft' || values.length < 4) continue;
      const med = median(values);
      if (!med || e.amountXof < med * 2 || e.amountXof < 150_000) continue;
      const ratio = e.amountXof / med;
      const s = this.ops.shipmentById(e.shipmentId);
      unusual.push({
        ratio,
        insight: {
          id: `exp-${e.id}`, type: 'unusual_expense', severity: ratio >= 4 ? 'high' : 'medium', title: `${e.label} — ${ratio.toFixed(1).replace('.', ',')}× la médiane`,
          detail: `${formatXof(e.amountXof)} (${e.supplier}) contre ${formatXof(med)} en médiane pour « ${e.category} »${s ? ` · dossier ${s.reference}` : ''}.`, shipmentId: s?.id,
          link: s ? `/app/operations/shipments/${s.id}` : '/app/operations/expenses', recommendation: 'Vérifier le justificatif et la facture du fournisseur', metric: formatXof(e.amountXof, 'compact'),
          incidentCategory: 'litige',
        },
      });
    }
    unusual.sort((a, b) => b.ratio - a.ratio).slice(0, 8).forEach((u) => push(u.insight));

    /* opportunités d'optimisation */
    const groups = new Map<string, Shipment[]>();
    for (const s of this.ops.liveShipments()) {
      if (!['opened', 'on_hold'].includes(s.status)) continue;
      const key = `${s.origin.code}|${s.destination.code}|${s.mode}`;
      groups.set(key, [...(groups.get(key) ?? []), s]);
    }
    for (const [key, list] of groups) {
      if (list.length < 2) continue;
      const first = list[0];
      push({
        id: `group-${key}`, type: 'optimization', severity: 'low', title: `Regrouper ${list.length} expéditions ${first.origin.city} → ${first.destination.city}`,
        detail: `${list.map((s) => s.reference).join(', ')} partagent la même route : un groupage mutualiserait les frais de passage et de transport.`,
        shipmentId: first.id, link: `/app/operations/shipments/${first.id}`, recommendation: 'Proposer un groupage au transporteur', metric: `≈ ${formatXof((list.length - 1) * 180_000, 'compact')} (estimation)`, incidentCategory: 'retard',
      });
    }
    const unbilled = this.ops.liveShipments().filter((s) => ['delivered', 'closed'].includes(s.status) && !this.ops.invoicesFor(s.id).some((i) => i.status !== 'cancelled'));
    if (unbilled.length) {
      const total = unbilled.reduce((n, s) => n + this.ops.suggestedInvoiceAmount(s.id), 0);
      push({
        id: 'unbilled', type: 'optimization', severity: unbilled.length >= 4 ? 'high' : 'medium', title: `${unbilled.length} dossier${unbilled.length > 1 ? 's' : ''} livré${unbilled.length > 1 ? 's' : ''} sans facture`,
        detail: `${unbilled.slice(0, 4).map((s) => s.reference).join(', ')}${unbilled.length > 4 ? '…' : ''} — facturation suggérée d’après les dépenses engagées.`, link: '/app/operations/invoices',
        recommendation: 'Émettre les factures pour accélérer l’encaissement', metric: formatXof(total, 'compact'), incidentCategory: 'litige',
      });
    }

    /* alertes intelligentes */
    for (const r of this.ops.receivablesByClient().filter((x) => x.overdueXof > 0).slice(0, 5)) {
      push({
        id: `ar-${r.clientId}`, type: 'alert', severity: r.overdueXof > 5_000_000 ? 'high' : 'medium', title: `${r.name} — ${formatXof(r.overdueXof, 'compact')} de factures en retard`,
        detail: `${r.invoices} facture${r.invoices > 1 ? 's' : ''} ouverte${r.invoices > 1 ? 's' : ''}, ${formatXof(r.dueXof)} restant dû au total.`, link: '/app/operations/invoices', clientId: r.clientId,
        recommendation: 'Relancer le client et vérifier son plafond de crédit', metric: formatXof(r.overdueXof, 'compact'), incidentCategory: 'litige',
      });
    }
    for (const i of this.ops.incidents().filter((x) => (x.status === 'open' || x.status === 'investigating') && SEVERITY_RANK[x.severity] >= 3)) {
      push({
        id: `inc-${i.id}`, type: 'alert', severity: i.severity, title: `Incident ${i.severity === 'critical' ? 'critique' : 'majeur'} — ${i.title}`, detail: i.description,
        shipmentId: i.shipmentId, link: i.shipmentId ? `/app/operations/shipments/${i.shipmentId}` : '/app/operations/incidents', recommendation: 'Assigner un responsable et informer le client',
        incidentCategory: i.category,
      });
    }
    for (const v of this.comp.pendingValidations()) {
      const age = dayDiff(today, v.requestedAt);
      if (age < 3) continue;
      push({
        id: `val-${v.id}`, type: 'alert', severity: age >= 6 ? 'high' : 'medium', title: `Validation en attente depuis ${age} j — ${v.title}`,
        detail: `Niveau ${v.currentLevel}/${v.levels.length} : ${v.levels[v.currentLevel - 1]?.label ?? '—'}.`, link: '/app/compliance/validations', recommendation: 'Relancer le valideur du niveau courant', incidentCategory: 'document',
      });
    }
    for (const h of this.comp.habilitations().filter((x) => x.status === 'expired')) {
      push({
        id: `hab-${h.id}`, type: 'alert', severity: 'high', title: `Habilitation expirée — ${this.identity.fullName(h.userId)}`, detail: h.label, link: '/app/compliance/habilitations',
        recommendation: 'Suspendre les opérations concernées et renouveler', incidentCategory: 'sécurité',
      });
    }
    for (const n of this.comp.nonConformities().filter((x) => x.status !== 'closed' && x.dueAt < today)) {
      push({
        id: `nc-${n.id}`, type: 'alert', severity: n.severity === 'critical' ? 'critical' : 'medium', title: `Non-conformité échue — ${n.reference}`, detail: n.title, link: '/app/compliance/non-conformities',
        recommendation: 'Replanifier ou clôturer le traitement', incidentCategory: 'sécurité',
      });
    }

    return out.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || a.type.localeCompare(b.type));
  });

  readonly pending = computed(() => this.insights().filter((i) => !this.handled().has(i.id)));

  readonly counts = computed(() => {
    const byType: Record<InsightType, number> = { delay_risk: 0, doc_anomaly: 0, unusual_expense: 0, optimization: 0, alert: 0 };
    const bySeverity: Record<Severity, number> = { low: 0, medium: 0, high: 0, critical: 0 };
    for (const i of this.pending()) { byType[i.type]++; bySeverity[i.severity]++; }
    return { byType, bySeverity, total: this.pending().length, handled: this.handled().size };
  });

  /** Score de santé 0–100 : pénalités pondérées par la sévérité des insights non traités. */
  readonly health = computed(() => {
    const c = this.counts().bySeverity;
    const score = Math.max(8, Math.round(100 - c.critical * 12 - c.high * 5 - c.medium * 2 - c.low * 0.5));
    return { score, label: score >= 80 ? 'Situation saine' : score >= 55 ? 'À surveiller' : 'Attention requise', tone: (score >= 80 ? 'success' : score >= 55 ? 'warning' : 'danger') as 'success' | 'warning' | 'danger' };
  });

  suggestAction(s: Shipment, docIssues = this.problemDocs().get(s.id)?.length ?? 0): string {
    if (docIssues > 0) return 'Compléter les pièces manquantes ou rejetées';
    switch (s.status) {
      case 'on_hold': return 'Lever le blocage et relancer le client';
      case 'opened': return 'Planifier l’embarquement avec le transporteur';
      case 'in_transit': return 'Relancer le transporteur pour confirmer l’ETA';
      case 'arrived': return 'Déposer la déclaration en douane';
      case 'customs': return 'Suivre la mainlevée auprès de la douane';
      case 'released': return 'Organiser le déchargement et la livraison';
      case 'unloading': return 'Confirmer la livraison au client';
      default: return 'Faire le point avec le responsable du dossier';
    }
  }

  markHandled(insight: Insight, handled = true): void {
    this.handled.update((set) => { const next = new Set(set); if (handled) next.add(insight.id); else next.delete(insight.id); return next; });
    this.audit.log({ action: handled ? 'Insight IA marqué comme traité' : 'Insight IA rouvert', resourceType: 'insight', resourceId: insight.id, resourceLabel: insight.title, context: 'Nexus Intelligence' });
  }

  createIncident(insight: Insight): void {
    this.ops.createIncident({
      title: insight.title, description: `${insight.detail} (détecté par Nexus Intelligence)`, severity: insight.severity, category: insight.incidentCategory, shipmentId: insight.shipmentId, source: 'office',
    });
    this.handled.update((set) => new Set(set).add(insight.id));
    this.toast.success('Incident créé', 'L’insight a été converti en incident et marqué comme traité.');
  }
}
