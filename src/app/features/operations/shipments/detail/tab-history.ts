import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AuditEvent } from '../../../../core/models/compliance.model';
import { Shipment } from '../../../../core/models/operations.model';
import { AuditService } from '../../../../core/services/audit-notification-identity.service';
import { Column, NX_UI } from '../../../../shared/ui';

/** Onglet « Historique » : actions du journal d'audit liées au dossier (dossier, documents, dépenses, factures…). */
@Component({
  selector: 'nx-tab-history',
  imports: [...NX_UI, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-table [columns]="columns" [rows]="rows()" [pageSize]="10" searchPlaceholder="Rechercher une action, un utilisateur…" emptyIcon="history" emptyTitle="Aucune action enregistrée" emptyText="Les actions effectuées sur ce dossier sont tracées dans le journal d’audit.">
      <ng-template nxCell="at" let-e><p class="text-ink">{{ e.at | date: 'dd MMM y' }}</p><p class="mono text-xs text-muted">{{ e.at | date: 'HH:mm:ss' }}</p></ng-template>
      <ng-template nxCell="user" let-e><p class="font-medium text-ink">{{ e.userName }}</p><p class="text-xs text-muted">{{ e.roleLabel }}</p></ng-template>
      <ng-template nxCell="action" let-e><p class="font-medium text-ink">{{ e.action }}</p>@if (e.context) { <p class="text-xs text-muted">{{ e.context }}</p> }</ng-template>
      <ng-template nxCell="resource" let-e><span class="badge badge-plain capitalize">{{ e.resourceType }}</span> <span class="text-[13px] text-muted">{{ e.resourceLabel }}</span></ng-template>
      <ng-template nxCell="result" let-e><nx-badge [tone]="e.result === 'success' ? 'success' : 'danger'">{{ e.result === 'success' ? 'Réussi' : e.result === 'denied' ? 'Refusé' : 'Échec' }}</nx-badge></ng-template>
    </nx-table>
  `,
})
export class TabHistory {
  private readonly audit = inject(AuditService);

  readonly shipment = input.required<Shipment>();

  protected readonly rows = computed<AuditEvent[]>(() => {
    const s = this.shipment();
    return this.audit.events().filter((e) => e.resourceId === s.id || e.resourceLabel === s.reference || e.context.includes(s.reference));
  });

  protected readonly columns: Column<AuditEvent>[] = [
    { key: 'at', label: 'Date', value: (e) => e.at, sortable: true, width: '130px' },
    { key: 'user', label: 'Utilisateur', value: (e) => e.userName, sortable: true },
    { key: 'action', label: 'Action', value: (e) => e.action + ' ' + e.context, sortable: true },
    { key: 'resource', label: 'Ressource', value: (e) => e.resourceType + ' ' + e.resourceLabel, hideBelow: 'md' },
    { key: 'result', label: 'Résultat', value: (e) => e.result, hideBelow: 'sm' },
  ];
}
