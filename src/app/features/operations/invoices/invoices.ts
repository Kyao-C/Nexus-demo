import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Invoice, InvoiceStatus } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { OperationsService, effectiveInvoiceStatus } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { DunningService } from '../common/dunning.service';
import { downloadCsv } from '../common/ops-utils';
import { InvoiceDrawer } from './invoice-drawer';
import { InvoiceForm } from './invoice-form';
import { PaymentForm } from './payment-form';

interface InvoiceRow { id: string; invoice: Invoice; status: InvoiceStatus; clientName: string; shipmentRef: string; rest: number }
type StatusFilter = 'all' | InvoiceStatus;

@Component({
  selector: 'nx-invoices-page',
  imports: [...NX_UI, DatePipe, RouterLink, InvoiceDrawer, InvoiceForm, PaymentForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Facturation" subtitle="Factures clients, encaissements et créances — statut effectif calculé selon l’échéance.">
        <button type="button" class="btn btn-secondary" (click)="exportCsv()"><nx-icon name="download" [size]="16" />Exporter</button>
        @if (canWrite()) { <button type="button" class="btn btn-primary" (click)="newInvoice()"><nx-icon name="plus" [size]="16" />Nouvelle facture</button> }
      </nx-page-header>

      <div class="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <nx-stat label="Facturé" [value]="kpi().billed | xof: 'compact'" icon="receipt" tone="info" [hint]="kpi().count + ' facture(s) émise(s)'" />
        <nx-stat label="Encaissé" [value]="kpi().collected | xof: 'compact'" icon="banknote" tone="success" [hint]="kpi().collectRate + ' % du facturé'" />
        <nx-stat label="Créances" [value]="kpi().receivables | xof: 'compact'" icon="wallet" tone="cyan" hint="Restant dû sur factures ouvertes" />
        <nx-stat label="En retard" [value]="kpi().overdue | xof: 'compact'" icon="triangle-alert" tone="danger" [hint]="kpi().overdueCount + ' facture(s) échue(s)'" />
      </div>

      <nx-table [columns]="columns" [rows]="rows()" [loading]="ops.loading()" [clickable]="true" [searchText]="searchText" searchPlaceholder="Rechercher un numéro, un client, un dossier…" emptyIcon="receipt" emptyTitle="Aucune facture" emptyText="Aucune facture ne correspond à vos filtres." (rowClick)="open($event)">
        <div toolbar class="flex flex-wrap items-center gap-2">
          @for (f of filters(); track f.key) { <button type="button" class="chip" [class.active]="status() === f.key" (click)="status.set(f.key)">{{ f.label }} <span class="text-faint">{{ f.count }}</span></button> }
          <select class="select select-sm !w-auto max-w-48" [value]="clientId()" (change)="clientId.set($any($event.target).value)" aria-label="Client"><option value="all">Tous les clients</option>@for (c of ops.clients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }</select>
        </div>
        <ng-template nxCell="number" let-row><span class="mono font-semibold text-ink">{{ row.invoice.number }}</span></ng-template>
        <ng-template nxCell="client" let-row><span class="block max-w-52 truncate text-ink">{{ row.clientName }}</span></ng-template>
        <ng-template nxCell="shipment" let-row><a class="mono text-[12.5px] text-brand hover:underline" [routerLink]="['/app/operations/shipments', row.invoice.shipmentId]" (click)="$event.stopPropagation()">{{ row.shipmentRef }}</a></ng-template>
        <ng-template nxCell="issued" let-row><span class="text-muted">{{ row.invoice.issuedAt | date: 'dd MMM y' }}</span></ng-template>
        <ng-template nxCell="due" let-row><span [class]="row.status === 'overdue' ? 'font-semibold text-danger' : 'text-muted'">{{ row.invoice.dueAt | date: 'dd MMM y' }}</span></ng-template>
        <ng-template nxCell="amount" let-row><span class="mono font-semibold text-ink">{{ row.invoice.amountXof | xof: 'compact' }}</span></ng-template>
        <ng-template nxCell="paid" let-row><span class="mono text-success">{{ row.invoice.paidXof | xof: 'compact' }}</span></ng-template>
        <ng-template nxCell="rest" let-row><span class="mono font-semibold" [class]="row.rest > 0 ? 'text-ink' : 'text-faint'">{{ row.rest | xof: 'compact' }}</span></ng-template>
        <ng-template nxCell="status" let-row><nx-status kind="invoice" [value]="row.status" /></ng-template>
        <ng-template nxCell="actions" let-row>
          <div class="flex justify-end gap-1">
            <button type="button" class="btn btn-ghost btn-icon btn-sm" title="Aperçu" aria-label="Aperçu de la facture" (click)="$event.stopPropagation(); open(row)"><nx-icon name="eye" [size]="16" /></button>
            @if (canFinance() && (row.status === 'sent' || row.status === 'partial' || row.status === 'overdue')) {
              <button type="button" class="btn btn-ghost btn-icon btn-sm" title="Enregistrer un paiement" aria-label="Enregistrer un paiement" (click)="$event.stopPropagation(); pay(row.invoice)"><nx-icon name="banknote" [size]="16" /></button>
            }
            @if (canFinance() && row.status === 'overdue') {
              <button type="button" class="btn btn-ghost btn-icon btn-sm text-danger" title="Relancer le client" aria-label="Relancer le client" (click)="$event.stopPropagation(); remind(row)"><nx-icon name="send" [size]="16" /></button>
            }
          </div>
        </ng-template>
        <div empty>@if (canWrite()) { <button type="button" class="btn btn-primary btn-sm" (click)="newInvoice()"><nx-icon name="plus" [size]="14" />Nouvelle facture</button> }</div>
      </nx-table>
    </div>

    <nx-invoice-drawer [(open)]="drawerOpen" [invoice]="selected()" (pay)="pay($event)" />
    <nx-payment-form [(open)]="payOpen" [invoice]="payInvoice()" />
    <nx-invoice-form [(open)]="formOpen" [(presetShipmentId)]="preset" />
  `,
})
export class InvoicesPage {
  protected readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly dunning = inject(DunningService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);

  protected readonly status = signal<StatusFilter>('all');
  protected readonly clientId = signal('all');
  protected readonly drawerOpen = signal(false);
  protected readonly payOpen = signal(false);
  protected readonly formOpen = signal(false);
  protected readonly preset = signal('');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly payId = signal<string | null>(null);

  protected readonly canWrite = computed(() => this.auth.canAny('finance:write', 'operations:write'));
  protected readonly canFinance = computed(() => this.auth.can('finance:write'));

  protected readonly columns: Column<InvoiceRow>[] = [
    { key: 'number', label: 'Facture', sortable: true, value: (r) => r.invoice.number },
    { key: 'client', label: 'Client', sortable: true, value: (r) => r.clientName, hideBelow: 'md' },
    { key: 'shipment', label: 'Dossier', sortable: true, value: (r) => r.shipmentRef, hideBelow: 'xl' },
    { key: 'issued', label: 'Émission', sortable: true, value: (r) => r.invoice.issuedAt, hideBelow: 'xl' },
    { key: 'due', label: 'Échéance', sortable: true, value: (r) => r.invoice.dueAt, hideBelow: 'sm' },
    { key: 'amount', label: 'Montant', sortable: true, align: 'right', value: (r) => r.invoice.amountXof },
    { key: 'paid', label: 'Payé', sortable: true, align: 'right', value: (r) => r.invoice.paidXof, hideBelow: 'lg' },
    { key: 'rest', label: 'Reste', sortable: true, align: 'right', value: (r) => r.rest, hideBelow: 'md' },
    { key: 'status', label: 'Statut', value: (r) => r.status },
    { key: 'actions', label: '', align: 'right' },
  ];
  protected readonly searchText = (r: InvoiceRow): string => `${r.shipmentRef} ${r.status}`;

  private readonly all = computed<InvoiceRow[]>(() =>
    this.ops.invoices().map((invoice) => ({
      id: invoice.id, invoice, status: effectiveInvoiceStatus(invoice), clientName: this.ops.clientName(invoice.clientId),
      shipmentRef: this.ops.shipmentById(invoice.shipmentId)?.reference ?? '—', rest: invoice.status === 'cancelled' ? 0 : invoice.amountXof - invoice.paidXof,
    })).sort((a, b) => b.invoice.issuedAt.localeCompare(a.invoice.issuedAt)),
  );
  protected readonly rows = computed(() => this.all().filter((r) => (this.status() === 'all' || r.status === this.status()) && (this.clientId() === 'all' || r.invoice.clientId === this.clientId())));
  protected readonly filters = computed(() => {
    const all = this.all();
    const n = (s: InvoiceStatus): number => all.filter((r) => r.status === s).length;
    return [
      { key: 'all' as StatusFilter, label: 'Toutes', count: all.length },
      { key: 'overdue' as StatusFilter, label: 'En retard', count: n('overdue') },
      { key: 'sent' as StatusFilter, label: 'Envoyées', count: n('sent') },
      { key: 'partial' as StatusFilter, label: 'Partielles', count: n('partial') },
      { key: 'paid' as StatusFilter, label: 'Payées', count: n('paid') },
    ];
  });
  protected readonly selected = computed(() => this.ops.invoiceStore.byId(this.selectedId()) ?? null);
  protected readonly payInvoice = computed(() => this.ops.invoiceStore.byId(this.payId()) ?? null);
  protected readonly kpi = computed(() => {
    const issued = this.all().filter((r) => r.status !== 'draft' && r.status !== 'cancelled');
    const billed = issued.reduce((n, r) => n + r.invoice.amountXof, 0);
    const collected = issued.reduce((n, r) => n + r.invoice.paidXof, 0);
    const open = issued.filter((r) => r.status !== 'paid');
    const overdue = issued.filter((r) => r.status === 'overdue');
    return {
      billed, collected, count: issued.length, collectRate: billed ? Math.round((collected / billed) * 100) : 0,
      receivables: open.reduce((n, r) => n + r.rest, 0), overdue: overdue.reduce((n, r) => n + r.rest, 0), overdueCount: overdue.length,
    };
  });

  constructor() {
    const sid = this.route.snapshot.queryParamMap.get('shipmentId');
    if (sid && this.canWrite()) { this.preset.set(sid); this.formOpen.set(true); }
  }

  protected newInvoice(): void { this.preset.set(''); this.formOpen.set(true); }
  protected open(row: InvoiceRow): void { this.selectedId.set(row.id); this.drawerOpen.set(true); }
  protected pay(inv: Invoice): void { this.payId.set(inv.id); this.payOpen.set(true); }
  protected remind(row: InvoiceRow): void { void this.dunning.remind(row.invoice.clientId, row.id); }

  protected exportCsv(): void {
    const rows = this.rows().map((r) => [r.invoice.number, r.clientName, r.shipmentRef, r.invoice.issuedAt, r.invoice.dueAt, r.invoice.amountXof, r.invoice.paidXof, r.rest, r.status]);
    downloadCsv('factures.csv', ['Facture', 'Client', 'Dossier', 'Émission', 'Échéance', 'Montant', 'Payé', 'Reste', 'Statut'], rows);
    this.toast.success('Export généré', `${rows.length} facture(s) exportée(s) au format CSV.`);
  }
}
