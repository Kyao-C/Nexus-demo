import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MODE_LABEL, Shipment, ShipmentStatus, STATUS_LABEL, TransportMode } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { ACTIVE_STATUSES, OperationsService } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { MapMarker, MapRoute, NX_UI, Tone } from '../../../shared/ui';
import { MODE_ICON, downloadCsv } from '../common/ops-utils';
import { TrackingEventModal } from './tracking-event-modal';
import { TrackingList } from './tracking-list';
import { TrackingLive } from './tracking-live';
import { etaText, trackInfo } from './tracking.util';

type ModeFilter = 'all' | TransportMode;

/** Suivi des expéditions : liste des dossiers actifs, carte et panneau « Transit en direct ». */
@Component({
  selector: 'nx-tracking-page',
  imports: [...NX_UI, RouterLink, TrackingList, TrackingLive, TrackingEventModal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Suivi des expéditions" subtitle="Positions et horaires estimés des dossiers en cours — simulation déterministe, sans GPS réel.">
        <button type="button" class="btn btn-secondary" (click)="exportCsv()"><nx-icon name="download" [size]="16" />Exporter</button>
        @if (canWrite()) { <a class="btn btn-primary" routerLink="/app/operations/shipments/new"><nx-icon name="plus" [size]="16" />Nouveau dossier</a> }
      </nx-page-header>

      @if (ops.loading()) {
        <div class="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)]"><nx-skeleton variant="block" [height]="560" /><nx-skeleton variant="block" [height]="560" /></div>
      } @else {
        <div class="grid items-start gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
          <section class="card flex flex-col overflow-hidden lg:max-h-[calc(100dvh-170px)]">
            <div class="space-y-3 border-b border-line p-4">
              <div class="flex items-center justify-between"><h2 class="card-title">Expéditions en cours</h2><span class="badge badge-info badge-plain">{{ filtered().length }}</span></div>
              <label class="relative block">
                <nx-icon name="search" [size]="16" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
                <input class="input input-sm !pl-9" type="search" placeholder="Référence, client, ville, marchandise…" [value]="query()" (input)="query.set($any($event.target).value)" />
              </label>
              <div class="flex flex-wrap gap-1.5">
                @for (m of modeChips(); track m.key) {
                  <button type="button" class="chip" [class.active]="mode() === m.key" (click)="mode.set(m.key)">@if (m.icon) { <nx-icon [name]="m.icon" [size]="13" /> }{{ m.label }} <span class="text-faint">{{ m.count }}</span></button>
                }
              </div>
              <select class="select select-sm" [value]="status()" (change)="status.set($any($event.target).value)" aria-label="Filtrer par statut">
                <option value="all">Tous les statuts</option>
                @for (st of statuses; track st) { <option [value]="st">{{ statusLabel[st] }}</option> }
              </select>
            </div>
            <div class="min-h-0 flex-1 overflow-y-auto p-3">
              <nx-tracking-list [shipments]="filtered()" [selectedId]="selected()?.id ?? null" (select)="selectedId.set($event)" />
            </div>
          </section>

          <div class="min-w-0 space-y-5">
            <section class="card relative overflow-hidden">
              <nx-map [height]="mapHeight" [markers]="markers()" [routes]="routes()" [selectedId]="selected()?.id ?? null" (markerClick)="onMarker($event)" />
              <div class="pointer-events-none absolute top-3 left-3">
                <span class="rounded-lg border border-line bg-surface/95 px-2.5 py-1.5 text-xs font-semibold text-ink shadow-card backdrop-blur">{{ filtered().length }} expédition(s) sur la carte</span>
              </div>
              <div class="absolute top-3 right-3">
                <button type="button" class="btn btn-secondary btn-sm shadow-card" [disabled]="!selected()" (click)="focus.set(!focus())">
                  <nx-icon [name]="focus() ? 'layers' : 'crosshair'" [size]="14" />{{ focus() ? 'Tout afficher' : 'Cibler la sélection' }}
                </button>
              </div>
            </section>

            @if (selected(); as s) {
              <nx-tracking-live [shipment]="s" [canWrite]="canWrite()" (addEvent)="eventOpen.set(true)" />
            } @else {
              <section class="card"><nx-empty icon="route" title="Aucune expédition sélectionnée" text="Aucun dossier actif ne correspond aux filtres. Élargissez la recherche." /></section>
            }
          </div>
        </div>
      }
    </div>
    <nx-tracking-event-modal [(open)]="eventOpen" [shipment]="selected()" />
  `,
})
export class TrackingPage {
  protected readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.queryParamMap);

  protected readonly mapHeight = 380;
  protected readonly statuses = ACTIVE_STATUSES;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));

  protected readonly query = signal('');
  protected readonly mode = signal<ModeFilter>('all');
  protected readonly status = signal<'all' | ShipmentStatus>('all');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly focus = signal(false);
  protected readonly eventOpen = signal(false);

  private readonly active = computed(() => this.ops.liveShipments().filter((s) => ACTIVE_STATUSES.includes(s.status)));

  protected readonly modeChips = computed(() => {
    const list = this.active();
    const count = (m: TransportMode): number => list.filter((s) => s.mode === m).length;
    return [
      { key: 'all' as ModeFilter, label: 'Tous', icon: '', count: list.length },
      ...(['sea', 'air', 'road', 'rail'] as TransportMode[]).filter((m) => count(m) > 0).map((m) => ({ key: m as ModeFilter, label: MODE_LABEL[m], icon: MODE_ICON[m], count: count(m) })),
    ];
  });

  protected readonly filtered = computed<Shipment[]>(() => {
    const q = this.query().trim().toLowerCase();
    const mode = this.mode();
    const st = this.status();
    return this.active()
      .filter((s) => (mode === 'all' || s.mode === mode) && (st === 'all' || s.status === st))
      .filter((s) => !q || [s.reference, this.ops.clientName(s.clientId), s.origin.city, s.destination.city, s.origin.code, s.destination.code, s.goods, s.carrier].join(' ').toLowerCase().includes(q))
      .sort((a, b) => a.eta.localeCompare(b.eta));
  });

  protected readonly selected = computed<Shipment | undefined>(() => {
    const list = this.filtered();
    return list.find((s) => s.id === this.selectedId()) ?? list[0];
  });

  protected readonly routes = computed<MapRoute[]>(() => {
    const sel = this.selected();
    const list = this.focus() && sel ? [sel] : this.filtered();
    return list.map((s) => ({
      id: s.id, from: [s.origin.lat, s.origin.lng], to: [s.destination.lat, s.destination.lng], progress: trackInfo(s).geo,
      highlighted: s.id === sel?.id, color: s.id === sel?.id ? 'var(--brand)' : 'var(--faint)',
    }));
  });

  protected readonly markers = computed<MapMarker[]>(() => {
    const sel = this.selected();
    const list = this.focus() && sel ? [sel] : this.filtered();
    const out: MapMarker[] = list.map((s) => {
      const info = trackInfo(s);
      const tone: Tone = this.ops.isLate(s) ? 'danger' : s.status === 'customs' ? 'warning' : s.id === sel?.id ? 'info' : 'neutral';
      return { id: s.id, lat: info.position[0], lng: info.position[1], icon: MODE_ICON[s.mode], tone, label: `${s.reference} — ${etaText(info).text}` };
    });
    if (sel) {
      out.push({ id: 'end:o', lat: sel.origin.lat, lng: sel.origin.lng, icon: 'map-pin', tone: 'success', label: `${sel.origin.city} (départ)` });
      out.push({ id: 'end:d', lat: sel.destination.lat, lng: sel.destination.lng, icon: 'flag', tone: 'warning', label: `${sel.destination.city} (arrivée)` });
    }
    return out;
  });

  constructor() {
    effect(() => {
      const id = this.params()?.get('id');
      if (id) untracked(() => this.selectedId.set(id));
    });
  }

  protected onMarker(id: string): void {
    if (this.ops.shipmentById(id)) this.selectedId.set(id);
  }

  protected exportCsv(): void {
    const rows = this.filtered().map((s) => [s.reference, this.ops.clientName(s.clientId), MODE_LABEL[s.mode], `${s.origin.city} (${s.origin.code})`, `${s.destination.city} (${s.destination.code})`, STATUS_LABEL[s.status], s.eta, s.progress]);
    downloadCsv('expeditions.csv', ['Référence', 'Client', 'Mode', 'Origine', 'Destination', 'Statut', 'ETA', 'Avancement %'], rows);
    this.toast.success('Export généré', `${rows.length} expédition(s) exportée(s) au format CSV.`);
  }
}
