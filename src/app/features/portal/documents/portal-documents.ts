import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DOCUMENT_KIND_LABEL, NexusDocument } from '../../../core/models/operations.model';
import { Column, NX_UI } from '../../../shared/ui';
import { PortalService } from '../portal.service';

@Component({
  selector: 'nx-portal-documents',
  imports: [RouterLink, DatePipe, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Documents" subtitle="Les documents de vos dossiers partagés par votre transitaire : connaissements, déclarations, bons de livraison…" />
      <nx-table [columns]="columns" [rows]="portal.documents()" [loading]="portal.loading()" searchPlaceholder="Rechercher un document ou un dossier…"
        emptyIcon="file-text" emptyTitle="Aucun document partagé" emptyText="Les documents de vos dossiers apparaîtront ici dès leur mise à disposition.">
        <ng-template nxCell="name" let-row>
          <div class="flex items-center gap-3"><nx-tone-icon icon="file-text" tone="info" [size]="34" /><span class="min-w-0"><b class="block truncate text-[13.5px] text-ink">{{ $any(row).name }}</b><span class="text-xs text-muted">{{ $any(row).sizeKb }} Ko</span></span></div>
        </ng-template>
        <ng-template nxCell="shipment" let-row>
          <a [routerLink]="['/portal/shipments', $any(row).shipmentId]" class="mono text-[13px] font-semibold text-brand hover:underline">{{ portal.shipmentRef($any(row).shipmentId) }}</a>
        </ng-template>
        <ng-template nxCell="status" let-row><nx-status kind="document" [value]="$any(row).status" /></ng-template>
        <ng-template nxCell="date" let-row><span class="text-muted">{{ $any(row).uploadedAt | date: 'dd MMM y' }}</span></ng-template>
        <ng-template nxCell="actions" let-row>
          <button type="button" class="btn btn-secondary btn-sm" (click)="portal.downloadDocument($any(row))"><nx-icon name="download" [size]="15" />Télécharger</button>
        </ng-template>
      </nx-table>
    </div>
  `,
})
export class PortalDocuments {
  protected readonly portal = inject(PortalService);

  protected readonly columns: Column<NexusDocument>[] = [
    { key: 'name', label: 'Document', value: (d) => d.name, sortable: true },
    { key: 'kind', label: 'Type', value: (d) => DOCUMENT_KIND_LABEL[d.kind], sortable: true, hideBelow: 'md' },
    { key: 'shipment', label: 'Dossier', value: (d) => this.portal.shipmentRef(d.shipmentId), sortable: true },
    { key: 'status', label: 'Statut', value: (d) => d.status, hideBelow: 'sm' },
    { key: 'date', label: 'Mis à disposition', value: (d) => d.uploadedAt, sortable: true, hideBelow: 'lg' },
    { key: 'actions', label: '', align: 'right', width: '150px' },
  ];
}
