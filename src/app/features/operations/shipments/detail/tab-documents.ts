import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { DOCUMENT_KIND_LABEL, DocumentStatus, NexusDocument, Shipment } from '../../../../core/models/operations.model';
import { IdentityService } from '../../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../../core/services/auth.service';
import { OperationsService } from '../../../../core/services/operations.service';
import { ConfirmService, ToastService } from '../../../../core/services/ui.service';
import { Column, NX_UI } from '../../../../shared/ui';
import { DocumentDrawer } from '../../documents/document-drawer';
import { expectedDocuments } from '../../shared/shipment-meta';

/** Onglet « Documents » : documents du dossier, documents attendus manquants, validation / rejet. */
@Component({
  selector: 'nx-tab-documents',
  imports: [...NX_UI, DatePipe, DocumentDrawer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-4">
      @if (missing().length) {
        <div class="flex flex-wrap items-center gap-3 rounded-xl border border-warning/30 bg-warning/10 p-3.5 text-[13px] text-ink">
          <nx-icon name="file-warning" [size]="18" class="shrink-0 text-warning" />
          <p class="min-w-0 flex-1"><b>Documents requis manquants :</b> {{ missingLabels() }}.</p>
          @if (canWrite()) { <button type="button" class="btn btn-secondary btn-sm" (click)="add.emit()"><nx-icon name="upload" [size]="14" />Ajouter</button> }
        </div>
      }

      <nx-table [columns]="columns" [rows]="docs()" [clickable]="true" searchPlaceholder="Rechercher un document…" emptyIcon="file-text" emptyTitle="Aucun document" emptyText="Ajoutez les documents du dossier : facture, connaissement, colisage, déclaration…" (rowClick)="open($event)">
        <div toolbar class="ml-auto">
          @if (canWrite()) { <button type="button" class="btn btn-primary btn-sm" (click)="add.emit()"><nx-icon name="plus" [size]="15" />Ajouter un document</button> }
        </div>
        <ng-template nxCell="name" let-d>
          <div class="flex items-center gap-2.5"><nx-tone-icon icon="file-text" tone="cyan" [size]="30" /><div class="min-w-0"><p class="truncate font-medium text-ink">{{ d.name }}</p><p class="text-xs text-muted">{{ kindOf(d) }}</p></div></div>
        </ng-template>
        <ng-template nxCell="status" let-d><nx-status kind="document" [value]="d.status" /></ng-template>
        <ng-template nxCell="uploaded" let-d><p class="text-ink">{{ d.uploadedAt | date: 'dd MMM y' }}</p><p class="text-xs text-muted">{{ identity.fullName(d.uploadedBy) }}</p></ng-template>
        <ng-template nxCell="visible" let-d>@if (d.clientVisible) { <span class="badge badge-cyan badge-plain"><nx-icon name="eye" [size]="11" />Client</span> } @else { <span class="text-xs text-faint">Interne</span> }</ng-template>
        <ng-template nxCell="actions" let-d>
          <div class="flex justify-end gap-1" (click)="$event.stopPropagation()">
            <button type="button" class="btn btn-ghost btn-icon btn-sm" (click)="open(d)" [attr.aria-label]="'Consulter ' + d.name"><nx-icon name="eye" [size]="16" /></button>
            @if (canWrite()) {
              @if (d.status !== 'valid') { <button type="button" class="btn btn-ghost btn-icon btn-sm text-success" (click)="setStatus(d, 'valid')" [attr.aria-label]="'Valider ' + d.name"><nx-icon name="check" [size]="16" /></button> }
              @if (d.status !== 'rejected') { <button type="button" class="btn btn-ghost btn-icon btn-sm text-danger" (click)="reject(d)" [attr.aria-label]="'Rejeter ' + d.name"><nx-icon name="circle-x" [size]="16" /></button> }
            }
          </div>
        </ng-template>
      </nx-table>
    </div>
    <nx-document-drawer [(open)]="drawer" [doc]="selected()" />
  `,
})
export class TabDocuments {
  private readonly ops = inject(OperationsService);
  protected readonly identity = inject(IdentityService);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  readonly shipment = input.required<Shipment>();
  readonly add = output<void>();

  protected readonly canWrite = computed(() => this.auth.can('operations:write'));
  protected readonly docs = computed(() => this.ops.documentsFor(this.shipment().id).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)));
  protected readonly missing = computed(() => {
    const s = this.shipment();
    const have = new Set(this.docs().filter((d) => d.status !== 'rejected' && d.status !== 'missing').map((d) => d.kind));
    return expectedDocuments(s.type, s.mode).filter((d) => d.required && !have.has(d.kind));
  });
  protected readonly missingLabels = computed(() => this.missing().map((d) => d.label).join(', '));

  protected readonly drawer = signal(false);
  private readonly selectedId = signal<string | null>(null);
  protected readonly selected = computed(() => this.docs().find((d) => d.id === this.selectedId()) ?? null);

  protected readonly columns: Column<NexusDocument>[] = [
    { key: 'name', label: 'Document', value: (d) => d.name + ' ' + DOCUMENT_KIND_LABEL[d.kind], sortable: true },
    { key: 'status', label: 'Statut', value: (d) => d.status, sortable: true },
    { key: 'uploaded', label: 'Ajouté', value: (d) => d.uploadedAt, sortable: true, hideBelow: 'md' },
    { key: 'visible', label: 'Visibilité', value: (d) => (d.clientVisible ? 'client' : 'interne'), hideBelow: 'lg' },
    { key: 'actions', label: '', align: 'right', width: '120px' },
  ];

  protected kindOf(d: NexusDocument): string { return DOCUMENT_KIND_LABEL[d.kind]; }

  protected open(d: NexusDocument): void { this.selectedId.set(d.id); this.drawer.set(true); }

  protected setStatus(d: NexusDocument, status: DocumentStatus): void {
    this.ops.setDocumentStatus(d.id, status);
    this.toast.success('Document mis à jour', `${d.name} — ${status === 'valid' ? 'validé' : 'rejeté'}`);
  }

  protected async reject(d: NexusDocument): Promise<void> {
    const ok = await this.confirm.ask({ title: 'Rejeter ce document ?', message: `« ${d.name} » sera marqué comme rejeté et devra être de nouveau fourni.`, confirmLabel: 'Rejeter', tone: 'danger' });
    if (ok) this.setStatus(d, 'rejected');
  }
}
