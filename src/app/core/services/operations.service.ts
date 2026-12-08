import { Injectable, Injector, computed, inject } from '@angular/core';
import {
  Client, Comment, Expense, ExpenseCategory, ExpenseStatus, Incident, Invoice, InvoiceStatus, NexusDocument, DocumentKind, DocumentStatus, Partner,
  PROGRESS_BY_STATUS, Place, Shipment, ShipmentStatus, STATUS_LABEL, TimelineEvent, TimelineKind, TransportMode, OperationType, Priority,
} from '../models/operations.model';
import { AuditService, IdentityService, NotificationService } from './audit-notification-identity.service';
import { AuthService } from './auth.service';
import { TenantContextService } from './tenant-context.service';
import { TenantStoreFactory } from './tenant-store';
import { ComplianceService } from './compliance.service';

/** Seuil au-delà duquel une dépense doit être validée (workflow Nexus Compliance). */
export const EXPENSE_VALIDATION_THRESHOLD_XOF = 1_500_000;

export const ACTIVE_STATUSES: ShipmentStatus[] = ['opened', 'in_transit', 'arrived', 'customs', 'released', 'unloading'];
export const PENDING_STATUSES: ShipmentStatus[] = ['draft', 'opened', 'on_hold'];
const TERMINAL_STATUSES: ShipmentStatus[] = ['closed', 'delivered', 'cancelled', 'draft'];

export const todayIso = (): string => new Date().toISOString().slice(0, 10);

export interface NewShipmentInput {
  clientId: string;
  type: OperationType;
  mode: TransportMode;
  origin: Place;
  destination: Place;
  goods: string;
  hsCode?: string;
  packages: number;
  weightKg: number;
  volumeM3: number;
  containerNo?: string;
  incoterm: string;
  carrier: string;
  transportRef?: string;
  customsRegime: string;
  valueXof: number;
  managerId: string;
  agentId?: string;
  agencyId: string;
  dueAt: string;
  eta: string;
  priority: Priority;
  sensitive: boolean;
  documents: { kind: DocumentKind; name: string }[];
  notes?: string;
  asDraft?: boolean;
}

export interface NewExpenseInput {
  shipmentId: string;
  label: string;
  category: ExpenseCategory;
  amountXof: number;
  supplier: string;
  date?: string;
}

/** Statut effectif d'une facture (une facture échue non soldée est « en retard »). */
export function effectiveInvoiceStatus(i: Invoice): InvoiceStatus {
  if ((i.status === 'sent' || i.status === 'partial') && i.dueAt < todayIso()) return 'overdue';
  return i.status;
}

/**
 * Cœur métier Nexus Operations. Toutes les autres vues (portail client, performance, intelligence, mobilité)
 * lisent ces mêmes données : un changement de statut ici se reflète immédiatement partout.
 */
@Injectable({ providedIn: 'root' })
export class OperationsService {
  private readonly stores = inject(TenantStoreFactory);
  private readonly auth = inject(AuthService);
  private readonly audit = inject(AuditService);
  private readonly notifications = inject(NotificationService);
  private readonly identity = inject(IdentityService);
  private readonly tenantCtx = inject(TenantContextService);
  private readonly injector = inject(Injector);

  readonly shipmentStore = this.stores.create('shipments');
  readonly clientStore = this.stores.create('clients');
  readonly partnerStore = this.stores.create('partners');
  readonly timelineStore = this.stores.create('timeline');
  readonly commentStore = this.stores.create('comments');
  readonly documentStore = this.stores.create('documents');
  readonly expenseStore = this.stores.create('expenses');
  readonly invoiceStore = this.stores.create('invoices');
  readonly incidentStore = this.stores.create('incidents');

  readonly shipments = this.shipmentStore.items;
  readonly clients = this.clientStore.items;
  readonly partners = this.partnerStore.items;
  readonly timeline = this.timelineStore.items;
  readonly comments = this.commentStore.items;
  readonly documents = this.documentStore.items;
  readonly expenses = this.expenseStore.items;
  readonly invoices = this.invoiceStore.items;
  readonly incidents = this.incidentStore.items;

  readonly loading = computed(() => this.shipmentStore.loading() || this.clientStore.loading() || this.invoiceStore.loading());

  /** Dossiers non archivés. */
  readonly liveShipments = computed(() => this.shipments().filter((s) => !s.archived));

  readonly kpis = computed(() => {
    const live = this.liveShipments();
    const month = todayIso().slice(0, 7);
    const monthExpenses = this.expenses().filter((e) => e.date.startsWith(month) && e.status !== 'rejected' && e.status !== 'draft');
    const monthInvoices = this.invoices().filter((i) => i.issuedAt.startsWith(month) && i.status !== 'cancelled' && i.status !== 'draft');
    const last30 = this.invoices().filter((i) => i.issuedAt >= daysAgoIso(30) && i.status !== 'cancelled' && i.status !== 'draft');
    return {
      total: live.length,
      active: live.filter((s) => ACTIVE_STATUSES.includes(s.status)).length,
      pending: live.filter((s) => PENDING_STATUSES.includes(s.status)).length,
      late: live.filter((s) => this.isLate(s)).length,
      closed: this.shipments().filter((s) => s.status === 'closed').length,
      inTransit: live.filter((s) => s.status === 'in_transit').length,
      shipmentsInProgress: live.filter((s) => ['in_transit', 'arrived', 'customs', 'released', 'unloading'].includes(s.status)).length,
      expensesMonthXof: monthExpenses.reduce((n, e) => n + e.amountXof, 0),
      revenueMonthXof: monthInvoices.reduce((n, i) => n + i.amountXof, 0),
      revenue30dXof: last30.reduce((n, i) => n + i.amountXof, 0),
      receivablesXof: this.invoices().filter((i) => ['sent', 'partial', 'overdue'].includes(i.status)).reduce((n, i) => n + (i.amountXof - i.paidXof), 0),
      overdueXof: this.invoices().filter((i) => effectiveInvoiceStatus(i) === 'overdue').reduce((n, i) => n + (i.amountXof - i.paidXof), 0),
    };
  });

  /* ------------------------------------------------------------ lectures */

  shipmentById(id: string | null | undefined): Shipment | undefined { return this.shipmentStore.byId(id); }
  shipmentByRef(ref: string): Shipment | undefined { return this.shipments().find((s) => s.reference.toLowerCase() === ref.toLowerCase()); }
  clientById(id: string | null | undefined): Client | undefined { return this.clientStore.byId(id); }
  clientName(id: string | null | undefined): string { return this.clientById(id)?.name ?? '—'; }
  partnerById(id: string): Partner | undefined { return this.partnerStore.byId(id); }
  timelineFor(shipmentId: string): TimelineEvent[] { return this.timeline().filter((e) => e.shipmentId === shipmentId).sort((a, b) => b.at.localeCompare(a.at)); }
  commentsFor(shipmentId: string): Comment[] { return this.comments().filter((c) => c.shipmentId === shipmentId).sort((a, b) => b.at.localeCompare(a.at)); }
  documentsFor(shipmentId: string): NexusDocument[] { return this.documents().filter((d) => d.shipmentId === shipmentId); }
  expensesFor(shipmentId: string): Expense[] { return this.expenses().filter((e) => e.shipmentId === shipmentId); }
  invoicesFor(shipmentId: string): Invoice[] { return this.invoices().filter((i) => i.shipmentId === shipmentId); }
  incidentsFor(shipmentId: string): Incident[] { return this.incidents().filter((i) => i.shipmentId === shipmentId); }

  isLate(s: Shipment): boolean { return !TERMINAL_STATUSES.includes(s.status) && s.dueAt < todayIso(); }
  daysLate(s: Shipment): number {
    return this.isLate(s) ? Math.max(1, Math.round((Date.parse(todayIso()) - Date.parse(s.dueAt)) / 86_400_000)) : 0;
  }

  /* ------------------------------------------------------------ dossiers */

  private refPrefix(): string {
    const counts = new Map<string, number>();
    for (const s of this.shipments()) { const p = s.reference.split('-')[0]; counts.set(p, (counts.get(p) ?? 0) + 1); }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    return top ?? (this.tenantCtx.tenant()?.shortName ?? 'DS').slice(0, 2).toUpperCase();
  }

  nextReference(): string {
    const year = new Date().getFullYear();
    const prefix = this.refPrefix();
    const max = this.shipments().reduce((m, s) => {
      const p = s.reference.split('-');
      return p[0] === prefix && p[1] === String(year) ? Math.max(m, Number(p[2]) || 0) : m;
    }, 0);
    return `${prefix}-${year}-${String(max + 1).padStart(3, '0')}`;
  }

  createShipment(input: NewShipmentInput): Shipment {
    const tenantId = this.auth.tenantId()!;
    const status: ShipmentStatus = input.asDraft ? 'draft' : 'opened';
    const shipment: Shipment = {
      id: uid('sh'), tenantId, reference: this.nextReference(), clientId: input.clientId, type: input.type, mode: input.mode, origin: input.origin, destination: input.destination,
      goods: input.goods, hsCode: input.hsCode ?? '', packages: input.packages, weightKg: input.weightKg, volumeM3: input.volumeM3, containerNo: input.containerNo,
      incoterm: input.incoterm, carrier: input.carrier, transportRef: input.transportRef ?? '', customsRegime: input.customsRegime, valueXof: input.valueXof,
      managerId: input.managerId, agentId: input.agentId, agencyId: input.agencyId, openedAt: todayIso(), dueAt: input.dueAt, eta: input.eta, status,
      priority: input.priority, archived: false, sensitive: input.sensitive, tags: [input.type, input.mode], progress: PROGRESS_BY_STATUS[status],
    };
    this.shipmentStore.upsert(shipment);
    this.addEvent(shipment, 'created', 'Dossier créé', `Ouverture du dossier ${shipment.reference} pour ${this.clientName(shipment.clientId)}.`, true);
    input.documents.forEach((d) => this.addDocument({ shipmentId: shipment.id, kind: d.kind, name: d.name, status: 'pending' }, false));
    if (input.notes?.trim()) this.addComment(shipment.id, input.notes.trim(), false);
    this.audit.log({ action: 'Création de dossier', resourceType: 'dossier', resourceId: shipment.id, resourceLabel: shipment.reference, context: input.asDraft ? 'Enregistré comme brouillon' : 'Via assistant de création' });
    if (!input.asDraft) {
      this.notifications.notify({ title: `Nouveau dossier ${shipment.reference}`, body: `${this.clientName(shipment.clientId)} — ${shipment.goods}`, level: 'info', link: `/app/operations/shipments/${shipment.id}` });
      this.notifications.notify({ clientId: shipment.clientId, title: `Dossier ${shipment.reference} ouvert`, body: `Votre dossier ${shipment.goods} a été créé.`, level: 'success', link: `/portal/shipments/${shipment.id}` });
      if (shipment.sensitive) this.injector.get(ComplianceService).requestSensitiveValidation(shipment);
    }
    return shipment;
  }

  updateShipment(id: string, changes: Partial<Shipment>, context = 'Informations mises à jour'): void {
    const s = this.shipmentById(id);
    if (!s) return;
    this.shipmentStore.upsert({ ...s, ...changes });
    this.audit.log({ action: 'Modification de dossier', resourceType: 'dossier', resourceId: id, resourceLabel: s.reference, context });
  }

  /** Fait évoluer le statut : met à jour progression, timeline, client (portail) et audit. */
  changeStatus(id: string, status: ShipmentStatus, note?: string): void {
    const s = this.shipmentById(id);
    if (!s || s.status === status) return;
    const previous = s.status;
    const closedAt = status === 'closed' ? todayIso() : previous === 'closed' ? undefined : s.closedAt;
    const updated: Shipment = { ...s, status, progress: PROGRESS_BY_STATUS[status], closedAt };
    this.shipmentStore.upsert(updated);
    const map: Record<ShipmentStatus, [TimelineKind, string]> = {
      draft: ['status', 'Dossier repassé en brouillon'], opened: ['created', 'Dossier ouvert'], in_transit: ['shipped', 'Marchandise expédiée'], arrived: ['arrived', 'Arrivée à destination'],
      customs: ['customs', 'Formalités douanières en cours'], released: ['customs', 'Mainlevée accordée'], unloading: ['unloading', 'Déchargement en cours'], delivered: ['delivery', 'Marchandise livrée'],
      closed: ['status', 'Dossier clôturé'], on_hold: ['note', 'Dossier mis en attente'], cancelled: ['status', 'Dossier annulé'],
    };
    const [kind, title] = map[status];
    this.addEvent(updated, kind, title, note || `Statut : ${STATUS_LABEL[previous]} → ${STATUS_LABEL[status]}`, true);
    this.audit.log({ action: status === 'closed' ? 'Clôture de dossier' : 'Changement de statut', resourceType: 'dossier', resourceId: id, resourceLabel: s.reference, context: `${STATUS_LABEL[previous]} → ${STATUS_LABEL[status]}` });
    this.notifications.notify({ clientId: s.clientId, title: `${s.reference} — ${title}`, body: note || `Votre dossier est désormais : ${STATUS_LABEL[status].toLowerCase()}.`, level: status === 'delivered' || status === 'closed' ? 'success' : 'info', link: `/portal/shipments/${id}` });
  }

  archive(id: string, archived = true): void {
    const s = this.shipmentById(id);
    if (!s) return;
    this.shipmentStore.upsert({ ...s, archived });
    this.audit.log({ action: archived ? 'Archivage de dossier' : 'Restauration de dossier', resourceType: 'dossier', resourceId: id, resourceLabel: s.reference });
  }

  addTimelineEvent(shipmentId: string, input: { title: string; description?: string; kind?: TimelineKind; clientVisible?: boolean; location?: string }): void {
    const s = this.shipmentById(shipmentId);
    if (!s) return;
    this.addEvent(s, input.kind ?? 'note', input.title, input.description, input.clientVisible ?? false, input.location);
    this.audit.log({ action: 'Ajout à la timeline', resourceType: 'dossier', resourceId: shipmentId, resourceLabel: s.reference, context: input.title });
    if (input.clientVisible) this.notifications.notify({ clientId: s.clientId, title: `${s.reference} — ${input.title}`, body: input.description ?? '', level: 'info', link: `/portal/shipments/${shipmentId}` });
  }

  private addEvent(s: Shipment, kind: TimelineKind, title: string, description: string | undefined, clientVisible: boolean, location?: string): void {
    this.timelineStore.upsert({
      id: uid('tl'), tenantId: s.tenantId, shipmentId: s.id, at: new Date().toISOString(), kind, title, description, authorId: this.auth.user()?.id ?? '', location, clientVisible,
    });
  }

  addComment(shipmentId: string, text: string, log = true): void {
    const s = this.shipmentById(shipmentId);
    const user = this.auth.user();
    if (!s || !user) return;
    this.commentStore.upsert({ id: uid('cm'), tenantId: s.tenantId, shipmentId, authorId: user.id, at: new Date().toISOString(), text });
    if (log) this.audit.log({ action: 'Ajout de commentaire', resourceType: 'dossier', resourceId: shipmentId, resourceLabel: s.reference });
  }

  /* ----------------------------------------------------------- documents */

  addDocument(input: { shipmentId?: string; kind: DocumentKind; name: string; status?: DocumentStatus; clientVisible?: boolean; sizeKb?: number; expiresAt?: string }, log = true): NexusDocument {
    const tenantId = this.auth.tenantId()!;
    const doc: NexusDocument = {
      id: uid('doc'), tenantId, shipmentId: input.shipmentId, name: input.name, kind: input.kind, status: input.status ?? 'pending', sizeKb: input.sizeKb ?? 240,
      uploadedBy: this.auth.user()?.id ?? '', uploadedAt: new Date().toISOString(), expiresAt: input.expiresAt, clientVisible: input.clientVisible ?? input.kind !== 'insurance',
    };
    this.documentStore.upsert(doc);
    const s = this.shipmentById(input.shipmentId);
    if (log) this.audit.log({ action: 'Ajout de document', resourceType: 'document', resourceId: doc.id, resourceLabel: doc.name, context: s?.reference ?? '' });
    return doc;
  }

  setDocumentStatus(id: string, status: DocumentStatus): void {
    const d = this.documentStore.byId(id);
    if (!d) return;
    this.documentStore.upsert({ ...d, status });
    this.audit.log({ action: 'Modification de document', resourceType: 'document', resourceId: id, resourceLabel: d.name, context: `Statut : ${status}` });
  }

  /* ------------------------------------------------------------ dépenses */

  addExpense(input: NewExpenseInput): Expense {
    const tenantId = this.auth.tenantId()!;
    const needsValidation = input.amountXof >= EXPENSE_VALIDATION_THRESHOLD_XOF;
    const expense: Expense = {
      id: uid('ex'), tenantId, shipmentId: input.shipmentId, label: input.label, category: input.category, amountXof: input.amountXof, date: input.date ?? todayIso(),
      supplier: input.supplier, status: needsValidation ? 'pending_approval' : 'approved', createdBy: this.auth.user()?.id ?? '',
    };
    this.expenseStore.upsert(expense);
    const s = this.shipmentById(input.shipmentId);
    this.audit.log({ action: 'Création de dépense', resourceType: 'dépense', resourceId: expense.id, resourceLabel: expense.label, context: `${s?.reference ?? ''} — ${expense.amountXof.toLocaleString('fr-FR')} FCFA` });
    if (needsValidation) this.injector.get(ComplianceService).requestExpenseValidation(expense);
    return expense;
  }

  setExpenseStatus(id: string, status: ExpenseStatus): void {
    const e = this.expenseStore.byId(id);
    if (!e) return;
    this.expenseStore.upsert({ ...e, status });
    this.audit.log({ action: 'Mise à jour de dépense', resourceType: 'dépense', resourceId: id, resourceLabel: e.label, context: `Statut : ${status}` });
  }

  /* ------------------------------------------------------------ factures */

  nextInvoiceNumber(): string {
    const year = new Date().getFullYear();
    const max = this.invoices().reduce((m, i) => { const n = Number(i.number.split('-')[2]); return Number.isFinite(n) ? Math.max(m, n) : m; }, 0);
    return `FA-${year}-${String(max + 1).padStart(4, '0')}`;
  }

  /** Montant suggéré pour la facturation d'un dossier (dépenses engagées + marge). */
  suggestedInvoiceAmount(shipmentId: string): number {
    const spent = this.expensesFor(shipmentId).filter((e) => e.status !== 'rejected' && e.status !== 'draft').reduce((n, e) => n + e.amountXof, 0);
    const s = this.shipmentById(shipmentId);
    return Math.round((spent * 1.12 + (s ? s.valueXof * 0.03 : 0)) / 1000) * 1000;
  }

  createInvoice(input: { shipmentId: string; amountXof: number; dueAt?: string }): Invoice | undefined {
    const s = this.shipmentById(input.shipmentId);
    const client = this.clientById(s?.clientId);
    if (!s || !client) return undefined;
    const due = input.dueAt ?? new Date(Date.now() + client.paymentTermsDays * 86_400_000).toISOString().slice(0, 10);
    const inv: Invoice = {
      id: uid('inv'), tenantId: s.tenantId, number: this.nextInvoiceNumber(), shipmentId: s.id, clientId: s.clientId, issuedAt: todayIso(), dueAt: due,
      amountXof: input.amountXof, paidXof: 0, status: 'sent',
    };
    this.invoiceStore.upsert(inv);
    this.audit.log({ action: 'Émission de facture', resourceType: 'facture', resourceId: inv.id, resourceLabel: inv.number, context: `${s.reference} — ${inv.amountXof.toLocaleString('fr-FR')} FCFA` });
    this.notifications.notify({ clientId: s.clientId, title: `Nouvelle facture ${inv.number}`, body: `Montant : ${inv.amountXof.toLocaleString('fr-FR')} FCFA — échéance ${inv.dueAt}.`, level: 'info', link: '/portal/invoices' });
    return inv;
  }

  recordPayment(invoiceId: string, amountXof: number): void {
    const inv = this.invoiceStore.byId(invoiceId);
    if (!inv) return;
    const paid = Math.min(inv.amountXof, inv.paidXof + amountXof);
    const status: InvoiceStatus = paid >= inv.amountXof ? 'paid' : 'partial';
    this.invoiceStore.upsert({ ...inv, paidXof: paid, status });
    this.audit.log({ action: 'Enregistrement de paiement', resourceType: 'facture', resourceId: invoiceId, resourceLabel: inv.number, context: `${amountXof.toLocaleString('fr-FR')} FCFA` });
    this.notifications.notify({ clientId: inv.clientId, title: `Paiement reçu — ${inv.number}`, body: `Merci, ${amountXof.toLocaleString('fr-FR')} FCFA enregistrés.`, level: 'success', link: '/portal/invoices' });
  }

  /* ----------------------------------------------------------- incidents */

  createIncident(input: Pick<Incident, 'title' | 'description' | 'severity' | 'category' | 'shipmentId'> & { source?: Incident['source'] }): Incident {
    const tenantId = this.auth.tenantId()!;
    const incident: Incident = {
      id: uid('inc'), tenantId, shipmentId: input.shipmentId, title: input.title, description: input.description, severity: input.severity, category: input.category,
      status: 'open', reportedBy: this.auth.user()?.id ?? '', reportedAt: new Date().toISOString(), source: input.source ?? 'office',
    };
    this.incidentStore.upsert(incident);
    const s = this.shipmentById(input.shipmentId);
    if (s) this.addEvent(s, 'incident', `Incident : ${input.title}`, input.description, false);
    this.audit.log({ action: 'Signalement d’incident', resourceType: 'incident', resourceId: incident.id, resourceLabel: incident.title, context: s?.reference ?? '' });
    this.notifications.notify({ title: `Incident ${input.severity === 'critical' ? 'critique' : ''} — ${input.title}`.replace('  ', ' '), body: s ? `Dossier ${s.reference}` : input.description, level: input.severity === 'critical' || input.severity === 'high' ? 'danger' : 'warning', link: '/app/operations/incidents' });
    return incident;
  }

  setIncidentStatus(id: string, status: Incident['status']): void {
    const i = this.incidentStore.byId(id);
    if (!i) return;
    this.incidentStore.upsert({ ...i, status, resolvedAt: status === 'resolved' || status === 'closed' ? new Date().toISOString() : undefined });
    this.audit.log({ action: 'Mise à jour d’incident', resourceType: 'incident', resourceId: id, resourceLabel: i.title, context: `Statut : ${status}` });
  }

  /* ------------------------------------------------------ clients / partenaires */

  upsertClient(client: Client): Client {
    this.clientStore.upsert(client);
    this.audit.log({ action: 'Enregistrement client', resourceType: 'client', resourceId: client.id, resourceLabel: client.name });
    return client;
  }

  upsertPartner(partner: Partner): Partner {
    this.partnerStore.upsert(partner);
    this.audit.log({ action: 'Enregistrement partenaire', resourceType: 'partenaire', resourceId: partner.id, resourceLabel: partner.name });
    return partner;
  }

  /** Créances (montant restant dû) agrégées par client. */
  receivablesByClient(): { clientId: string; name: string; dueXof: number; overdueXof: number; invoices: number }[] {
    const map = new Map<string, { clientId: string; name: string; dueXof: number; overdueXof: number; invoices: number }>();
    for (const i of this.invoices()) {
      if (!['sent', 'partial', 'overdue'].includes(i.status)) continue;
      const rest = i.amountXof - i.paidXof;
      const row = map.get(i.clientId) ?? { clientId: i.clientId, name: this.clientName(i.clientId), dueXof: 0, overdueXof: 0, invoices: 0 };
      row.dueXof += rest; row.invoices += 1;
      if (effectiveInvoiceStatus(i) === 'overdue') row.overdueXof += rest;
      map.set(i.clientId, row);
    }
    return [...map.values()].sort((a, b) => b.dueXof - a.dueXof);
  }
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}
