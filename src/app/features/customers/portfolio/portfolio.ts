import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Client } from '../../../core/models/operations.model';
import { OperationsService, effectiveInvoiceStatus } from '../../../core/services/operations.service';
import { Column, NX_UI } from '../../../shared/ui';
import { CustomerService } from '../customers.service';

interface ClientRow extends Client {
  shipments: number;
  billedXof: number;
  dueXof: number;
  overdueXof: number;
  openQuotes: number;
}

/** Portefeuille clients : chiffre d'affaires, encours et retards de paiement, dérivés des dossiers et factures. */
@Component({
  selector: 'nx-portfolio',
  imports: [DatePipe, RouterLink, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <nx-stat label="Clients actifs" [value]="activeCount()" icon="users" tone="info" [hint]="rows().length + ' clients au total'" />
      <nx-stat label="Chiffre d'affaires facturé" [value]="totals().billed | xof: 'compact'" icon="receipt" tone="success" hint="Factures émises" />
      <nx-stat label="Créances clients" [value]="totals().due | xof: 'compact'" icon="wallet" tone="warning" hint="Reste à encaisser" />
      <nx-stat label="Dont en retard" [value]="totals().overdue | xof: 'compact'" icon="clock" [tone]="totals().overdue ? 'danger' : 'success'" hint="Échéances dépassées" />
    </div>

    <div class="mb-6 grid gap-6 xl:grid-cols-2">
      <article class="card card-pad">
        <h2 class="card-title">Top clients par chiffre d'affaires</h2>
        <p class="card-sub mb-3">Montants facturés (FCFA)</p>
        <nx-bar-chart [series]="topSeries()" [labels]="topLabels()" [height]="240" />
      </article>
      <article class="card card-pad">
        <h2 class="card-title">Créances par client</h2>
        <p class="card-sub mb-3">Reste à encaisser et part en retard</p>
        @if (receivables().length) {
          <ul class="space-y-3">
            @for (r of receivables(); track r.clientId) {
              <li>
                <div class="mb-1 flex items-center justify-between gap-3 text-[13px]"><span class="truncate font-semibold text-ink">{{ r.name }}</span><span class="mono text-muted">{{ r.dueXof | xof: 'compact' }}@if (r.overdueXof) { <b class="ml-1.5 text-danger">dont {{ r.overdueXof | xof: 'compact' }} en retard</b> }</span></div>
                <nx-progress [value]="(r.dueXof / maxDue()) * 100" [color]="r.overdueXof ? 'var(--danger)' : 'var(--brand)'" />
              </li>
            }
          </ul>
        } @else { <nx-empty icon="circle-check" title="Aucune créance ouverte" text="Toutes les factures sont réglées." /> }
      </article>
    </div>

    <nx-table [columns]="columns" [rows]="rows()" [loading]="ops.loading()" [clickable]="true" (rowClick)="selectedId.set($event.id)" searchPlaceholder="Rechercher un client…"
      emptyIcon="users" emptyTitle="Aucun client">
      <ng-template nxCell="name" let-row><b class="text-[13.5px] text-ink">{{ $any(row).name }}</b><span class="block text-xs text-muted">{{ $any(row).sector }}</span></ng-template>
      <ng-template nxCell="status" let-row><nx-status kind="client" [value]="$any(row).status" /></ng-template>
      <ng-template nxCell="billed" let-row><span class="mono text-ink">{{ $any(row).billedXof | xof: 'compact' }}</span></ng-template>
      <ng-template nxCell="due" let-row><span class="mono text-ink">{{ $any(row).dueXof | xof: 'compact' }}</span></ng-template>
      <ng-template nxCell="overdue" let-row><span class="mono" [class]="$any(row).overdueXof ? 'font-semibold text-danger' : 'text-faint'">{{ $any(row).overdueXof ? ($any(row).overdueXof | xof: 'compact') : '—' }}</span></ng-template>
    </nx-table>

    <nx-drawer [open]="!!selected()" (openChange)="!$event && selectedId.set(null)" [title]="selected()?.name ?? ''" [subtitle]="selected()?.sector ?? ''" [width]="520">
      @if (selected(); as c) {
        <div class="space-y-5">
          <div class="flex flex-wrap items-center gap-2"><nx-status kind="client" [value]="c.status" /><span class="text-xs text-muted">Client depuis le {{ c.since | date: 'dd MMM y' }}</span></div>
          <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
            <div><dt class="text-xs text-muted">Contact</dt><dd class="font-semibold text-ink">{{ c.contactName }}</dd></div>
            <div><dt class="text-xs text-muted">Localisation</dt><dd class="font-semibold text-ink">{{ c.city }}, {{ c.country }}</dd></div>
            <div><dt class="text-xs text-muted">E-mail</dt><dd class="truncate font-semibold text-ink">{{ c.email }}</dd></div>
            <div><dt class="text-xs text-muted">Téléphone</dt><dd class="font-semibold text-ink">{{ c.phone }}</dd></div>
            <div><dt class="text-xs text-muted">Délai de paiement</dt><dd class="font-semibold text-ink">{{ c.paymentTermsDays }} jours</dd></div>
            <div><dt class="text-xs text-muted">Plafond de crédit</dt><dd class="font-semibold text-ink">{{ c.creditLimitXof | xof }}</dd></div>
          </dl>
          @if (selectedRow(); as r) {
            <div>
              <div class="mb-1 flex justify-between text-xs"><span class="text-muted">Encours / plafond</span><b [class]="creditUse(r) > 90 ? 'text-danger' : 'text-ink'">{{ creditUse(r) }} %</b></div>
              <nx-progress [value]="creditUse(r)" [color]="creditUse(r) > 90 ? 'var(--danger)' : 'var(--brand)'" />
              <p class="mt-1.5 text-xs text-muted">{{ r.dueXof | xof }} à encaisser · {{ r.shipments }} dossier(s) · {{ r.openQuotes }} devis ouvert(s)</p>
            </div>
          }
          <div>
            <h3 class="mb-2 text-[13px] font-semibold text-ink">Derniers dossiers</h3>
            <ul class="divide-y divide-line rounded-xl border border-line">
              @for (s of lastShipments(); track s.id) {
                <li><a [routerLink]="['/app/operations/shipments', s.id]" class="flex items-center gap-3 px-3.5 py-2.5 hover:bg-surface-2"><span class="min-w-0 flex-1"><b class="mono block text-[13px] text-ink">{{ s.reference }}</b><span class="block truncate text-xs text-muted">{{ s.origin.city }} → {{ s.destination.city }}</span></span><nx-status kind="shipment" [value]="s.status" /></a></li>
              } @empty { <li class="px-3.5 py-3 text-xs text-muted">Aucun dossier pour ce client.</li> }
            </ul>
          </div>
        </div>
      }
    </nx-drawer>
  `,
})
export class Portfolio {
  protected readonly ops = inject(OperationsService);
  private readonly customers = inject(CustomerService);

  protected readonly selectedId = signal<string | null>(null);

  protected readonly rows = computed<ClientRow[]>(() => {
    const invoices = this.ops.invoices().filter((i) => i.status !== 'draft' && i.status !== 'cancelled');
    const shipments = this.ops.liveShipments();
    const quotes = this.customers.quotes().filter((q) => ['new', 'in_progress', 'sent'].includes(q.status));
    return this.ops.clients().map((c) => {
      const mine = invoices.filter((i) => i.clientId === c.id);
      return {
        ...c,
        shipments: shipments.filter((s) => s.clientId === c.id).length,
        billedXof: mine.reduce((n, i) => n + i.amountXof, 0),
        dueXof: mine.reduce((n, i) => n + (i.amountXof - i.paidXof), 0),
        overdueXof: mine.filter((i) => effectiveInvoiceStatus(i) === 'overdue').reduce((n, i) => n + (i.amountXof - i.paidXof), 0),
        openQuotes: quotes.filter((q) => q.clientId === c.id).length,
      };
    }).sort((a, b) => b.billedXof - a.billedXof);
  });

  protected readonly receivables = computed(() => this.ops.receivablesByClient().slice(0, 6));
  protected readonly maxDue = computed(() => Math.max(1, ...this.receivables().map((r) => r.dueXof)));
  protected readonly activeCount = computed(() => this.rows().filter((r) => r.status === 'active').length);
  protected readonly totals = computed(() => ({
    billed: this.rows().reduce((n, r) => n + r.billedXof, 0),
    due: this.rows().reduce((n, r) => n + r.dueXof, 0),
    overdue: this.rows().reduce((n, r) => n + r.overdueXof, 0),
  }));

  private readonly top = computed(() => this.rows().slice(0, 8));
  protected readonly topLabels = computed(() => this.top().map((r) => (r.name.length > 14 ? `${r.name.slice(0, 13)}…` : r.name)));
  protected readonly topSeries = computed(() => [{ name: 'Facturé', color: 'var(--brand)', data: this.top().map((r) => r.billedXof) }]);

  protected readonly selected = computed(() => this.ops.clientById(this.selectedId()));
  protected readonly selectedRow = computed(() => this.rows().find((r) => r.id === this.selectedId()));
  protected readonly lastShipments = computed(() => this.ops.liveShipments().filter((s) => s.clientId === this.selectedId()).sort((a, b) => b.openedAt.localeCompare(a.openedAt)).slice(0, 5));

  protected readonly columns: Column<ClientRow>[] = [
    { key: 'name', label: 'Client', value: (r) => `${r.name} ${r.sector}`, sortable: true },
    { key: 'status', label: 'Statut', value: (r) => r.status, hideBelow: 'sm' },
    { key: 'shipments', label: 'Dossiers', value: (r) => r.shipments, sortable: true, align: 'right', hideBelow: 'md' },
    { key: 'billed', label: 'Facturé', value: (r) => r.billedXof, sortable: true, align: 'right' },
    { key: 'due', label: 'À encaisser', value: (r) => r.dueXof, sortable: true, align: 'right', hideBelow: 'sm' },
    { key: 'overdue', label: 'En retard', value: (r) => r.overdueXof, sortable: true, align: 'right', hideBelow: 'lg' },
  ];

  protected creditUse(r: ClientRow): number { return r.creditLimitXof ? Math.min(999, Math.round((r.dueXof / r.creditLimitXof) * 100)) : 0; }
}
