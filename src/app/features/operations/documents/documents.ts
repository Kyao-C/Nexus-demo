import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DOCUMENT_KIND_LABEL, DocumentKind, DocumentStatus, NexusDocument } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { OperationsService } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { downloadCsv } from '../common/ops-utils';
import { DocumentDrawer } from './document-drawer';
import { DOCUMENT_KINDS, DocumentUpload } from './document-upload';

interface DocRow { id: string; doc: NexusDocument; shipmentRef: string; clientName: string }

const STATUS_OPTIONS: { key: DocumentStatus; label: string }[] = [
  { key: 'valid', label: 'Valide' }, { key: 'pending', label: 'En attente' }, { key: 'missing', label: 'Manquant' }, { key: 'expired', label: 'Expiré' }, { key: 'rejected', label: 'Rejeté' },
];

@Component({
  selector: 'nx-documents-page',
  imports: [...NX_UI, DatePipe, DocumentDrawer, DocumentUpload],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Documents" subtitle="Bibliothèque documentaire des dossiers : factures, connaissements, déclarations, certificats…">
        <button type="button" class="btn btn-secondary" (click)="exportCsv()"><nx-icon name="download" [size]="16" />Exporter</button>
        @if (canWrite()) { <button type="button" class="btn btn-primary" (click)="uploadOpen.set(true)"><nx-icon name="upload" [size]="16" />Téléverser</button> }
      </nx-page-header>

      <div class="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <nx-stat label="Documents" [value]="kpi().total" icon="folder-open" tone="info" [hint]="kpi().general + ' hors dossier'" />
        <nx-stat label="Manquants" [value]="kpi().missing" icon="file-warning" tone="danger" hint="À réclamer aux parties prenantes" />
        <nx-stat label="En attente de validation" [value]="kpi().pending" icon="hourglass" tone="warning" hint="Contrôle documentaire" />
        <nx-stat label="Expirent sous 30 jours" [value]="kpi().expiring" icon="calendar-clock" tone="cyan" hint="Y compris déjà expirés" />
      </div>

      <nx-table [columns]="columns" [rows]="rows()" [loading]="ops.loading()" [clickable]="true" [searchText]="searchText" searchPlaceholder="Rechercher un document, un dossier, un client…" emptyIcon="file-search" emptyTitle="Aucun document" emptyText="Aucun document ne correspond à vos filtres." (rowClick)="open($event)">
        <div toolbar class="flex flex-wrap items-center gap-2">
          <select class="select select-sm !w-auto" [value]="kind()" (change)="kind.set($any($event.target).value)" aria-label="Type de document">
            <option value="all">Tous les types</option>@for (k of kinds; track k) { <option [value]="k">{{ kindLabel[k] }}</option> }
          </select>
          <select class="select select-sm !w-auto" [value]="status()" (change)="status.set($any($event.target).value)" aria-label="Statut">
            <option value="all">Tous les statuts</option>@for (s of statusOptions; track s.key) { <option [value]="s.key">{{ s.label }}</option> }
          </select>
          <select class="select select-sm !w-auto max-w-56" [value]="shipmentId()" (change)="shipmentId.set($any($event.target).value)" aria-label="Dossier">
            <option value="all">Tous les dossiers</option><option value="none">Général (sans dossier)</option>
            @for (s of shipments(); track s.id) { <option [value]="s.id">{{ s.reference }}</option> }
          </select>
          @if (hasFilters()) { <button type="button" class="btn btn-ghost btn-sm" (click)="reset()"><nx-icon name="x" [size]="14" />Réinitialiser</button> }
        </div>
        <ng-template nxCell="name" let-row>
          <div class="flex items-center gap-3">
            <nx-tone-icon icon="file-text" [tone]="row.doc.status === 'valid' ? 'success' : row.doc.status === 'pending' ? 'warning' : 'danger'" [size]="34" />
            <div class="min-w-0"><p class="truncate font-semibold text-ink">{{ row.doc.name }}</p><p class="truncate text-xs text-muted">{{ kindText(row.doc.kind) }}</p></div>
          </div>
        </ng-template>
        <ng-template nxCell="shipment" let-row><span class="mono text-[12.5px] text-ink">{{ row.shipmentRef }}</span></ng-template>
        <ng-template nxCell="size" let-row><span class="mono text-muted">{{ row.doc.sizeKb >= 1024 ? (row.doc.sizeKb / 1024).toFixed(1) + ' Mo' : row.doc.sizeKb + ' Ko' }}</span></ng-template>
        <ng-template nxCell="date" let-row><span class="text-muted">{{ row.doc.uploadedAt | date: 'dd MMM y' }}</span></ng-template>
        <ng-template nxCell="expires" let-row><span [class]="isSoon(row.doc) ? 'font-semibold text-warning' : 'text-muted'">{{ row.doc.expiresAt ? (row.doc.expiresAt | date: 'dd MMM y') : '—' }}</span></ng-template>
        <ng-template nxCell="status" let-row><nx-status kind="document" [value]="row.doc.status" /></ng-template>
        <div empty>@if (canWrite()) { <button type="button" class="btn btn-primary btn-sm" (click)="uploadOpen.set(true)"><nx-icon name="upload" [size]="14" />Téléverser un document</button> }</div>
      </nx-table>
    </div>

    <nx-document-drawer [(open)]="drawerOpen" [doc]="selected()" />
    <nx-document-upload [(open)]="uploadOpen" />
  `,
})
export class DocumentsPage {
  protected readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  protected readonly kinds = DOCUMENT_KINDS;
  protected readonly kindLabel = DOCUMENT_KIND_LABEL;
  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));

  protected readonly kind = signal<'all' | DocumentKind>('all');
  protected readonly status = signal<'all' | DocumentStatus>('all');
  protected readonly shipmentId = signal('all');
  protected readonly drawerOpen = signal(false);
  protected readonly uploadOpen = signal(false);
  protected readonly selectedId = signal<string | null>(null);

  protected readonly columns: Column<DocRow>[] = [
    { key: 'name', label: 'Document', sortable: true, value: (r) => r.doc.name },
    { key: 'shipment', label: 'Dossier', sortable: true, value: (r) => r.shipmentRef, hideBelow: 'sm' },
    { key: 'size', label: 'Taille', sortable: true, value: (r) => r.doc.sizeKb, hideBelow: 'lg' },
    { key: 'date', label: 'Ajouté le', sortable: true, value: (r) => r.doc.uploadedAt, hideBelow: 'md' },
    { key: 'expires', label: 'Expiration', sortable: true, value: (r) => r.doc.expiresAt ?? '', hideBelow: 'lg' },
    { key: 'status', label: 'Statut', value: (r) => r.doc.status },
  ];
  protected readonly searchText = (r: DocRow): string => `${r.clientName} ${DOCUMENT_KIND_LABEL[r.doc.kind]}`;

  protected readonly shipments = computed(() => this.ops.liveShipments().slice().sort((a, b) => b.openedAt.localeCompare(a.openedAt)));
  private readonly all = computed<DocRow[]>(() =>
    this.ops.documents().map((doc) => {
      const s = this.ops.shipmentById(doc.shipmentId);
      return { id: doc.id, doc, shipmentRef: s?.reference ?? 'Général', clientName: s ? this.ops.clientName(s.clientId) : '' };
    }).sort((a, b) => b.doc.uploadedAt.localeCompare(a.doc.uploadedAt)),
  );
  protected readonly rows = computed(() => {
    const k = this.kind();
    const st = this.status();
    const sh = this.shipmentId();
    return this.all().filter((r) => (k === 'all' || r.doc.kind === k) && (st === 'all' || r.doc.status === st) && (sh === 'all' || (sh === 'none' ? !r.doc.shipmentId : r.doc.shipmentId === sh)));
  });
  protected readonly hasFilters = computed(() => this.kind() !== 'all' || this.status() !== 'all' || this.shipmentId() !== 'all');
  protected readonly selected = computed(() => this.ops.documents().find((d) => d.id === this.selectedId()) ?? null);
  protected readonly kpi = computed(() => {
    const docs = this.ops.documents();
    const limit = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    return {
      total: docs.length,
      general: docs.filter((d) => !d.shipmentId).length,
      missing: docs.filter((d) => d.status === 'missing').length,
      pending: docs.filter((d) => d.status === 'pending').length,
      expiring: docs.filter((d) => d.expiresAt && d.expiresAt <= limit).length,
    };
  });

  protected kindText(k: DocumentKind): string { return DOCUMENT_KIND_LABEL[k]; }
  protected isSoon(d: NexusDocument): boolean {
    return !!d.expiresAt && d.expiresAt <= new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  }
  protected open(row: DocRow): void { this.selectedId.set(row.id); this.drawerOpen.set(true); }
  protected reset(): void { this.kind.set('all'); this.status.set('all'); this.shipmentId.set('all'); }

  protected exportCsv(): void {
    const rows = this.rows().map((r) => [r.doc.name, DOCUMENT_KIND_LABEL[r.doc.kind], r.shipmentRef, r.doc.status, r.doc.sizeKb, r.doc.uploadedAt.slice(0, 10), r.doc.expiresAt ?? '']);
    downloadCsv('documents.csv', ['Document', 'Type', 'Dossier', 'Statut', 'Taille (Ko)', 'Ajouté le', 'Expiration'], rows);
    this.toast.success('Export généré', `${rows.length} document(s) exporté(s) au format CSV.`);
  }
}
