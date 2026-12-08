import { Injectable, computed, inject, signal } from '@angular/core';
import { AuditService, IdentityService, NotificationService } from '../../core/services/audit-notification-identity.service';
import { AuthService } from '../../core/services/auth.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { OperationsService, effectiveInvoiceStatus } from '../../core/services/operations.service';
import { Invoice, NexusDocument, Shipment, TimelineEvent, DOCUMENT_KIND_LABEL } from '../../core/models/operations.model';
import { statusMeta } from '../../shared/ui';
import { CustomerService } from '../customers/customers.service';
import { buildInvoiceHtml, downloadBlob } from './invoice-file';

const OPEN_INVOICE = ['sent', 'partial', 'overdue'];

/**
 * Vue « client connecté » des données du tenant. Chaque lecture est filtrée sur `AuthService.user().clientId` :
 * le portail ne manipule jamais les dossiers, factures ou devis des autres clients (simulation frontend — en
 * production, ce filtrage doit être imposé par l'API via le claim `client_id`).
 * Aucune copie locale : tout est dérivé d'`OperationsService`, un changement côté Operations se reflète immédiatement.
 */
@Injectable({ providedIn: 'root' })
export class PortalService {
  private readonly auth = inject(AuthService);
  private readonly ops = inject(OperationsService);
  private readonly identity = inject(IdentityService);
  private readonly customers = inject(CustomerService);
  private readonly notifications = inject(NotificationService);
  private readonly audit = inject(AuditService);
  private readonly ctx = inject(TenantContextService);

  readonly clientId = computed(() => this.auth.user()?.clientId ?? null);
  readonly client = computed(() => this.ops.clientById(this.clientId()));
  readonly manager = computed(() => this.identity.byId(this.client()?.accountManagerId));
  readonly loading = computed(() => this.ops.loading() || this.customers.loading());

  readonly shipments = computed<Shipment[]>(() => {
    const id = this.clientId();
    return id ? this.ops.shipments().filter((s) => s.clientId === id && !s.archived && s.status !== 'draft').sort((a, b) => b.openedAt.localeCompare(a.openedAt)) : [];
  });
  readonly inProgress = computed(() => this.shipments().filter((s) => !['delivered', 'closed', 'cancelled'].includes(s.status)));
  readonly delivered = computed(() => this.shipments().filter((s) => s.status === 'delivered' || s.status === 'closed'));

  readonly documents = computed<NexusDocument[]>(() => {
    const ids = new Set(this.shipments().map((s) => s.id));
    return this.ops.documents().filter((d) => d.clientVisible && d.shipmentId && ids.has(d.shipmentId)).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  });

  readonly invoices = computed<Invoice[]>(() => {
    const id = this.clientId();
    return id ? this.ops.invoices().filter((i) => i.clientId === id && i.status !== 'draft').sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)) : [];
  });
  readonly invoicesToPay = computed(() => this.invoices().filter((i) => OPEN_INVOICE.includes(i.status)));
  readonly amountDue = computed(() => this.invoicesToPay().reduce((n, i) => n + this.remaining(i), 0));

  readonly quotes = computed(() => this.customers.quotes().filter((q) => q.clientId === this.clientId()));
  readonly claims = computed(() => this.customers.claims().filter((c) => c.clientId === this.clientId()));
  readonly notificationList = this.notifications.forClient;

  /** Dossier à la une : prochain dossier en cours à arriver, à défaut le plus récent. */
  readonly featured = computed(() => [...this.inProgress()].sort((a, b) => a.eta.localeCompare(b.eta))[0] ?? this.shipments()[0]);

  /** Ouverture de la modale « Contacter mon gestionnaire » (rendue par le shell). */
  readonly contactRequest = signal<{ shipmentId?: string } | null>(null);

  /** Garde « introuvable » : renvoie undefined si le dossier n'appartient pas au client connecté. */
  shipment(id: string | null | undefined): Shipment | undefined { return this.shipments().find((s) => s.id === id); }
  events(shipmentId: string): TimelineEvent[] { return this.ops.timelineFor(shipmentId).filter((e) => e.clientVisible); }
  documentsFor(shipmentId: string): NexusDocument[] { return this.documents().filter((d) => d.shipmentId === shipmentId); }
  invoicesFor(shipmentId: string): Invoice[] { return this.invoices().filter((i) => i.shipmentId === shipmentId); }
  managerFor(s: Shipment | undefined) { return this.identity.byId(s?.managerId) ?? this.manager(); }

  remaining(i: Invoice): number { return Math.max(0, i.amountXof - i.paidXof); }
  invoiceStatus(i: Invoice): Invoice['status'] { return effectiveInvoiceStatus(i); }
  isPayable(i: Invoice): boolean { return OPEN_INVOICE.includes(i.status) && this.remaining(i) > 0; }
  shipmentRef(id: string | undefined): string { return this.ops.shipmentById(id)?.reference ?? '—'; }

  openContact(shipmentId?: string): void { this.contactRequest.set({ shipmentId }); }

  /** Envoie un message au gestionnaire : notification interne + trace dans le dossier + accusé dans le portail. */
  contactManager(input: { subject: string; message: string; shipmentId?: string }): void {
    const client = this.client();
    const s = this.shipment(input.shipmentId);
    if (!client) return;
    this.notifications.notify({
      title: `Message de ${client.name}`, body: `${input.subject} — ${input.message}`, level: 'info',
      link: s ? `/app/operations/shipments/${s.id}` : '/app/customers?tab=portal',
    });
    if (s) this.ops.addComment(s.id, `Message client (${input.subject}) : ${input.message}`, false);
    this.audit.log({ action: 'Message au gestionnaire (portail)', resourceType: s ? 'dossier' : 'client', resourceId: s?.id ?? client.id, resourceLabel: s?.reference ?? client.name, context: input.subject });
    this.notifications.notify({ clientId: client.id, title: 'Message envoyé', body: `${this.manager() ? `${this.manager()!.firstName} ${this.manager()!.lastName}` : 'Votre gestionnaire'} vous répondra sous 24 h ouvrées.`, level: 'success', link: s ? `/portal/shipments/${s.id}` : undefined });
  }

  /** Paiement simulé : enregistre le règlement via le cœur métier. */
  pay(invoice: Invoice, amountXof: number): void { this.ops.recordPayment(invoice.id, Math.min(amountXof, this.remaining(invoice))); }

  downloadInvoice(invoice: Invoice): void {
    const html = buildInvoiceHtml(invoice, this.ctx.tenant(), this.client(), this.ops.shipmentById(invoice.shipmentId), statusMeta('invoice', this.invoiceStatus(invoice)).label);
    downloadBlob(`${invoice.number}.html`, html, 'text/html;charset=utf-8');
    this.audit.log({ action: 'Téléchargement de facture (portail)', resourceType: 'facture', resourceId: invoice.id, resourceLabel: invoice.number });
  }

  /** Document de démonstration : aucun fichier réel n'est stocké, on génère une fiche texte. */
  downloadDocument(doc: NexusDocument): void {
    const lines = [
      `${doc.name}`, `Type : ${DOCUMENT_KIND_LABEL[doc.kind]}`, `Dossier : ${this.shipmentRef(doc.shipmentId)}`, `Taille : ${doc.sizeKb} Ko`,
      '', 'Fichier de démonstration généré par Kyao Nexus — le document original n’est pas stocké dans ce POC.',
    ];
    downloadBlob(`${doc.name.replace(/\.[a-z0-9]+$/i, '')}-demo.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
    this.audit.log({ action: 'Téléchargement de document (portail)', resourceType: 'document', resourceId: doc.id, resourceLabel: doc.name });
  }
}
