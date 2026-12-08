import { Injectable, computed, inject, signal } from '@angular/core';
import { MODE_LABEL, OPERATION_TYPE_LABEL, STATUS_LABEL, Shipment, ShipmentStatus, DOCUMENT_KIND_LABEL } from '../../../core/models/operations.model';
import { AuditService, IdentityService, NotificationService } from '../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../core/services/auth.service';
import { ComplianceService } from '../../../core/services/compliance.service';
import { ACTIVE_STATUSES, OperationsService, daysAgoIso, effectiveInvoiceStatus, todayIso } from '../../../core/services/operations.service';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { ToastService } from '../../../core/services/ui.service';
import { formatXof } from '../../../shared/pipes/format.pipes';
import { Tone } from '../../../shared/ui';
import { InsightsService, SEVERITY_RANK, dayDiff } from '../insights/insights.service';
import { AiAction, AiAnswer, AiBlock, AiCard } from './assistant.types';

const norm = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ');
const fmtDate = (iso: string): string => new Date(iso.length <= 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n > 1 ? many : one}`;
const SEV_TONE: Record<string, Tone> = { low: 'neutral', medium: 'warning', high: 'danger', critical: 'danger' };
const SEV_LABEL: Record<string, string> = { low: 'Faible', medium: 'Moyenne', high: 'Élevée', critical: 'Critique' };
const PROBLEM = ['missing', 'rejected', 'expired'];
const DOC_STATE: Record<string, string> = { missing: 'manquant', rejected: 'rejeté', expired: 'expiré' };

/**
 * Moteur de questions de l'assistant — **simulation** : compréhension par règles/mots-clés (aucun modèle de langage),
 * mais les réponses sont calculées pour de vrai à partir des données du tenant actif.
 */
@Injectable({ providedIn: 'root' })
export class AssistantEngineService {
  private readonly ops = inject(OperationsService);
  private readonly comp = inject(ComplianceService);
  private readonly identity = inject(IdentityService);
  private readonly audit = inject(AuditService);
  private readonly notifications = inject(NotificationService);
  private readonly insights = inject(InsightsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly tenantCtx = inject(TenantContextService);

  /** Actions déjà exécutées dans la conversation (le bouton passe à « Fait »). */
  readonly done = signal<ReadonlySet<string>>(new Set());

  readonly suggestions = computed(() => {
    const late = this.ops.liveShipments().find((s) => this.ops.isLate(s));
    const ref = (late ?? this.ops.shipments()[0])?.reference ?? 'TR-2026-001';
    return [
      { icon: 'timer', text: 'Quels dossiers sont en retard ?' },
      { icon: 'calendar-clock', text: 'Quels dossiers nécessitent une action aujourd’hui ?' },
      { icon: 'receipt', text: 'Quel est le montant total des dépenses de ce mois ?' },
      { icon: 'file-text', text: `Résume-moi le dossier ${ref}` },
      { icon: 'banknote', text: 'Quels clients ont des factures impayées ?' },
      { icon: 'chart-column', text: 'Quelle est la marge du mois ?' },
      { icon: 'shield-alert', text: 'Quels dossiers sont à risque ?' },
      { icon: 'file-warning', text: 'Quels documents sont manquants ?' },
    ];
  });

  actionKey(a: AiAction): string {
    switch (a.kind) {
      case 'remind': return `remind:${a.clientIds.join(',')}`;
      case 'notify_managers': return `notify:${a.shipmentIds.join(',')}`;
      case 'link': return `link:${a.link}`;
      case 'ask': return `ask:${a.question}`;
    }
  }

  /** Exécute une action « réelle » (notification client, alerte aux responsables). Les liens et questions sont gérés par la vue. */
  execute(a: AiAction): void {
    if (a.kind === 'remind') {
      if (!this.auth.canAny('finance:write', 'customers:write', 'operations:write')) {
        this.audit.log({ action: 'Relance client refusée', resourceType: 'client', resourceId: a.clientIds.join(','), resourceLabel: 'Relance via assistant IA', result: 'denied', context: 'Droit finance:write / customers:write manquant' });
        this.toast.error('Action non autorisée', 'Votre rôle ne permet pas d’envoyer des relances.');
        return;
      }
      const rows = this.ops.receivablesByClient().filter((r) => a.clientIds.includes(r.clientId));
      rows.forEach((r) => {
        this.notifications.notify({ clientId: r.clientId, title: 'Rappel de paiement', body: `Nous vous rappelons que ${formatXof(r.overdueXof || r.dueXof)} restent à régler sur ${plural(r.invoices, 'facture')}.`, level: 'warning', link: '/portal/invoices' });
        this.audit.log({ action: 'Relance client (assistant IA)', resourceType: 'client', resourceId: r.clientId, resourceLabel: r.name, context: `${formatXof(r.overdueXof || r.dueXof)} — notification portail envoyée` });
      });
      this.mark(a);
      this.toast.success(`${plural(rows.length, 'relance envoyée', 'relances envoyées')}`, 'Les clients ont été notifiés dans leur portail.');
    } else if (a.kind === 'notify_managers') {
      let n = 0;
      for (const id of a.shipmentIds) {
        const s = this.ops.shipmentById(id);
        if (!s) continue;
        this.notifications.notify({ userId: s.managerId, title: `Action requise — ${s.reference}`, body: `${this.ops.clientName(s.clientId)} : ${this.insights.suggestAction(s)}.`, level: 'danger', link: `/app/operations/shipments/${s.id}` });
        this.audit.log({ action: 'Alerte au responsable (assistant IA)', resourceType: 'dossier', resourceId: s.id, resourceLabel: s.reference, context: `Notification à ${this.identity.fullName(s.managerId)}` });
        n++;
      }
      this.mark(a);
      this.toast.success(`${plural(n, 'responsable alerté', 'responsables alertés')}`, 'Une notification a été envoyée pour chaque dossier concerné.');
    }
  }

  private mark(a: AiAction): void { this.done.update((s) => new Set(s).add(this.actionKey(a))); }

  /** Interprète la question et calcule la réponse. */
  answer(raw: string): AiAnswer {
    const q = norm(raw);
    const ref = this.extractRef(raw);
    if (ref) return this.fileSummary(ref);
    const rules: [string, RegExp, () => AiAnswer][] = [
      ['file_missing_ref', /\bdossier\b.*(resum|detail|fiche|etat|point sur|statut de)|(resum|detail|fiche).*\bdossier\b/, () => this.askReference()],
      ['help', /(\baide\b|\bhelp\b|sais.?tu|peux.?tu|que sais|capacit|fonctionnalit|que fais)/, () => this.help()],
      ['greeting', /^(bonjour|salut|hello|bonsoir|coucou)\b/, () => this.greeting()],
      ['chase', /relanc/, () => this.clientsToChase()],
      ['unpaid', /(impay|creance|encaiss|facture|paiement|doit de l argent|solde)/, () => this.unpaid()],
      ['expenses', /(depens|frais|cout)/, () => this.expensesMonth()],
      ['margin', /(marge|chiffre d affaires|\bca\b|revenu|rentab|recette)/, () => this.margin()],
      ['incidents', /(incident|litige|avarie|sinistre|reclamation)/, () => this.openIncidents()],
      ['validations', /(validation|approbation|approuv|valider)/, () => this.pendingValidations()],
      ['documents', /(document|piece|justificatif)/, () => this.missingDocuments()],
      ['risk', /(risque|risk|critique|sensible|a surveiller)/, () => this.riskyFiles()],
      ['today', /(aujourd|a traiter|action|urgent|priorit|que dois)/, () => this.todayActions()],
      ['late', /(retard|souffrance|echu|depass|en avance)/, () => this.lateFiles()],
      ['week', /(semaine|hebdo|synthese|bilan|activite|point)/, () => this.weekSummary()],
      ['portfolio', /(combien|nombre|actif|portefeuille|statut|repartition|volume)/, () => this.portfolio()],
    ];
    const hit = rules.find(([, re]) => re.test(q));
    return hit ? hit[2]() : this.fallback(raw);
  }

  /* ---------------------------------------------------------------- référence */

  private extractRef(text: string): string | null {
    const full = /\b([a-z]{2,4})[-\s]?(\d{4})[-\s]?(\d{1,4})\b/i.exec(text);
    if (full) return `${full[1].toUpperCase()}-${full[2]}-${full[3].padStart(3, '0')}`;
    const short = /dossier\s*(?:n°|no|num[eé]ro|#)?\s*0*(\d{1,4})\b/i.exec(text);
    if (short) {
      const [prefix, year] = this.ops.nextReference().split('-');
      return `${prefix}-${year}-${short[1].padStart(3, '0')}`;
    }
    return null;
  }

  private findShipment(ref: string): { shipment?: Shipment; interpreted?: string } {
    const exact = this.ops.shipmentByRef(ref);
    if (exact) return { shipment: exact };
    const [, year, num] = ref.split('-');
    const prefix = this.ops.nextReference().split('-')[0];
    const alt = this.ops.shipmentByRef(`${prefix}-${year}-${num}`);
    return alt ? { shipment: alt, interpreted: alt.reference } : {};
  }

  /* ---------------------------------------------------------------- réponses */

  private fileSummary(ref: string): AiAnswer {
    const { shipment: s, interpreted } = this.findShipment(ref);
    if (!s) {
      const sample = this.ops.liveShipments().slice(0, 3).map((x) => x.reference);
      return {
        intent: 'file_not_found',
        blocks: [
          { type: 'callout', tone: 'warning', text: `Je ne trouve aucun dossier « ${ref} » dans l’espace ${this.tenantLabel()}.` },
          { type: 'text', text: `Les références de cette entreprise suivent le format **${this.ops.nextReference().split('-').slice(0, 2).join('-')}-NNN**. Vérifiez la référence ou essayez l’un de ces dossiers :` },
          { type: 'actions', items: sample.map((r) => ({ kind: 'ask', label: r, icon: 'package', question: `Résume-moi le dossier ${r}` })) },
        ],
        followUps: ['Quels dossiers sont en retard ?'],
      };
    }
    const client = this.ops.clientById(s.clientId);
    const docs = this.ops.documentsFor(s.id);
    const problems = docs.filter((d) => PROBLEM.includes(d.status));
    const expenses = this.ops.expensesFor(s.id).filter((e) => e.status !== 'rejected' && e.status !== 'draft');
    const invoices = this.ops.invoicesFor(s.id).filter((i) => i.status !== 'cancelled');
    const spent = expenses.reduce((n, e) => n + e.amountXof, 0);
    const billed = invoices.reduce((n, i) => n + i.amountXof, 0);
    const rest = invoices.reduce((n, i) => n + (i.amountXof - i.paidXof), 0);
    const late = this.ops.daysLate(s);
    const incidents = this.ops.incidentsFor(s.id).filter((i) => i.status === 'open' || i.status === 'investigating');
    const events = this.ops.timelineFor(s.id);

    const next: string[] = [];
    if (problems.length) next.push(`Régulariser ${plural(problems.length, 'document')} (${problems.map((d) => DOCUMENT_KIND_LABEL[d.kind].toLowerCase()).slice(0, 2).join(', ')}).`);
    if (late) next.push(`Traiter le retard de ${late} j : ${this.insights.suggestAction(s, 0).toLowerCase()}.`);
    else if (ACTIVE_STATUSES.includes(s.status) || s.status === 'on_hold') next.push(`${this.insights.suggestAction(s, 0)}.`);
    if (['delivered', 'closed'].includes(s.status) && !invoices.length) next.push('Émettre la facture du dossier.');
    if (s.status === 'delivered') next.push('Clôturer le dossier après facturation.');
    if (rest > 0) next.push(`Suivre l’encaissement de ${formatXof(rest)}.`);
    if (incidents.length) next.push(`Résoudre ${plural(incidents.length, 'incident ouvert', 'incidents ouverts')}.`);
    if (!next.length) next.push('Aucune action en attente : dossier à jour.');

    const blocks: AiBlock[] = [
      { type: 'heading', text: `Dossier ${s.reference}` },
      ...(interpreted ? [{ type: 'callout', tone: 'info', text: `Référence interprétée avec le préfixe de votre entreprise : ${interpreted}.` } as AiBlock] : []),
      {
        type: 'kpis', items: [
          { label: 'Statut', value: STATUS_LABEL[s.status], tone: s.status === 'closed' || s.status === 'delivered' ? 'success' : late ? 'danger' : 'info' },
          { label: 'Avancement', value: `${s.progress} %` },
          { label: 'Échéance', value: fmtDate(s.dueAt), hint: late ? `${late} j de retard` : 'Dans les délais', tone: late ? 'danger' : 'success' },
          { label: 'Valeur', value: formatXof(s.valueXof, 'compact') },
        ],
      },
      {
        type: 'list', title: 'Fiche dossier', items: [
          `**Client** : ${client?.name ?? '—'}${client ? ` (${client.contactName})` : ''}`,
          `**Itinéraire** : ${s.origin.city} (${s.origin.country}) → ${s.destination.city} (${s.destination.country}) · ${MODE_LABEL[s.mode]} · ${OPERATION_TYPE_LABEL[s.type]}`,
          `**Marchandise** : ${s.goods} — ${plural(s.packages, 'colis', 'colis')}, ${s.weightKg.toLocaleString('fr-FR')} kg${s.containerNo ? `, conteneur ${s.containerNo}` : ''}`,
          `**Responsable** : ${this.identity.fullName(s.managerId)} · ETA ${fmtDate(s.eta)}`,
          ...(events[0] ? [`**Dernier événement** : ${events[0].title} (${fmtDate(events[0].at)})`] : []),
        ],
      },
      {
        type: 'list', title: 'Documents', items: docs.length
          ? [`${plural(docs.filter((d) => d.status === 'valid').length, 'document valide')} sur ${docs.length}.`, ...problems.map((d) => `${d.name} — ${DOC_STATE[d.status]}`)]
          : ['Aucun document rattaché au dossier.'],
      },
      {
        type: 'kpis', items: [
          { label: 'Dépenses engagées', value: formatXof(spent, 'compact'), hint: plural(expenses.length, 'ligne') },
          { label: 'Facturé', value: formatXof(billed, 'compact'), hint: plural(invoices.length, 'facture') },
          { label: 'Reste à encaisser', value: formatXof(rest, 'compact'), tone: rest > 0 ? 'warning' : 'success' },
          { label: 'Marge estimée', value: billed ? formatXof(billed - spent, 'compact') : '—', hint: billed ? `${Math.round(((billed - spent) / billed) * 100)} %` : 'Non facturé' },
        ],
      },
      { type: 'list', title: 'Prochaines étapes recommandées', items: next },
      { type: 'actions', items: [{ kind: 'link', label: 'Ouvrir le dossier', icon: 'arrow-up-right', link: `/app/operations/shipments/${s.id}`, primary: true }] },
    ];
    return { intent: 'file_summary', blocks, followUps: ['Quels dossiers sont en retard ?', 'Quels documents sont manquants ?'] };
  }

  private lateFiles(): AiAnswer {
    const late = this.ops.liveShipments().filter((s) => this.ops.isLate(s)).sort((a, b) => this.ops.daysLate(b) - this.ops.daysLate(a));
    if (!late.length) return { intent: 'late', blocks: [{ type: 'callout', tone: 'success', text: 'Aucun dossier n’est en retard : toutes les échéances sont respectées.' }], followUps: ['Quels dossiers sont à risque ?'] };
    const days = late.map((s) => this.ops.daysLate(s));
    const avg = Math.round(days.reduce((n, d) => n + d, 0) / days.length);
    const active = this.ops.liveShipments().filter((s) => ACTIVE_STATUSES.includes(s.status) || s.status === 'on_hold').length || 1;
    return {
      intent: 'late',
      blocks: [
        { type: 'heading', text: `${plural(late.length, 'dossier')} en retard` },
        { type: 'text', text: `**${plural(late.length, 'dossier')}** ${late.length > 1 ? 'ont' : 'a'} dépassé l’échéance prévue, soit ${Math.round((late.length / active) * 100)} % du portefeuille actif.` },
        { type: 'kpis', items: [{ label: 'En retard', value: String(late.length), tone: 'danger' }, { label: 'Retard moyen', value: `${avg} j` }, { label: 'Retard max', value: `${Math.max(...days)} j`, tone: 'danger' }] },
        { type: 'cards', title: 'Dossiers à traiter en priorité', items: late.slice(0, 8).map((s) => this.shipmentCard(s, { text: `+${this.ops.daysLate(s)} j`, tone: 'danger' }, this.insights.suggestAction(s))) },
        ...(late.length > 8 ? [{ type: 'text', text: `… et ${late.length - 8} autres dossiers en retard.` } as AiBlock] : []),
        {
          type: 'actions', items: [
            { kind: 'link', label: 'Voir les dossiers', icon: 'package', link: '/app/operations/shipments', primary: true },
            { kind: 'notify_managers', label: 'Alerter les responsables', icon: 'bell', shipmentIds: late.slice(0, 8).map((s) => s.id) },
          ],
        },
      ],
      followUps: ['Quels dossiers nécessitent une action aujourd’hui ?', 'Quels dossiers sont à risque ?'],
    };
  }

  private todayActions(): AiAnswer {
    const today = todayIso();
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const pendingFiles = new Set(this.comp.pendingValidations().filter((v) => v.resourceType === 'shipment').map((v) => v.resourceId));
    const items: { s: Shipment; score: number; reasons: string[] }[] = [];
    for (const s of this.ops.liveShipments()) {
      if (!ACTIVE_STATUSES.includes(s.status) && s.status !== 'on_hold') continue;
      const reasons: string[] = [];
      let score = 0;
      const late = this.ops.daysLate(s);
      if (late) { reasons.push(`retard de ${late} j`); score += 3; }
      if (s.dueAt === today) { reasons.push('échéance aujourd’hui'); score += 3; }
      else if (s.dueAt === tomorrow) { reasons.push('échéance demain'); score += 1; }
      const docs = this.ops.documentsFor(s.id).filter((d) => PROBLEM.includes(d.status)).length;
      if (docs) { reasons.push(`${plural(docs, 'document')} à régulariser`); score += 2; }
      if (s.status === 'on_hold') { reasons.push('dossier en attente'); score += 2; }
      if (s.status === 'in_transit' && s.eta <= today) { reasons.push('ETA atteinte : confirmer l’arrivée'); score += 2; }
      if (pendingFiles.has(s.id)) { reasons.push('validation de conformité en attente'); score += 1; }
      if (reasons.length) items.push({ s, score, reasons });
    }
    items.sort((a, b) => b.score - a.score);
    if (!items.length) return { intent: 'today', blocks: [{ type: 'callout', tone: 'success', text: 'Aucune action urgente aujourd’hui : tous les dossiers actifs sont dans les temps.' }], followUps: ['Résume-moi la semaine'] };
    return {
      intent: 'today',
      blocks: [
        { type: 'heading', text: `${plural(items.length, 'dossier')} à traiter aujourd’hui` },
        { type: 'text', text: `Priorisés selon le retard, l’échéance, les documents et les blocages. Date du jour : **${fmtDate(today)}**.` },
        { type: 'cards', items: items.slice(0, 8).map(({ s, reasons, score }) => this.shipmentCard(s, { text: score >= 5 ? 'Urgent' : 'À traiter', tone: score >= 5 ? 'danger' : 'warning' }, reasons.join(' · '))) },
        { type: 'actions', items: [{ kind: 'link', label: 'Voir les dossiers', icon: 'package', link: '/app/operations/shipments', primary: true }, { kind: 'notify_managers', label: 'Alerter les responsables', icon: 'bell', shipmentIds: items.slice(0, 8).map((i) => i.s.id) }] },
      ],
      followUps: ['Quels dossiers sont en retard ?', 'Quels documents sont manquants ?'],
    };
  }

  private expensesMonth(): AiAnswer {
    const month = todayIso().slice(0, 7);
    const valid = this.ops.expenses().filter((e) => e.status !== 'rejected' && e.status !== 'draft');
    const prevDate = new Date(); prevDate.setDate(1); prevDate.setMonth(prevDate.getMonth() - 1);
    const prev = prevDate.toISOString().slice(0, 7);
    let list = valid.filter((e) => e.date.startsWith(month));
    let label = new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    let fallback = false;
    if (!list.length) { list = valid.filter((e) => e.date >= daysAgoIso(30)); label = 'les 30 derniers jours'; fallback = true; }
    const total = list.reduce((n, e) => n + e.amountXof, 0);
    const prevTotal = valid.filter((e) => e.date.startsWith(prev)).reduce((n, e) => n + e.amountXof, 0);
    const cats = new Map<string, number>();
    list.forEach((e) => cats.set(e.category, (cats.get(e.category) ?? 0) + e.amountXof));
    const top = [...list].sort((a, b) => b.amountXof - a.amountXof).slice(0, 4);
    const pending = list.filter((e) => e.status === 'pending_approval').length;
    return {
      intent: 'expenses',
      blocks: [
        { type: 'heading', text: `Dépenses — ${label}` },
        {
          type: 'kpis', items: [
            { label: 'Total des dépenses', value: formatXof(total), tone: 'info' },
            { label: 'Nombre de lignes', value: String(list.length), hint: pending ? `${pending} à valider` : undefined },
            ...(prevTotal ? [{ label: 'Vs mois précédent', value: `${total >= prevTotal ? '+' : ''}${Math.round(((total - prevTotal) / prevTotal) * 100)} %`, hint: formatXof(prevTotal, 'compact'), tone: (total > prevTotal ? 'warning' : 'success') as Tone }] : []),
          ],
        },
        ...(fallback ? [{ type: 'callout', tone: 'info', text: 'Aucune dépense saisie ce mois-ci : la période affichée est celle des 30 derniers jours.' } as AiBlock] : []),
        { type: 'bars', title: 'Répartition par catégorie', items: [...cats.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v, display: `${formatXof(v, 'compact')} · ${Math.round((v / (total || 1)) * 100)} %` })) },
        {
          type: 'table', title: 'Plus grosses dépenses', columns: [{ label: 'Dépense' }, { label: 'Dossier' }, { label: 'Montant', align: 'right' }],
          rows: top.map((e) => {
            const s = this.ops.shipmentById(e.shipmentId);
            return [{ text: e.label, sub: e.supplier }, { text: s?.reference ?? '—', link: s ? `/app/operations/shipments/${s.id}` : undefined, mono: true }, { text: formatXof(e.amountXof), mono: true, strong: true }];
          }),
        },
        { type: 'actions', items: [{ kind: 'link', label: 'Voir les dépenses', icon: 'receipt', link: '/app/operations/expenses', primary: true }] },
      ],
      followUps: ['Quelle est la marge du mois ?', 'Y a-t-il des dépenses inhabituelles ?'],
    };
  }

  private margin(): AiAnswer {
    const month = todayIso().slice(0, 7);
    const inPeriod = (d: string, fb: boolean): boolean => (fb ? d >= daysAgoIso(30) : d.startsWith(month));
    const revenueOf = (fb: boolean): number => this.ops.invoices().filter((i) => inPeriod(i.issuedAt, fb) && !['cancelled', 'draft'].includes(i.status)).reduce((n, i) => n + i.amountXof, 0);
    const fb = revenueOf(false) === 0;
    const revenue = revenueOf(fb);
    const expenses = this.ops.expenses().filter((e) => inPeriod(e.date, fb) && !['rejected', 'draft'].includes(e.status)).reduce((n, e) => n + e.amountXof, 0);
    const margin = revenue - expenses;
    const rate = revenue ? Math.round((margin / revenue) * 100) : 0;
    const k = this.ops.kpis();
    return {
      intent: 'margin',
      blocks: [
        { type: 'heading', text: `Chiffre d’affaires et marge — ${fb ? 'les 30 derniers jours' : 'ce mois'}` },
        {
          type: 'kpis', items: [
            { label: 'Chiffre d’affaires', value: formatXof(revenue, 'compact'), tone: 'info' }, { label: 'Dépenses', value: formatXof(expenses, 'compact') },
            { label: 'Marge brute', value: formatXof(margin, 'compact'), tone: margin >= 0 ? 'success' : 'danger' }, { label: 'Taux de marge', value: `${rate} %`, tone: rate >= 20 ? 'success' : 'warning' },
          ],
        },
        { type: 'bars', title: 'Comparatif', items: [{ label: 'Chiffre d’affaires', value: revenue, display: formatXof(revenue, 'compact') }, { label: 'Dépenses', value: expenses, display: formatXof(expenses, 'compact') }, { label: 'Marge brute', value: Math.max(0, margin), display: formatXof(margin, 'compact') }] },
        { type: 'text', text: `Créances ouvertes : **${formatXof(k.receivablesXof, 'compact')}**, dont **${formatXof(k.overdueXof, 'compact')}** en retard de paiement. La marge est calculée sur les factures émises et les dépenses non rejetées de la période.` },
        { type: 'actions', items: [{ kind: 'link', label: 'Voir la performance', icon: 'chart-column', link: '/app/performance', primary: true }] },
      ],
      followUps: ['Quels clients ont des factures impayées ?', 'Quel est le montant total des dépenses de ce mois ?'],
    };
  }

  private unpaidRows() {
    const today = todayIso();
    return this.ops.receivablesByClient().map((r) => {
      const oldest = this.ops.invoices().filter((i) => i.clientId === r.clientId && effectiveInvoiceStatus(i) === 'overdue').reduce((m, i) => Math.max(m, dayDiff(today, i.dueAt)), 0);
      return { ...r, oldest };
    });
  }

  private unpaid(): AiAnswer {
    const rows = this.unpaidRows();
    if (!rows.length) return { intent: 'unpaid', blocks: [{ type: 'callout', tone: 'success', text: 'Aucune facture impayée : toutes les factures émises sont soldées.' }], followUps: ['Quelle est la marge du mois ?'] };
    const total = rows.reduce((n, r) => n + r.dueXof, 0);
    const overdue = rows.reduce((n, r) => n + r.overdueXof, 0);
    const late = rows.filter((r) => r.overdueXof > 0);
    return {
      intent: 'unpaid',
      blocks: [
        { type: 'heading', text: `${plural(rows.length, 'client')} avec des factures impayées` },
        { type: 'kpis', items: [{ label: 'Total à encaisser', value: formatXof(total, 'compact'), tone: 'info' }, { label: 'Dont en retard', value: formatXof(overdue, 'compact'), tone: 'danger' }, { label: 'Clients en retard', value: String(late.length), tone: late.length ? 'warning' : 'success' }] },
        {
          type: 'table', columns: [{ label: 'Client' }, { label: 'Factures', align: 'right' }, { label: 'Montant dû', align: 'right' }, { label: 'Dont en retard', align: 'right' }, { label: 'Retard max', align: 'right' }],
          rows: rows.slice(0, 10).map((r) => [
            { text: r.name, strong: true, link: '/app/operations/invoices' }, { text: String(r.invoices), mono: true }, { text: formatXof(r.dueXof), mono: true },
            { text: r.overdueXof ? formatXof(r.overdueXof) : '—', mono: true, tone: r.overdueXof ? 'danger' : undefined }, { text: r.oldest ? `${r.oldest} j` : '—', mono: true, tone: r.oldest > 30 ? 'danger' : undefined },
          ]),
        },
        {
          type: 'actions', items: [
            { kind: 'link', label: 'Voir les factures', icon: 'banknote', link: '/app/operations/invoices', primary: true },
            ...(late.length ? [{ kind: 'remind', label: `Relancer ${plural(late.length, 'client')}`, icon: 'send', clientIds: late.map((r) => r.clientId) } as AiAction] : []),
          ],
        },
      ],
      followUps: ['Quels clients dois-je relancer ?', 'Quelle est la marge du mois ?'],
    };
  }

  private clientsToChase(): AiAnswer {
    const late = this.unpaidRows().filter((r) => r.overdueXof > 0).sort((a, b) => b.oldest - a.oldest || b.overdueXof - a.overdueXof);
    if (!late.length) return { intent: 'chase', blocks: [{ type: 'callout', tone: 'success', text: 'Aucun client n’est en retard de paiement : pas de relance nécessaire.' }], followUps: ['Quels clients ont des factures impayées ?'] };
    return {
      intent: 'chase',
      blocks: [
        { type: 'heading', text: `${plural(late.length, 'client')} à relancer` },
        { type: 'text', text: 'Classés par ancienneté du retard. Une relance envoie une notification dans le portail du client.' },
        {
          type: 'cards', items: late.slice(0, 8).map((r): AiCard => ({
            id: r.clientId, title: r.name, subtitle: `${plural(r.invoices, 'facture')} ouverte${r.invoices > 1 ? 's' : ''}`, meta: `Retard max : ${r.oldest} j`, icon: 'building2',
            badge: { text: formatXof(r.overdueXof, 'compact'), tone: r.oldest > 30 ? 'danger' : 'warning' }, action: { kind: 'remind', label: 'Relancer', icon: 'send', clientIds: [r.clientId] },
          })),
        },
        { type: 'actions', items: [{ kind: 'remind', label: 'Relancer tous les clients', icon: 'send', clientIds: late.map((r) => r.clientId), primary: true }, { kind: 'link', label: 'Voir les factures', icon: 'banknote', link: '/app/operations/invoices' }] },
      ],
      followUps: ['Quels clients ont des factures impayées ?'],
    };
  }

  private openIncidents(): AiAnswer {
    const open = this.ops.incidents().filter((i) => i.status === 'open' || i.status === 'investigating').sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
    if (!open.length) return { intent: 'incidents', blocks: [{ type: 'callout', tone: 'success', text: 'Aucun incident ouvert actuellement.' }], followUps: ['Quels dossiers sont à risque ?'] };
    const critical = open.filter((i) => SEVERITY_RANK[i.severity] >= 3).length;
    return {
      intent: 'incidents',
      blocks: [
        { type: 'heading', text: `${plural(open.length, 'incident ouvert', 'incidents ouverts')}` },
        { type: 'kpis', items: [{ label: 'Ouverts', value: String(open.length), tone: 'warning' }, { label: 'Majeurs / critiques', value: String(critical), tone: critical ? 'danger' : 'success' }, { label: 'En analyse', value: String(open.filter((i) => i.status === 'investigating').length) }] },
        {
          type: 'cards', items: open.slice(0, 8).map((i): AiCard => {
            const s = this.ops.shipmentById(i.shipmentId);
            return {
              id: i.id, title: i.title, subtitle: s ? `${s.reference} · ${this.ops.clientName(s.clientId)}` : 'Hors dossier', meta: `${i.category} · signalé le ${fmtDate(i.reportedAt)}`, icon: 'triangle-alert',
              badge: { text: SEV_LABEL[i.severity], tone: SEV_TONE[i.severity] }, link: s ? `/app/operations/shipments/${s.id}` : '/app/operations/incidents',
            };
          }),
        },
        { type: 'actions', items: [{ kind: 'link', label: 'Voir les incidents', icon: 'triangle-alert', link: '/app/operations/incidents', primary: true }, { kind: 'link', label: 'Incidents & conformité', icon: 'shield-check', link: '/app/compliance/incidents' }] },
      ],
      followUps: ['Quels dossiers sont à risque ?'],
    };
  }

  private missingDocuments(): AiAnswer {
    const rows = this.ops.documents().filter((d) => d.shipmentId && PROBLEM.includes(d.status)).map((d) => ({ d, s: this.ops.shipmentById(d.shipmentId) })).filter((x) => x.s && !x.s.archived && !['closed', 'cancelled'].includes(x.s.status));
    if (!rows.length) return { intent: 'documents', blocks: [{ type: 'callout', tone: 'success', text: 'Tous les documents requis sont présents et valides.' }], followUps: ['Quels dossiers sont à risque ?'] };
    return {
      intent: 'documents',
      blocks: [
        { type: 'heading', text: `${plural(rows.length, 'document')} à régulariser` },
        { type: 'text', text: `Répartis sur **${plural(new Set(rows.map((r) => r.s!.id)).size, 'dossier')}**. Les pièces manquantes ralentissent les formalités douanières.` },
        {
          type: 'table', columns: [{ label: 'Dossier' }, { label: 'Client' }, { label: 'Document' }, { label: 'État' }],
          rows: rows.slice(0, 12).map(({ d, s }) => [
            { text: s!.reference, link: `/app/operations/shipments/${s!.id}`, mono: true, strong: true }, { text: this.ops.clientName(s!.clientId) }, { text: DOCUMENT_KIND_LABEL[d.kind], sub: d.name },
            { text: DOC_STATE[d.status], tone: d.status === 'missing' ? 'danger' : d.status === 'expired' ? 'warning' : 'danger' },
          ]),
        },
        { type: 'actions', items: [{ kind: 'link', label: 'Analyser un document', icon: 'scan-text', link: '/app/intelligence/documents', primary: true }, { kind: 'link', label: 'Voir les documents', icon: 'file-text', link: '/app/operations/documents' }] },
      ],
      followUps: ['Quels dossiers nécessitent une action aujourd’hui ?'],
    };
  }

  private pendingValidations(): AiAnswer {
    const list = this.comp.pendingValidations();
    if (!list.length) return { intent: 'validations', blocks: [{ type: 'callout', tone: 'success', text: 'Aucune validation en attente.' }], followUps: ['Quels incidents sont ouverts ?'] };
    const mine = this.comp.myPendingValidations().length;
    return {
      intent: 'validations',
      blocks: [
        { type: 'heading', text: `${plural(list.length, 'validation')} en attente` },
        { type: 'kpis', items: [{ label: 'En attente', value: String(list.length), tone: 'warning' }, { label: 'À traiter par moi', value: String(mine), tone: mine ? 'info' : 'neutral' }, { label: 'Montant concerné', value: formatXof(list.reduce((n, v) => n + (v.amountXof ?? 0), 0), 'compact') }] },
        {
          type: 'table', columns: [{ label: 'Demande' }, { label: 'Niveau en cours' }, { label: 'Demandeur' }, { label: 'Ancienneté', align: 'right' }],
          rows: list.slice(0, 8).map((v) => [
            { text: v.title, strong: true, link: '/app/compliance/validations', sub: v.amountXof ? formatXof(v.amountXof, 'compact') : undefined }, { text: `${v.currentLevel}/${v.levels.length} — ${v.levels[v.currentLevel - 1]?.label ?? ''}` },
            { text: this.identity.fullName(v.requestedBy) }, { text: `${dayDiff(todayIso(), v.requestedAt)} j`, mono: true },
          ]),
        },
        { type: 'actions', items: [{ kind: 'link', label: 'Ouvrir les validations', icon: 'check-check', link: '/app/compliance/validations', primary: true }] },
      ],
      followUps: ['Quels incidents sont ouverts ?'],
    };
  }

  private riskyFiles(): AiAnswer {
    const risks = this.insights.risks().filter((r) => r.score >= 4);
    if (!risks.length) return { intent: 'risk', blocks: [{ type: 'callout', tone: 'success', text: 'Aucun dossier ne présente de risque significatif pour le moment.' }], followUps: ['Résume-moi la semaine'] };
    return {
      intent: 'risk',
      blocks: [
        { type: 'heading', text: `${plural(risks.length, 'dossier')} à risque` },
        { type: 'text', text: 'Score calculé à partir du retard, des documents, des incidents ouverts, des validations en attente et de la priorité du dossier.' },
        {
          type: 'cards', items: risks.slice(0, 8).map((r) => this.shipmentCard(r.shipment, { text: `Risque ${SEV_LABEL[r.level].toLowerCase()}`, tone: SEV_TONE[r.level] }, r.reasons.join(' · '))),
        },
        { type: 'actions', items: [{ kind: 'link', label: 'Voir les insights', icon: 'lightbulb', link: '/app/intelligence/insights', primary: true }, { kind: 'notify_managers', label: 'Alerter les responsables', icon: 'bell', shipmentIds: risks.slice(0, 8).map((r) => r.shipment.id) }] },
      ],
      followUps: ['Quels dossiers sont en retard ?', 'Quels documents sont manquants ?'],
    };
  }

  private weekSummary(): AiAnswer {
    const since = daysAgoIso(7);
    const opened = this.ops.shipments().filter((s) => s.openedAt >= since && s.status !== 'draft').length;
    const closed = this.ops.shipments().filter((s) => s.closedAt && s.closedAt >= since).length;
    const invoices = this.ops.invoices().filter((i) => i.issuedAt >= since && !['cancelled', 'draft'].includes(i.status));
    const spent = this.ops.expenses().filter((e) => e.date >= since && !['rejected', 'draft'].includes(e.status)).reduce((n, e) => n + e.amountXof, 0);
    const incidents = this.ops.incidents().filter((i) => i.reportedAt.slice(0, 10) >= since).length;
    const k = this.ops.kpis();
    const status = new Map<ShipmentStatus, number>();
    this.ops.liveShipments().forEach((s) => status.set(s.status, (status.get(s.status) ?? 0) + 1));
    const points: string[] = [];
    if (k.late) points.push(`${plural(k.late, 'dossier')} en retard à traiter.`);
    if (k.overdueXof) points.push(`${formatXof(k.overdueXof, 'compact')} de factures en retard de paiement.`);
    const pv = this.comp.pendingValidations().length;
    if (pv) points.push(`${plural(pv, 'validation')} en attente de décision.`);
    if (!points.length) points.push('Aucun point bloquant identifié.');
    return {
      intent: 'week',
      blocks: [
        { type: 'heading', text: 'Synthèse des 7 derniers jours' },
        {
          type: 'kpis', items: [
            { label: 'Dossiers ouverts', value: String(opened), tone: 'info' }, { label: 'Dossiers clôturés', value: String(closed), tone: 'success' },
            { label: 'Facturé', value: formatXof(invoices.reduce((n, i) => n + i.amountXof, 0), 'compact'), hint: plural(invoices.length, 'facture') }, { label: 'Dépenses', value: formatXof(spent, 'compact') },
            { label: 'Nouveaux incidents', value: String(incidents), tone: incidents ? 'warning' : 'success' },
          ],
        },
        { type: 'bars', title: 'Portefeuille actif par statut', items: [...status.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => ({ label: STATUS_LABEL[s], value: n, display: String(n) })) },
        { type: 'list', title: 'Points d’attention', items: points },
        { type: 'actions', items: [{ kind: 'link', label: 'Tableau de bord', icon: 'layout-dashboard', link: '/app/dashboard', primary: true }, { kind: 'ask', label: 'Dossiers du jour', icon: 'calendar-clock', question: 'Quels dossiers nécessitent une action aujourd’hui ?' }] },
      ],
      followUps: ['Quels dossiers nécessitent une action aujourd’hui ?', 'Quelle est la marge du mois ?'],
    };
  }

  private portfolio(): AiAnswer {
    const k = this.ops.kpis();
    const status = new Map<ShipmentStatus, number>();
    this.ops.liveShipments().forEach((s) => status.set(s.status, (status.get(s.status) ?? 0) + 1));
    return {
      intent: 'portfolio',
      blocks: [
        { type: 'heading', text: 'Portefeuille de dossiers' },
        { type: 'kpis', items: [{ label: 'Dossiers actifs', value: String(k.active), tone: 'info' }, { label: 'En attente', value: String(k.pending), tone: 'warning' }, { label: 'En retard', value: String(k.late), tone: k.late ? 'danger' : 'success' }, { label: 'Clôturés', value: String(k.closed), tone: 'success' }] },
        { type: 'bars', title: 'Répartition par statut', items: [...status.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => ({ label: STATUS_LABEL[s], value: n, display: String(n) })) },
        { type: 'actions', items: [{ kind: 'link', label: 'Voir les dossiers', icon: 'package', link: '/app/operations/shipments', primary: true }] },
      ],
      followUps: ['Quels dossiers sont en retard ?'],
    };
  }

  private askReference(): AiAnswer {
    const refs = this.ops.liveShipments().slice(0, 3).map((s) => s.reference);
    return {
      intent: 'ask_reference',
      blocks: [
        { type: 'text', text: 'Pour résumer un dossier, indiquez sa **référence** (par exemple ' + (refs[0] ?? 'TR-2026-001') + ').' },
        { type: 'actions', items: refs.map((r) => ({ kind: 'ask', label: r, icon: 'package', question: `Résume-moi le dossier ${r}` })) },
      ],
      followUps: [],
    };
  }

  private greeting(): AiAnswer {
    return {
      intent: 'greeting',
      blocks: [
        { type: 'text', text: `Bonjour ${this.auth.user()?.firstName ?? ''} ! Je suis l’assistant Nexus pour **${this.tenantLabel()}**. Je peux analyser vos dossiers, dépenses, factures, incidents et validations.` },
        { type: 'text', text: 'Choisissez une question ci-dessous ou posez la vôtre.' },
      ],
      followUps: ['Quels dossiers nécessitent une action aujourd’hui ?', 'Que sais-tu faire ?'],
    };
  }

  private help(): AiAnswer {
    return {
      intent: 'help',
      blocks: [
        { type: 'heading', text: 'Ce que je sais faire' },
        { type: 'text', text: 'Je réponds aux questions sur les données de votre entreprise. Mes réponses sont **simulées** : la compréhension se base sur des mots-clés et les calculs sont réalisés sur vos données de démonstration.' },
        {
          type: 'list', items: [
            '**Dossiers** : retards, actions du jour, dossiers à risque, résumé d’un dossier par sa référence.',
            '**Finance** : dépenses du mois, chiffre d’affaires et marge, factures impayées, clients à relancer.',
            '**Documents** : pièces manquantes, rejetées ou expirées.',
            '**Conformité** : validations en attente, incidents ouverts.',
            '**Synthèses** : résumé de la semaine, portefeuille par statut.',
          ],
        },
        { type: 'text', text: 'Je peux aussi déclencher des actions : relancer des clients, alerter des responsables, ouvrir un dossier.' },
      ],
      followUps: this.suggestions().slice(0, 4).map((s) => s.text),
    };
  }

  private fallback(raw: string): AiAnswer {
    const q = norm(raw);
    const hints = /dossier|expedition|operation/.test(q)
      ? ['Quels dossiers sont en retard ?', 'Quels dossiers nécessitent une action aujourd’hui ?', 'Quels dossiers sont à risque ?']
      : /client|facture|argent/.test(q) ? ['Quels clients ont des factures impayées ?', 'Quels clients dois-je relancer ?']
        : ['Quels dossiers sont en retard ?', 'Quel est le montant total des dépenses de ce mois ?', 'Quels clients ont des factures impayées ?'];
    return {
      intent: 'unknown',
      blocks: [
        { type: 'callout', tone: 'warning', text: 'Je n’ai pas bien compris votre demande. Mon moteur de démonstration reconnaît un ensemble limité de questions métier.' },
        { type: 'text', text: 'Voulez-vous plutôt demander :' },
        { type: 'actions', items: hints.map((h) => ({ kind: 'ask', label: h, icon: 'message-circle', question: h })) },
        { type: 'text', text: 'Astuce : demandez « Que sais-tu faire ? » pour voir toutes mes compétences.' },
      ],
      followUps: [],
    };
  }

  /* ---------------------------------------------------------------- utilitaires */

  private shipmentCard(s: Shipment, badge: { text: string; tone: Tone }, hint: string): AiCard {
    return {
      id: s.id, title: s.reference, subtitle: this.ops.clientName(s.clientId), meta: `${s.origin.city} → ${s.destination.city} · ${STATUS_LABEL[s.status]}`, hint, icon: 'package', badge, link: `/app/operations/shipments/${s.id}`,
    };
  }

  private tenantLabel(): string { return this.tenantCtx.tenant()?.name ?? 'votre entreprise'; }
}
