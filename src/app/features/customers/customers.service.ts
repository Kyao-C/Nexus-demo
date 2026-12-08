import { Injectable, computed, inject } from '@angular/core';
import { AuditService, IdentityService, NotificationService } from '../../core/services/audit-notification-identity.service';
import { AuthService } from '../../core/services/auth.service';
import { OperationsService, todayIso, uid } from '../../core/services/operations.service';
import { TenantStoreFactory } from '../../core/services/tenant-store';
import { User } from '../../core/models/auth.model';
import { Claim, Priority, Quote, QuoteStatus, TransportMode } from '../../core/models/operations.model';

/** Colonnes du pipeline commercial, dans l'ordre. */
export const QUOTE_COLUMNS: { status: QuoteStatus; label: string; icon: string; weight: number }[] = [
  { status: 'new', label: 'Nouveau', icon: 'inbox', weight: 0.1 },
  { status: 'in_progress', label: 'En cours', icon: 'pen-line', weight: 0.35 },
  { status: 'sent', label: 'Envoyé', icon: 'send', weight: 0.6 },
  { status: 'accepted', label: 'Accepté', icon: 'circle-check', weight: 1 },
  { status: 'rejected', label: 'Refusé', icon: 'circle-x', weight: 0 },
];

export const QUOTE_WEIGHT: Record<QuoteStatus, number> = Object.fromEntries(QUOTE_COLUMNS.map((c) => [c.status, c.weight])) as Record<QuoteStatus, number>;

export interface QuoteRequestInput {
  clientId: string;
  originLabel: string;
  destinationLabel: string;
  mode: TransportMode;
  goods: string;
  weightKg: number;
  volumeM3: number;
  desiredDate: string;
  notes?: string;
  source: 'portal' | 'internal';
  amountXof?: number;
  validUntil?: string;
}

export interface ClaimInput {
  clientId: string;
  shipmentId?: string;
  subject: string;
  description: string;
  priority: Priority;
}

/**
 * Devis et réclamations : service partagé entre le portail client (demandes) et le hub clients interne (traitement).
 * Les deux espaces lisent exactement les mêmes collections, ce qui garantit la cohérence des statuts.
 */
@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly stores = inject(TenantStoreFactory);
  private readonly auth = inject(AuthService);
  private readonly audit = inject(AuditService);
  private readonly notifications = inject(NotificationService);
  private readonly identity = inject(IdentityService);
  private readonly ops = inject(OperationsService);

  readonly quoteStore = this.stores.create('quotes');
  readonly claimStore = this.stores.create('claims');

  readonly quotes = computed(() => [...this.quoteStore.items()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  readonly claims = computed(() => [...this.claimStore.items()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  readonly loading = computed(() => this.quoteStore.loading() || this.claimStore.loading());

  readonly pipeline = computed(() => {
    const quotes = this.quotes();
    const weighted = quotes.reduce((n, q) => n + q.amountXof * QUOTE_WEIGHT[q.status], 0);
    const open = quotes.filter((q) => q.status === 'new' || q.status === 'in_progress' || q.status === 'sent');
    const accepted = quotes.filter((q) => q.status === 'accepted');
    const decided = accepted.length + quotes.filter((q) => q.status === 'rejected').length;
    return {
      weightedXof: Math.round(weighted),
      openXof: open.reduce((n, q) => n + q.amountXof, 0),
      acceptedXof: accepted.reduce((n, q) => n + q.amountXof, 0),
      openCount: open.length,
      conversion: decided ? Math.round((accepted.length / decided) * 100) : 0,
    };
  });

  /* -------------------------------------------------------------- devis */

  nextQuoteReference(): string {
    const year = new Date().getFullYear();
    const max = this.quoteStore.items().reduce((m, q) => { const p = q.reference.split('-'); return p[1] === String(year) ? Math.max(m, Number(p[2]) || 0) : m; }, 0);
    return `DV-${year}-${String(max + 1).padStart(3, '0')}`;
  }

  /** Commercial responsable du client : un responsable commercial du tenant, à défaut le gestionnaire de compte. */
  salesOwnerFor(clientId: string): string {
    return this.identity.staff().find((u) => u.roleKey === 'sales_manager')?.id ?? this.ops.clientById(clientId)?.accountManagerId ?? '';
  }

  createQuote(input: QuoteRequestInput): Quote {
    const tenantId = this.auth.tenantId()!;
    const quote: Quote = {
      id: uid('qt'), tenantId, reference: this.nextQuoteReference(), clientId: input.clientId, subject: input.goods, originLabel: input.originLabel,
      destinationLabel: input.destinationLabel, mode: input.mode, status: input.amountXof ? 'in_progress' : 'new', amountXof: input.amountXof ?? 0, createdAt: new Date().toISOString(),
      validUntil: input.validUntil ?? new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10), assignedTo: this.salesOwnerFor(input.clientId),
      goods: input.goods, weightKg: input.weightKg, volumeM3: input.volumeM3, desiredDate: input.desiredDate, notes: input.notes, source: input.source,
    };
    this.quoteStore.upsert(quote);
    const clientName = this.ops.clientName(input.clientId);
    this.audit.log({ action: input.source === 'portal' ? 'Demande de devis (portail)' : 'Création de devis', resourceType: 'devis', resourceId: quote.id, resourceLabel: quote.reference, context: `${clientName} — ${quote.originLabel} → ${quote.destinationLabel}` });
    this.notifications.notify({ title: `Nouvelle demande de devis ${quote.reference}`, body: `${clientName} — ${quote.originLabel} → ${quote.destinationLabel}`, level: 'info', link: '/app/customers?tab=quotes' });
    if (input.source === 'internal') this.notifyClient(quote, 'Un devis a été préparé pour vous', 'info');
    return quote;
  }

  /** Chiffre un devis ; `send` le transmet au client (statut « Envoyé »). */
  priceQuote(id: string, amountXof: number, validUntil: string, send: boolean): void {
    const q = this.quoteStore.byId(id);
    if (!q) return;
    const status: QuoteStatus = send ? 'sent' : q.status === 'new' ? 'in_progress' : q.status;
    const updated = { ...q, amountXof, validUntil, status };
    this.quoteStore.upsert(updated);
    this.audit.log({ action: send ? 'Envoi de devis' : 'Chiffrage de devis', resourceType: 'devis', resourceId: id, resourceLabel: q.reference, context: `${amountXof.toLocaleString('fr-FR')} FCFA` });
    if (send) this.notifyClient(updated, `Votre devis ${q.reference} est disponible`, 'success');
  }

  setQuoteStatus(id: string, status: QuoteStatus): void {
    const q = this.quoteStore.byId(id);
    if (!q || q.status === status) return;
    const updated = { ...q, status };
    this.quoteStore.upsert(updated);
    this.audit.log({ action: 'Changement de statut de devis', resourceType: 'devis', resourceId: id, resourceLabel: q.reference, context: `${q.status} → ${status}` });
    if (this.auth.isClient()) {
      this.notifications.notify({ title: `Devis ${q.reference} ${status === 'accepted' ? 'accepté' : 'refusé'} par le client`, body: this.ops.clientName(q.clientId), level: status === 'accepted' ? 'success' : 'warning', link: '/app/customers?tab=quotes' });
    } else if (status === 'sent') this.notifyClient(updated, `Votre devis ${q.reference} est disponible`, 'success');
  }

  private notifyClient(q: Quote, title: string, level: 'info' | 'success'): void {
    this.notifications.notify({ clientId: q.clientId, title, body: `${q.originLabel} → ${q.destinationLabel}${q.amountXof ? ` — ${q.amountXof.toLocaleString('fr-FR')} FCFA` : ''}`, level, link: '/portal/quotes' });
  }

  /* ------------------------------------------------------- réclamations */

  nextClaimReference(): string {
    const year = new Date().getFullYear();
    const max = this.claimStore.items().reduce((m, c) => { const p = c.reference.split('-'); return p[1] === String(year) ? Math.max(m, Number(p[2]) || 0) : m; }, 0);
    return `RC-${year}-${String(max + 1).padStart(3, '0')}`;
  }

  createClaim(input: ClaimInput): Claim {
    const tenantId = this.auth.tenantId()!;
    const claim: Claim = {
      id: uid('cla'), tenantId, reference: this.nextClaimReference(), clientId: input.clientId, shipmentId: input.shipmentId, subject: input.subject, description: input.description,
      status: 'open', priority: input.priority, createdAt: new Date().toISOString(),
    };
    this.claimStore.upsert(claim);
    const s = this.ops.shipmentById(input.shipmentId);
    this.audit.log({ action: 'Création de réclamation', resourceType: 'réclamation', resourceId: claim.id, resourceLabel: claim.reference, context: `${this.ops.clientName(input.clientId)}${s ? ` — ${s.reference}` : ''}` });
    this.notifications.notify({ title: `Nouvelle réclamation ${claim.reference}`, body: `${this.ops.clientName(input.clientId)} — ${input.subject}`, level: input.priority === 'urgent' || input.priority === 'high' ? 'danger' : 'warning', link: '/app/customers?tab=claims' });
    return claim;
  }

  /** Répond au client et fait évoluer le statut (analyse, résolution ou rejet). */
  respondClaim(id: string, status: Claim['status'], response: string): void {
    const c = this.claimStore.byId(id);
    if (!c) return;
    const resolved = status === 'resolved' || status === 'rejected';
    this.claimStore.upsert({ ...c, status, response: response.trim() || c.response, resolvedAt: resolved ? todayIso() : undefined });
    this.audit.log({ action: resolved ? 'Clôture de réclamation' : 'Traitement de réclamation', resourceType: 'réclamation', resourceId: id, resourceLabel: c.reference, context: status });
    const title = status === 'resolved' ? `Réclamation ${c.reference} résolue` : status === 'rejected' ? `Réclamation ${c.reference} clôturée` : `Réclamation ${c.reference} en cours d'analyse`;
    this.notifications.notify({ clientId: c.clientId, title, body: response.trim() || c.subject, level: status === 'resolved' ? 'success' : 'info', link: '/portal/claims' });
  }

  /* ------------------------------------------------------ accès portail */

  readonly clientUsers = computed(() => this.identity.users().filter((u) => u.roleKey === 'external_client'));

  /** Invitation fictive : crée un compte client « invité » (aucun e-mail réel n'est envoyé). */
  inviteClientUser(input: { clientId: string; firstName: string; lastName: string; email: string; phone?: string }): User {
    const user: User = {
      id: uid('usr'), tenantId: this.auth.tenantId(), roleKey: 'external_client', firstName: input.firstName, lastName: input.lastName, email: input.email,
      phone: input.phone ?? '', clientId: input.clientId, avatarColor: '#0891B2', status: 'invited', lastLoginAt: new Date().toISOString(), jobTitle: `Contact — ${this.ops.clientName(input.clientId)}`,
    };
    this.identity.upsert(user);
    this.audit.log({ action: 'Invitation au portail client', resourceType: 'utilisateur', resourceId: user.id, resourceLabel: `${user.firstName} ${user.lastName}`, context: this.ops.clientName(input.clientId) });
    return user;
  }

  setClientUserStatus(userId: string, status: User['status']): void {
    const u = this.identity.byId(userId);
    if (!u || u.status === status) return;
    this.identity.upsert({ ...u, status });
    this.audit.log({ action: status === 'suspended' ? 'Suspension d’un accès portail' : 'Réactivation d’un accès portail', resourceType: 'utilisateur', resourceId: u.id, resourceLabel: `${u.firstName} ${u.lastName}` });
  }

  resendInvitation(userId: string): void {
    const u = this.identity.byId(userId);
    if (u) this.audit.log({ action: 'Renvoi d’invitation au portail', resourceType: 'utilisateur', resourceId: u.id, resourceLabel: `${u.firstName} ${u.lastName}`, context: u.email });
  }

  /** Ancienneté en jours d'une demande (indicateur de délai de traitement). */
  ageDays(iso: string): number { return Math.max(0, Math.round((Date.parse(todayIso()) - Date.parse(iso.slice(0, 10))) / 86_400_000)); }

}
