import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Client } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { OperationsService } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { downloadCsv } from '../common/ops-utils';
import { ClientDrawer } from './client-drawer';
import { ClientFinance, clientFinance } from './client-finance';
import { ClientForm } from './client-form';

interface ClientRow { id: string; client: Client; fin: ClientFinance; shipments: number }
type StatusFilter = 'all' | Client['status'];

@Component({
  selector: 'nx-clients-page',
  imports: [...NX_UI, ClientDrawer, ClientForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Clients" subtitle="Portefeuille clients, conditions de règlement et encours calculés à partir des factures.">
        <button type="button" class="btn btn-secondary" (click)="exportCsv()"><nx-icon name="download" [size]="16" />Exporter</button>
        @if (canWrite()) { <button type="button" class="btn btn-primary" (click)="create()"><nx-icon name="plus" [size]="16" />Nouveau client</button> }
      </nx-page-header>

      <div class="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <nx-stat label="Clients actifs" [value]="kpi().active" icon="users" tone="info" [hint]="kpi().prospects + ' prospect(s)'" />
        <nx-stat label="Encours clients" [value]="kpi().outstanding | xof: 'compact'" icon="wallet" tone="cyan" hint="Factures non soldées" />
        <nx-stat label="Impayés échus" [value]="kpi().overdue | xof: 'compact'" icon="triangle-alert" tone="danger" [hint]="kpi().overdueClients + ' client(s) concerné(s)'" />
        <nx-stat label="Dossiers par client" [value]="kpi().avgShipments" icon="package" tone="success" hint="Moyenne sur le portefeuille" />
      </div>

      <nx-table [columns]="columns" [rows]="rows()" [loading]="ops.loading()" [clickable]="true" searchPlaceholder="Rechercher un client, un contact, une ville…" emptyIcon="users" emptyTitle="Aucun client" emptyText="Aucun client ne correspond à vos critères." (rowClick)="open($event)">
        <div toolbar class="flex flex-wrap gap-1.5">
          @for (f of filters(); track f.key) { <button type="button" class="chip" [class.active]="status() === f.key" (click)="status.set(f.key)">{{ f.label }} <span class="text-faint">{{ f.count }}</span></button> }
        </div>
        <ng-template nxCell="name" let-row>
          <div class="flex items-center gap-3">
            <nx-avatar [text]="initials(row.client.name)" color="var(--brand)" [size]="34" />
            <div class="min-w-0"><p class="truncate font-semibold text-ink">{{ row.client.name }}</p><p class="truncate text-xs text-muted">{{ row.client.sector }}</p></div>
          </div>
        </ng-template>
        <ng-template nxCell="contact" let-row><p class="truncate text-ink">{{ row.client.contactName }}</p><p class="truncate text-xs text-muted">{{ row.client.email }}</p></ng-template>
        <ng-template nxCell="terms" let-row><span class="text-muted">{{ row.client.paymentTermsDays === 0 ? 'Comptant' : row.client.paymentTermsDays + ' j' }}</span></ng-template>
        <ng-template nxCell="outstanding" let-row><span class="mono font-medium text-ink">{{ row.fin.outstandingXof | xof: 'compact' }}</span></ng-template>
        <ng-template nxCell="overdue" let-row><span class="mono font-semibold" [class]="row.fin.overdueXof ? 'text-danger' : 'text-faint'">{{ row.fin.overdueXof ? (row.fin.overdueXof | xof: 'compact') : '—' }}</span></ng-template>
        <ng-template nxCell="status" let-row><nx-status kind="client" [value]="row.client.status" /></ng-template>
        <div empty>@if (canWrite()) { <button type="button" class="btn btn-primary btn-sm" (click)="create()"><nx-icon name="plus" [size]="14" />Nouveau client</button> }</div>
      </nx-table>
    </div>

    <nx-client-drawer [(open)]="drawerOpen" [client]="selected()" (edit)="edit($event)" />
    <nx-client-form [(open)]="formOpen" [client]="editing()" (saved)="onSaved($event)" />
  `,
})
export class ClientsPage {
  protected readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  protected readonly status = signal<StatusFilter>('all');
  protected readonly drawerOpen = signal(false);
  protected readonly formOpen = signal(false);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly editing = signal<Client | null>(null);
  protected readonly canWrite = computed(() => this.auth.can('customers:write'));

  protected readonly columns: Column<ClientRow>[] = [
    { key: 'name', label: 'Client', sortable: true, value: (r) => r.client.name },
    { key: 'contact', label: 'Contact', value: (r) => r.client.contactName + ' ' + r.client.email, hideBelow: 'md' },
    { key: 'city', label: 'Ville', sortable: true, value: (r) => r.client.city, hideBelow: 'lg' },
    { key: 'terms', label: 'Paiement', sortable: true, value: (r) => r.client.paymentTermsDays, hideBelow: 'lg' },
    { key: 'outstanding', label: 'Encours', sortable: true, align: 'right', value: (r) => r.fin.outstandingXof },
    { key: 'overdue', label: 'Impayés', sortable: true, align: 'right', value: (r) => r.fin.overdueXof, hideBelow: 'sm' },
    { key: 'shipments', label: 'Dossiers', sortable: true, align: 'center', value: (r) => r.shipments, hideBelow: 'md' },
    { key: 'status', label: 'Statut', value: (r) => r.client.status },
  ];

  private readonly all = computed<ClientRow[]>(() => {
    const invoices = this.ops.invoices();
    const counts = new Map<string, number>();
    for (const s of this.ops.shipments()) counts.set(s.clientId, (counts.get(s.clientId) ?? 0) + 1);
    return this.ops.clients().map((client) => ({ id: client.id, client, fin: clientFinance(invoices, client.id), shipments: counts.get(client.id) ?? 0 }));
  });

  protected readonly rows = computed(() => this.all().filter((r) => this.status() === 'all' || r.client.status === this.status()));
  protected readonly filters = computed(() => {
    const all = this.all();
    const n = (s: Client['status']): number => all.filter((r) => r.client.status === s).length;
    return [
      { key: 'all' as StatusFilter, label: 'Tous', count: all.length },
      { key: 'active' as StatusFilter, label: 'Actifs', count: n('active') },
      { key: 'prospect' as StatusFilter, label: 'Prospects', count: n('prospect') },
      { key: 'inactive' as StatusFilter, label: 'Inactifs', count: n('inactive') },
    ];
  });
  protected readonly selected = computed(() => this.ops.clientById(this.selectedId()) ?? null);
  protected readonly kpi = computed(() => {
    const all = this.all();
    const total = all.reduce((n, r) => n + r.shipments, 0);
    return {
      active: all.filter((r) => r.client.status === 'active').length,
      prospects: all.filter((r) => r.client.status === 'prospect').length,
      outstanding: all.reduce((n, r) => n + r.fin.outstandingXof, 0),
      overdue: all.reduce((n, r) => n + r.fin.overdueXof, 0),
      overdueClients: all.filter((r) => r.fin.overdueXof > 0).length,
      avgShipments: all.length ? Math.round((total / all.length) * 10) / 10 : 0,
    };
  });

  protected initials(name: string): string { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase(); }

  protected open(row: ClientRow): void { this.selectedId.set(row.id); this.drawerOpen.set(true); }
  protected create(): void { this.editing.set(null); this.formOpen.set(true); }
  protected edit(c: Client): void { this.drawerOpen.set(false); this.editing.set(c); this.formOpen.set(true); }
  protected onSaved(c: Client): void { this.selectedId.set(c.id); }

  protected exportCsv(): void {
    const rows = this.rows().map((r) => [r.client.name, r.client.sector, r.client.contactName, r.client.email, r.client.city, r.client.paymentTermsDays, r.fin.outstandingXof, r.fin.overdueXof, r.shipments, r.client.status]);
    downloadCsv('clients.csv', ['Client', 'Secteur', 'Contact', 'E-mail', 'Ville', 'Délai paiement (j)', 'Encours', 'Impayés', 'Dossiers', 'Statut'], rows);
    this.toast.success('Export généré', `${rows.length} client(s) exporté(s) au format CSV.`);
  }
}
