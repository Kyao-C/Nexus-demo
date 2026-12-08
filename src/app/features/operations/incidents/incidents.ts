import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Incident } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { OperationsService } from '../../../core/services/operations.service';
import { ConfirmService, ToastService } from '../../../core/services/ui.service';
import { Column, NX_UI } from '../../../shared/ui';
import { downloadCsv } from '../common/ops-utils';
import { FLOW, IncidentDrawer, NEXT } from './incident-drawer';
import { INCIDENT_CATEGORIES, IncidentForm, SEVERITIES } from './incident-form';
import { IncidentKanban, IncidentRow } from './incident-kanban';

type View = 'list' | 'kanban';
type StatusFilter = 'all' | Incident['status'];

@Component({
  selector: 'nx-incidents-page',
  imports: [...NX_UI, DatePipe, IncidentDrawer, IncidentForm, IncidentKanban],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Incidents" subtitle="Retards, avaries, litiges et blocages douaniers : signalement, analyse et résolution.">
        <div class="inline-flex rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="Mode d’affichage">
          <button type="button" class="btn btn-sm" [class.btn-soft]="view() === 'list'" [class.btn-ghost]="view() !== 'list'" (click)="view.set('list')"><nx-icon name="list" [size]="15" />Liste</button>
          <button type="button" class="btn btn-sm" [class.btn-soft]="view() === 'kanban'" [class.btn-ghost]="view() !== 'kanban'" (click)="view.set('kanban')"><nx-icon name="layout-dashboard" [size]="15" />Kanban</button>
        </div>
        <button type="button" class="btn btn-secondary" (click)="exportCsv()"><nx-icon name="download" [size]="16" />Exporter</button>
        @if (canWrite()) { <button type="button" class="btn btn-primary" (click)="create()"><nx-icon name="siren" [size]="16" />Signaler un incident</button> }
      </nx-page-header>

      <div class="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <nx-stat label="Ouverts" [value]="kpi().open" icon="triangle-alert" tone="danger" hint="À prendre en charge" />
        <nx-stat label="En analyse" [value]="kpi().investigating" icon="search" tone="warning" hint="Traitement en cours" />
        <nx-stat label="Critiques actifs" [value]="kpi().critical" icon="siren" tone="danger" hint="Gravité élevée ou critique" />
        <nx-stat label="Résolus ce mois" [value]="kpi().resolved" icon="circle-check" tone="success" hint="Résolus ou clôturés" />
      </div>

      <div class="mb-4 flex flex-wrap items-center gap-2">
        @for (f of filters(); track f.key) { <button type="button" class="chip" [class.active]="status() === f.key" (click)="status.set(f.key)">{{ f.label }} <span class="text-faint">{{ f.count }}</span></button> }
        <select class="select select-sm !w-auto" [value]="severity()" (change)="severity.set($any($event.target).value)" aria-label="Gravité">
          <option value="all">Toutes gravités</option>@for (s of severities; track s.key) { <option [value]="s.key">{{ s.label }}</option> }
        </select>
        <select class="select select-sm !w-auto" [value]="category()" (change)="category.set($any($event.target).value)" aria-label="Catégorie">
          <option value="all">Toutes catégories</option>@for (c of categories; track c) { <option [value]="c">{{ c }}</option> }
        </select>
        @if (hasFilters()) { <button type="button" class="btn btn-ghost btn-sm" (click)="reset()"><nx-icon name="x" [size]="14" />Réinitialiser</button> }
      </div>

      @if (view() === 'list') {
        <nx-table [columns]="columns" [rows]="rows()" [loading]="ops.loading()" [clickable]="true" [searchText]="searchText" searchPlaceholder="Rechercher un incident, un dossier…" emptyIcon="shield-check" emptyTitle="Aucun incident" emptyText="Aucun incident ne correspond à vos filtres." (rowClick)="open($event)">
          <ng-template nxCell="title" let-row>
            <p class="max-w-80 truncate font-semibold text-ink">{{ row.incident.title }}</p>
            <p class="text-xs capitalize text-muted">{{ row.incident.category }}</p>
          </ng-template>
          <ng-template nxCell="shipment" let-row><span class="mono text-[12.5px] text-ink">{{ row.shipmentRef }}</span></ng-template>
          <ng-template nxCell="severity" let-row><nx-status kind="severity" [value]="row.incident.severity" /></ng-template>
          <ng-template nxCell="reporter" let-row><span class="text-muted">{{ identity.fullName(row.incident.reportedBy) }}</span></ng-template>
          <ng-template nxCell="date" let-row><span class="text-muted">{{ row.incident.reportedAt | date: 'dd MMM y' }}</span></ng-template>
          <ng-template nxCell="status" let-row><nx-status kind="incident" [value]="row.incident.status" /></ng-template>
          <ng-template nxCell="actions" let-row>
            @if (canWrite() && nextLabel(row.incident.status); as label) {
              <button type="button" class="btn btn-ghost btn-sm" (click)="$event.stopPropagation(); advance(row)">{{ label }}</button>
            }
          </ng-template>
          <div empty>@if (canWrite()) { <button type="button" class="btn btn-primary btn-sm" (click)="create()"><nx-icon name="siren" [size]="14" />Signaler un incident</button> }</div>
        </nx-table>
      } @else {
        <nx-incident-kanban [rows]="rows()" [canWrite]="canWrite()" (openRow)="open($event)" (advance)="advance($event)" />
      }
    </div>

    <nx-incident-drawer [(open)]="drawerOpen" [incident]="selected()" />
    <nx-incident-form [(open)]="formOpen" [(presetShipmentId)]="preset" />
  `,
})
export class IncidentsPage {
  protected readonly ops = inject(OperationsService);
  protected readonly identity = inject(IdentityService);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);

  protected readonly severities = SEVERITIES;
  protected readonly categories = INCIDENT_CATEGORIES;
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));

  protected readonly view = signal<View>('list');
  protected readonly status = signal<StatusFilter>('all');
  protected readonly severity = signal('all');
  protected readonly category = signal('all');
  protected readonly drawerOpen = signal(false);
  protected readonly formOpen = signal(false);
  protected readonly preset = signal('');
  protected readonly selectedId = signal<string | null>(null);

  protected readonly columns: Column<IncidentRow>[] = [
    { key: 'title', label: 'Incident', sortable: true, value: (r) => r.incident.title },
    { key: 'shipment', label: 'Dossier', sortable: true, value: (r) => r.shipmentRef, hideBelow: 'md' },
    { key: 'severity', label: 'Gravité', sortable: true, value: (r) => SEVERITIES.findIndex((s) => s.key === r.incident.severity) },
    { key: 'reporter', label: 'Signalé par', value: (r) => this.identity.fullName(r.incident.reportedBy), hideBelow: 'lg' },
    { key: 'date', label: 'Date', sortable: true, value: (r) => r.incident.reportedAt, hideBelow: 'sm' },
    { key: 'status', label: 'Statut', sortable: true, value: (r) => r.incident.status },
    { key: 'actions', label: '', align: 'right' },
  ];
  protected readonly searchText = (r: IncidentRow): string => `${r.shipmentRef} ${r.incident.description}`;

  private readonly all = computed<IncidentRow[]>(() =>
    this.ops.incidents().map((incident) => ({ id: incident.id, incident, shipmentRef: this.ops.shipmentById(incident.shipmentId)?.reference ?? 'Général' }))
      .sort((a, b) => b.incident.reportedAt.localeCompare(a.incident.reportedAt)),
  );
  protected readonly rows = computed(() => this.all().filter((r) =>
    (this.status() === 'all' || r.incident.status === this.status()) && (this.severity() === 'all' || r.incident.severity === this.severity()) && (this.category() === 'all' || r.incident.category === this.category())));
  protected readonly hasFilters = computed(() => this.status() !== 'all' || this.severity() !== 'all' || this.category() !== 'all');
  protected readonly selected = computed(() => this.ops.incidents().find((i) => i.id === this.selectedId()) ?? null);
  protected readonly filters = computed(() => {
    const all = this.all();
    return [{ key: 'all' as StatusFilter, label: 'Tous', count: all.length }, ...FLOW.map((f) => ({ key: f.key as StatusFilter, label: f.label, count: all.filter((r) => r.incident.status === f.key).length }))];
  });
  protected readonly kpi = computed(() => {
    const list = this.ops.incidents();
    const month = new Date().toISOString().slice(0, 7);
    return {
      open: list.filter((i) => i.status === 'open').length,
      investigating: list.filter((i) => i.status === 'investigating').length,
      critical: list.filter((i) => (i.severity === 'critical' || i.severity === 'high') && (i.status === 'open' || i.status === 'investigating')).length,
      resolved: list.filter((i) => (i.status === 'resolved' || i.status === 'closed') && (i.resolvedAt ?? i.reportedAt).startsWith(month)).length,
    };
  });

  constructor() {
    const q = this.route.snapshot.queryParamMap;
    const sid = q.get('shipmentId');
    if (sid && this.canWrite()) { this.preset.set(sid); this.formOpen.set(true); }
    const id = q.get('id');
    if (id) { this.selectedId.set(id); this.drawerOpen.set(true); }
  }

  protected nextLabel(status: Incident['status']): string | null { return NEXT[status]?.label ?? null; }
  protected create(): void { this.preset.set(''); this.formOpen.set(true); }
  protected open(row: IncidentRow): void { this.selectedId.set(row.id); this.drawerOpen.set(true); }
  protected reset(): void { this.status.set('all'); this.severity.set('all'); this.category.set('all'); }

  protected async advance(row: IncidentRow): Promise<void> {
    const n = NEXT[row.incident.status];
    if (!n) return;
    const ok = await this.confirm.ask({ title: `${n.label} ?`, message: `${row.incident.title} — ${n.message}`, confirmLabel: 'Confirmer' });
    if (!ok) return;
    this.ops.setIncidentStatus(row.id, n.to);
    this.toast.success('Statut mis à jour', `${row.incident.title} → ${FLOW.find((f) => f.key === n.to)!.label}`);
  }

  protected exportCsv(): void {
    const rows = this.rows().map((r) => [r.incident.title, r.shipmentRef, r.incident.category, r.incident.severity, r.incident.status, r.incident.reportedAt.slice(0, 10), this.identity.fullName(r.incident.reportedBy)]);
    downloadCsv('incidents.csv', ['Incident', 'Dossier', 'Catégorie', 'Gravité', 'Statut', 'Date', 'Signalé par'], rows);
    this.toast.success('Export généré', `${rows.length} incident(s) exporté(s) au format CSV.`);
  }
}
