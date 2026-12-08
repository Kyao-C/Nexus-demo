import { Injectable, inject } from '@angular/core';
import { AuditService, NotificationService } from '../../../core/services/audit-notification-identity.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { OperationsService, effectiveInvoiceStatus } from '../../../core/services/operations.service';
import { formatXof } from '../../../shared/pipes/format.pipes';

/** Relances clients : confirmation, notification portail, audit et toast. */
@Injectable({ providedIn: 'root' })
export class DunningService {
  private readonly ops = inject(OperationsService);
  private readonly notifications = inject(NotificationService);
  private readonly audit = inject(AuditService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  /** Relance un client pour l'ensemble de ses factures en retard (ou une facture précise). */
  async remind(clientId: string, invoiceId?: string): Promise<boolean> {
    const client = this.ops.clientById(clientId);
    const overdue = this.ops.invoices().filter((i) => i.clientId === clientId && effectiveInvoiceStatus(i) === 'overdue' && (!invoiceId || i.id === invoiceId));
    if (!client || !overdue.length) { this.toast.info('Aucune facture en retard', 'Ce client n’a pas d’impayé échu.'); return false; }
    const total = overdue.reduce((n, i) => n + i.amountXof - i.paidXof, 0);
    const ok = await this.confirm.ask({
      title: 'Envoyer une relance ?',
      message: `Un rappel de paiement de ${formatXof(total)} (${overdue.length} facture${overdue.length > 1 ? 's' : ''}) sera envoyé à ${client.contactName} (${client.name}).`,
      confirmLabel: 'Envoyer la relance',
    });
    if (!ok) return false;
    const numbers = overdue.map((i) => i.number).join(', ');
    this.notifications.notify({ clientId, title: 'Rappel de paiement', body: `Merci de régulariser ${formatXof(total)} : ${numbers}.`, level: 'warning', link: '/portal/invoices' });
    this.notifications.notify({ title: `Relance envoyée — ${client.name}`, body: `${formatXof(total)} relancés (${numbers}).`, level: 'info', link: '/app/operations/invoices' });
    this.audit.log({ action: 'Relance client', resourceType: 'client', resourceId: clientId, resourceLabel: client.name, context: `${numbers} — ${total.toLocaleString('fr-FR')} FCFA` });
    this.toast.success('Relance envoyée', `${client.contactName} a été notifié(e) (${client.email}).`);
    return true;
  }
}
