import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../../../../core/services/auth.service';
import { OperationsService } from '../../../../core/services/operations.service';
import { PageMetaService } from '../../../../core/services/nav.service';
import { AuditService } from '../../../../core/services/audit-notification-identity.service';
import { NX_UI, TabItem } from '../../../../shared/ui';
import { printElement } from '../../common/ops-utils';
import { DocumentUpload } from '../../documents/document-upload';
import { ExpenseForm } from '../../expenses/expense-form';
import { IncidentForm } from '../../incidents/incident-form';
import { InvoiceForm } from '../../invoices/invoice-form';
import { QuickAdd, ShipmentHeader } from './shipment-header';
import { ShipmentEdit } from './shipment-edit';
import { TabBilling } from './tab-billing';
import { TabComments } from './tab-comments';
import { TabDocuments } from './tab-documents';
import { TabExpenses } from './tab-expenses';
import { TabHistory } from './tab-history';
import { TabOverview } from './tab-overview';
import { TabTimeline } from './tab-timeline';

/** Fiche complète d'un dossier de transit : en-tête, actions de statut et onglets métier. */
@Component({
  selector: 'nx-shipment-detail',
  imports: [
    ...NX_UI, RouterLink, ShipmentHeader, ShipmentEdit, TabOverview, TabTimeline, TabDocuments, TabExpenses, TabBilling, TabComments, TabHistory,
    ExpenseForm, InvoiceForm, DocumentUpload, IncidentForm,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nav class="mb-4"><a routerLink="/app/operations/shipments" class="btn btn-ghost btn-sm -ml-2"><nx-icon name="arrow-left" [size]="15" />Dossiers de transit</a></nav>

      @if (ops.loading()) {
        <div class="space-y-4"><nx-skeleton variant="block" [height]="190" /><nx-skeleton variant="block" [height]="320" /></div>
      } @else if (shipment(); as s) {
        <div #printArea class="space-y-5">
          @if (s.archived) {
            <p class="flex items-center gap-2.5 rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-[13px] text-muted"><nx-icon name="archive" [size]="16" />Ce dossier est archivé : il n’apparaît plus dans les listes actives. Utilisez le menu « Plus d’actions » pour le restaurer.</p>
          } @else if (s.status === 'draft') {
            <p class="flex items-center gap-2.5 rounded-xl border border-brand/25 bg-brand-soft px-4 py-2.5 text-[13px] text-ink"><nx-icon name="pencil" [size]="16" class="text-brand" />Brouillon : complétez-le avec « Modifier », puis utilisez « Ouvrir le dossier » pour le lancer et informer le client.</p>
          }

          <nx-shipment-header [shipment]="s" (edit)="editOpen.set(true)" (add)="quickAdd($event)" (print)="print()" />

          <nx-tabs [tabs]="tabs()" [(active)]="tab" />

          <div class="animate-fade-in">
            @switch (tab()) {
              @case ('overview') { <nx-tab-overview [shipment]="s" (addIncident)="incidentOpen.set(true)" /> }
              @case ('timeline') { <nx-tab-timeline [shipment]="s" /> }
              @case ('documents') { <nx-tab-documents [shipment]="s" (add)="documentOpen.set(true)" /> }
              @case ('expenses') { <nx-tab-expenses [shipment]="s" (add)="expenseOpen.set(true)" /> }
              @case ('billing') { <nx-tab-billing [shipment]="s" (add)="invoiceOpen.set(true)" /> }
              @case ('comments') { <nx-tab-comments [shipment]="s" /> }
              @case ('history') { <nx-tab-history [shipment]="s" /> }
            }
          </div>
        </div>

        <nx-shipment-edit [(open)]="editOpen" [shipment]="s" />
        <nx-expense-form [(open)]="expenseOpen" [presetShipmentId]="s.id" />
        <nx-invoice-form [(open)]="invoiceOpen" [presetShipmentId]="s.id" />
        <nx-document-upload [(open)]="documentOpen" [presetShipmentId]="s.id" />
        <nx-incident-form [(open)]="incidentOpen" [presetShipmentId]="s.id" />
      } @else {
        <div class="card">
          <nx-empty icon="package-search" title="Dossier introuvable" text="Ce dossier n’existe pas ou n’appartient pas à votre entreprise.">
            <a class="btn btn-primary" routerLink="/app/operations/shipments"><nx-icon name="arrow-left" [size]="16" />Retour aux dossiers</a>
          </nx-empty>
        </div>
      }
    </div>
  `,
})
export class ShipmentDetail {
  protected readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly audit = inject(AuditService);
  private readonly meta = inject(PageMetaService);
  private readonly route = inject(ActivatedRoute);

  private readonly printArea = viewChild<ElementRef<HTMLElement>>('printArea');
  private readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id'))), { initialValue: this.route.snapshot.paramMap.get('id') });

  protected readonly shipment = computed(() => this.ops.shipmentById(this.id()));
  protected readonly tab = signal(this.route.snapshot.queryParamMap.get('tab') ?? 'overview');
  protected readonly editOpen = signal(false);
  protected readonly expenseOpen = signal(false);
  protected readonly invoiceOpen = signal(false);
  protected readonly documentOpen = signal(false);
  protected readonly incidentOpen = signal(false);

  protected readonly tabs = computed<TabItem[]>(() => {
    const s = this.shipment();
    const id = s?.id ?? '';
    const items: TabItem[] = [
      { key: 'overview', label: 'Vue d’ensemble', icon: 'layout-grid' },
      { key: 'timeline', label: 'Timeline', icon: 'route', count: this.ops.timelineFor(id).length },
      { key: 'documents', label: 'Documents', icon: 'file-text', count: this.ops.documentsFor(id).length },
      { key: 'expenses', label: 'Dépenses', icon: 'receipt', count: this.ops.expensesFor(id).length },
    ];
    if (this.auth.can('finance:read')) items.push({ key: 'billing', label: 'Facturation', icon: 'banknote', count: this.ops.invoicesFor(id).length });
    items.push({ key: 'comments', label: 'Commentaires', icon: 'message-square', count: this.ops.commentsFor(id).length }, { key: 'history', label: 'Historique', icon: 'history' });
    return items;
  });

  constructor() {
    effect(() => this.meta.set(this.shipment()?.reference ?? null));
    inject(DestroyRef).onDestroy(() => this.meta.set(null));
    effect(() => { if (!this.tabs().some((t) => t.key === this.tab())) this.tab.set('overview'); });
  }

  protected quickAdd(kind: QuickAdd): void {
    ({ expense: this.expenseOpen, invoice: this.invoiceOpen, document: this.documentOpen, incident: this.incidentOpen })[kind].set(true);
  }

  protected print(): void {
    const el = this.printArea()?.nativeElement;
    const s = this.shipment();
    if (!el || !s) return;
    this.audit.log({ action: 'Impression de dossier', resourceType: 'dossier', resourceId: s.id, resourceLabel: s.reference });
    printElement(el, `Dossier ${s.reference}`);
  }
}
