import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MODE_LABEL, OPERATION_TYPE_LABEL, OperationType, Priority, STATUS_LABEL, ShipmentStatus, TransportMode } from '../../../../core/models/operations.model';
import { AuditService, IdentityService } from '../../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../../core/services/auth.service';
import { OperationsService, todayIso } from '../../../../core/services/operations.service';
import { TenantContextService } from '../../../../core/services/tenant-context.service';
import { ConfirmService, ToastService } from '../../../../core/services/ui.service';
import { Column, NX_UI } from '../../../../shared/ui';
import { ALL_STATUSES, MODE_ICON, PRIORITY_OPTIONS, STATUS_COLOR, TYPE_TONE, canEditShipment } from '../../shared/shipment-meta';
import { RowMenu, RowMenuItem } from './row-menu';
import { ShipmentEditDrawer } from './shipment-edit-drawer';
import { ShipmentFilterPanel } from './shipment-filter-panel';
import { exportShipmentsCsv } from './shipments-export';
import {
  EMPTY_FILTERS, QUICK_VIEWS, QuickView, ShipmentFilters, ShipmentRow, activeFilterCount, matchesFilters, matchesView, searchHaystack,
} from './shipments-query';

const HEADINGS: Record<OperationType | 'all', { title: string; subtitle: string; slug: string }> = {
  all: { title: 'Dossiers de transit', subtitle: 'Tous vos dossiers import, export, transit et transport : suivez, filtrez et pilotez les échéances.', slug: 'tous' },
  import: { title: 'Importations', subtitle: 'Dossiers d’importation : arrivées, formalités douanières et livraisons.', slug: 'importations' },
  export: { title: 'Exportations', subtitle: 'Dossiers d’exportation : enlèvements, déclarations et embarquements.', slug: 'exportations' },
  transport: { title: 'Transport', subtitle: 'Opérations de transport et d’acheminement routier, ferroviaire, maritime et aérien.', slug: 'transport' },
  transit: { title: 'Transit', subtitle: 'Opérations de transit international.', slug: 'transit' },
};

/** Liste des dossiers (`/app/operations/shipments`, `imports`, `exports`, `transport`) — la route fournit le type préfiltré. */
@Component({
  selector: 'nx-shipments-list',
  imports: [...NX_UI, DatePipe, DecimalPipe, RouterLink, RowMenu, ShipmentFilterPanel, ShipmentEditDrawer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Operations" [title]="heading.title" [subtitle]="heading.subtitle">
        <button type="button" class="btn btn-secondary" (click)="exportCsv()"><nx-icon name="download" [size]="16" />Exporter CSV</button>
        @if (canWrite()) {
          <a routerLink="/app/operations/shipments/new" [queryParams]="lockedType ? { type: lockedType } : null" class="btn btn-primary"><nx-icon name="plus" [size]="16" />Nouveau dossier</a>
        }
      </nx-page-header>

      <div class="mb-3 flex flex-wrap items-center gap-2">
        <div class="flex flex-1 flex-wrap gap-1.5" role="tablist" aria-label="Vues rapides">
          @for (v of views; track v.key) {
            <button type="button" role="tab" class="chip" [class.active]="view() === v.key" [attr.aria-selected]="view() === v.key" (click)="view.set(v.key)">
              <nx-icon [name]="v.icon" [size]="14" />{{ v.label }}<span class="mono text-faint">{{ counts()[v.key] }}</span>
            </button>
          }
        </div>
        <button type="button" class="btn btn-secondary btn-sm" [class.!border-[var(--brand)]]="showFilters()" [attr.aria-expanded]="showFilters()" (click)="showFilters.set(!showFilters())">
          <nx-icon name="sliders-horizontal" [size]="15" />Filtres
          @if (filterCount() > 0) { <span class="grid size-[18px] place-items-center rounded-full bg-brand text-[10px] font-bold text-white">{{ filterCount() }}</span> }
        </button>
      </div>

      @if (showFilters()) {
        <nx-shipment-filters [(filters)]="filters" [agencies]="agencies()" [managers]="managers()" [typeLocked]="!!lockedType" [count]="filterCount()" (reset)="resetFilters()" />
      }

      <nx-table [columns]="columns" [rows]="filtered()" [loading]="ops.loading()" [clickable]="true" [searchText]="haystack" [pageSize]="10"
        searchPlaceholder="Rechercher : référence, client, marchandise, ville, conteneur, responsable…" emptyIcon="package-search" emptyTitle="Aucun dossier"
        emptyText="Aucun dossier ne correspond à votre recherche ou à vos filtres." (rowClick)="open($event)">
        <div empty class="flex gap-2">
          @if (filterCount() > 0 || view() !== 'all') { <button type="button" class="btn btn-secondary btn-sm" (click)="resetAll()"><nx-icon name="rotate-ccw" [size]="14" />Réinitialiser</button> }
          @if (canWrite()) { <a routerLink="/app/operations/shipments/new" class="btn btn-primary btn-sm"><nx-icon name="plus" [size]="14" />Nouveau dossier</a> }
        </div>

        <ng-template nxCell="reference" let-row>
          <div class="flex items-center gap-2">
            <span class="mono font-semibold text-ink">{{ row.s.reference }}</span>
            @if (row.s.priority === 'urgent' || row.s.priority === 'high') { <nx-icon name="flag" [size]="13" [class]="row.s.priority === 'urgent' ? 'text-danger' : 'text-warning'" /> }
            @if (row.s.archived) { <nx-badge>Archivé</nx-badge> }
          </div>
          <p class="mt-0.5 text-xs text-faint md:hidden">{{ row.typeLabel }} · {{ row.s.goods }}</p>
        </ng-template>
        <ng-template nxCell="client" let-row><p class="max-w-[200px] truncate font-medium text-ink">{{ row.clientName }}</p></ng-template>
        <ng-template nxCell="type" let-row>
          <div class="flex items-center gap-2.5">
            <nx-tone-icon [icon]="row.modeIcon" [tone]="row.typeTone" [size]="32" />
            <div class="leading-tight"><p class="text-[13px] font-semibold text-ink">{{ row.typeLabel }}</p><p class="text-xs text-muted">{{ row.modeLabel }}</p></div>
          </div>
        </ng-template>
        <ng-template nxCell="route" let-row>
          <div class="flex items-center gap-1.5 text-[13px]">
            <span class="font-semibold text-ink" [title]="row.s.origin.city + ', ' + row.s.origin.country">{{ row.s.origin.code }}</span>
            <nx-icon name="arrow-right" [size]="13" class="text-faint" />
            <span class="font-semibold text-ink" [title]="row.s.destination.city + ', ' + row.s.destination.country">{{ row.s.destination.code }}</span>
          </div>
          <p class="max-w-[170px] truncate text-xs text-muted">{{ row.s.origin.city }} → {{ row.s.destination.city }}</p>
        </ng-template>
        <ng-template nxCell="goods" let-row><p class="max-w-[220px] truncate text-ink" [title]="row.s.goods">{{ row.s.goods }}</p><p class="text-xs text-faint">{{ row.s.packages }} colis · {{ row.s.weightKg | number: '1.0-0' : 'fr-FR' }} kg</p></ng-template>
        <ng-template nxCell="manager" let-row>
          <div class="flex items-center gap-2"><nx-avatar [text]="row.managerInitials" [color]="row.managerColor" [size]="28" /><span class="max-w-[130px] truncate text-[13px] text-ink">{{ row.managerName }}</span></div>
        </ng-template>
        <ng-template nxCell="openedAt" let-row><span class="text-muted">{{ row.s.openedAt | date: 'dd MMM y' }}</span></ng-template>
        <ng-template nxCell="dueAt" let-row>
          <span [class]="row.late ? 'font-semibold text-danger' : 'text-ink'">{{ row.s.dueAt | date: 'dd MMM y' }}</span>
          @if (row.late) { <p class="text-[11px] font-medium text-danger">+{{ row.daysLate }} j de retard</p> }
        </ng-template>
        <ng-template nxCell="status" let-row><nx-status kind="shipment" [value]="row.s.status" [late]="row.late" /></ng-template>
        <ng-template nxCell="progress" let-row>
          <div class="flex w-28 items-center gap-2"><nx-progress class="flex-1" [value]="row.s.progress" [color]="row.late ? 'var(--danger)' : row.statusColor" /><span class="mono w-8 text-right text-xs text-muted">{{ row.s.progress }}%</span></div>
        </ng-template>
        <ng-template nxCell="actions" let-row><nx-row-menu [items]="menus().get(row.id)!" (picked)="onAction(row, $event)" /></ng-template>
      </nx-table>
    </div>

    <nx-shipment-edit-drawer [(open)]="editOpen" [shipment]="editing()" />
  `,
})
export class ShipmentsList {
  protected readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly identity = inject(IdentityService);
  private readonly tenantCtx = inject(TenantContextService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly audit = inject(AuditService);

  /** Type d'opération imposé par la route (importations, exportations, transport), sinon null. */
  protected readonly lockedType = (this.route.snapshot.data['type'] as OperationType | undefined) ?? null;
  protected readonly heading = HEADINGS[this.lockedType ?? 'all'];
  protected readonly views = QUICK_VIEWS;
  protected readonly haystack = searchHaystack;

  protected readonly view = signal<QuickView>('all');
  protected readonly filters = signal<ShipmentFilters>({ ...EMPTY_FILTERS });
  protected readonly showFilters = signal(false);
  protected readonly editOpen = signal(false);
  private readonly editingId = signal<string | null>(null);
  protected readonly editing = computed(() => this.ops.shipmentById(this.editingId()) ?? null);

  protected readonly canWrite = computed(() => this.auth.can('operations:write'));
  protected readonly filterCount = computed(() => activeFilterCount(this.filters(), !!this.lockedType));
  protected readonly agencies = computed(() => (this.tenantCtx.tenant()?.agencies ?? []).map((a) => ({ id: a.id, name: a.name })));
  protected readonly managers = computed(() => {
    const ids = new Set(this.ops.shipments().map((s) => s.managerId));
    return this.identity.staff().filter((u) => ids.has(u.id)).map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}` }));
  });

  protected readonly columns: Column<ShipmentRow>[] = [
    { key: 'reference', label: 'Référence', sortable: true, value: (r) => r.s.reference },
    { key: 'client', label: 'Client', sortable: true, value: (r) => r.clientName },
    { key: 'type', label: 'Type / mode', sortable: true, value: (r) => `${OPERATION_TYPE_LABEL[r.s.type]} ${MODE_LABEL[r.s.mode]}`, hideBelow: 'md' },
    { key: 'route', label: 'Origine → destination', value: (r) => `${r.s.origin.city} ${r.s.destination.city}`, hideBelow: 'lg' },
    { key: 'goods', label: 'Marchandise', value: (r) => r.s.goods, hideBelow: 'xl' },
    { key: 'manager', label: 'Responsable', sortable: true, value: (r) => r.managerName, hideBelow: 'lg' },
    { key: 'openedAt', label: 'Ouverture', sortable: true, value: (r) => r.s.openedAt, hideBelow: 'xl' },
    { key: 'dueAt', label: 'Échéance', sortable: true, value: (r) => r.s.dueAt, hideBelow: 'sm' },
    { key: 'status', label: 'Statut', sortable: true, value: (r) => STATUS_LABEL[r.s.status] },
    { key: 'progress', label: 'Progression', sortable: true, value: (r) => r.s.progress, hideBelow: 'xl' },
    { key: 'actions', label: '', align: 'right', width: '52px' },
  ];

  private readonly allRows = computed<ShipmentRow[]>(() => {
    const user = this.auth.user();
    const canWrite = this.auth.can('operations:write');
    const agencies = new Map((this.tenantCtx.tenant()?.agencies ?? []).map((a) => [a.id, a.name]));
    return this.ops.shipments().map((s) => {
      const manager = this.identity.byId(s.managerId);
      return {
        id: s.id, s, clientName: this.ops.clientName(s.clientId), managerName: this.identity.fullName(s.managerId), managerInitials: this.identity.initials(s.managerId),
        managerColor: manager?.avatarColor ?? 'var(--brand)', agencyName: agencies.get(s.agencyId) ?? '—', late: this.ops.isLate(s), daysLate: this.ops.daysLate(s),
        canEdit: canEditShipment(s, user, canWrite), typeLabel: OPERATION_TYPE_LABEL[s.type], modeLabel: MODE_LABEL[s.mode], modeIcon: MODE_ICON[s.mode],
        typeTone: TYPE_TONE[s.type], statusColor: STATUS_COLOR[s.status],
      };
    }).sort((a, b) => b.s.openedAt.localeCompare(a.s.openedAt) || b.s.reference.localeCompare(a.s.reference));
  });

  /** Lignes après filtres (sans la vue rapide) : base de calcul des compteurs. */
  private readonly base = computed(() => {
    const f = { ...this.filters(), type: this.lockedType ?? this.filters().type };
    return this.allRows().filter((r) => matchesFilters(r, f));
  });

  protected readonly counts = computed(() => {
    const uid = this.auth.user()?.id ?? '';
    const rows = this.base();
    return Object.fromEntries(QUICK_VIEWS.map((v) => [v.key, rows.filter((r) => matchesView(r, v.key, uid)).length])) as Record<QuickView, number>;
  });

  protected readonly filtered = computed(() => {
    const uid = this.auth.user()?.id ?? '';
    const view = this.view();
    return this.base().filter((r) => matchesView(r, view, uid));
  });

  protected readonly menus = computed(() => new Map(this.allRows().map((r) => [r.id, this.menuFor(r)])));

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((p) => this.applyParams(p));
  }

  /** Les liens de la vue d'ensemble (graphiques, KPI) arrivent ici avec des paramètres de filtre. */
  private applyParams(p: ParamMap): void {
    const pick = <T extends string>(key: string, allowed: readonly T[]): T | '' => { const v = p.get(key); return v && (allowed as readonly string[]).includes(v) ? (v as T) : ''; };
    const view = pick('view', QUICK_VIEWS.map((v) => v.key));
    const agency = p.get('agency') ?? '';
    this.view.set(view || 'all');
    this.filters.set({
      ...EMPTY_FILTERS,
      status: pick<ShipmentStatus>('status', ALL_STATUSES),
      type: pick<OperationType>('type', ['import', 'export', 'transport', 'transit']),
      mode: pick<TransportMode>('mode', ['sea', 'air', 'road', 'rail']),
      priority: pick<Priority>('priority', PRIORITY_OPTIONS.map((o) => o.value)),
      agencyId: this.agencies().some((a) => a.id === agency) ? agency : '',
      lateOnly: p.get('late') === '1',
    });
    if (this.filterCount() > 0) this.showFilters.set(true);
  }

  private menuFor(r: ShipmentRow): RowMenuItem[] {
    const items: RowMenuItem[] = [
      { key: 'open', label: 'Ouvrir le dossier', icon: 'eye' },
      { key: 'copy', label: 'Copier la référence', icon: 'copy' },
    ];
    if (r.canEdit) {
      items.splice(1, 0, { key: 'edit', label: 'Modifier', icon: 'pencil' });
      items.push(r.s.archived
        ? { key: 'restore', label: 'Restaurer', icon: 'archive-restore', separatorBefore: true }
        : { key: 'archive', label: 'Archiver', icon: 'archive', danger: true, separatorBefore: true });
    }
    return items;
  }

  protected open(row: ShipmentRow): void { void this.router.navigate(['/app/operations/shipments', row.id]); }

  protected resetFilters(): void { this.filters.set({ ...EMPTY_FILTERS }); }
  protected resetAll(): void { this.resetFilters(); this.view.set('all'); }

  protected async onAction(row: ShipmentRow, key: string): Promise<void> {
    switch (key) {
      case 'open': this.open(row); break;
      case 'edit': this.editingId.set(row.id); this.editOpen.set(true); break;
      case 'copy': {
        try { await navigator.clipboard.writeText(row.s.reference); this.toast.success('Référence copiée', row.s.reference); }
        catch { this.toast.info('Copie impossible', `Référence : ${row.s.reference}`); }
        break;
      }
      case 'archive': {
        const ok = await this.confirm.ask({
          title: 'Archiver ce dossier ?', tone: 'danger', confirmLabel: 'Archiver',
          message: `Le dossier ${row.s.reference} sera masqué des listes et des indicateurs. Vous pourrez le restaurer à tout moment depuis le filtre « Archivés ».`,
        });
        if (ok) { this.ops.archive(row.id, true); this.toast.success('Dossier archivé', row.s.reference); }
        break;
      }
      case 'restore': {
        const ok = await this.confirm.ask({ title: 'Restaurer ce dossier ?', confirmLabel: 'Restaurer', message: `Le dossier ${row.s.reference} réapparaîtra dans les listes et les indicateurs.` });
        if (ok) { this.ops.archive(row.id, false); this.toast.success('Dossier restauré', row.s.reference); }
        break;
      }
    }
  }

  protected exportCsv(): void {
    const rows = this.filtered();
    if (!rows.length) { this.toast.warning('Rien à exporter', 'Aucun dossier ne correspond aux filtres actuels.'); return; }
    const name = `dossiers-${this.heading.slug}-${todayIso()}.csv`;
    exportShipmentsCsv(rows, name);
    this.audit.log({ action: 'Export de données', resourceType: 'dossier', resourceId: 'export-csv', resourceLabel: this.heading.title, context: `${rows.length} dossier(s) exporté(s) — ${name}` });
    this.toast.success('Export CSV généré', `${rows.length} dossier(s) exporté(s) (filtres appliqués) — ${name}`);
  }
}
