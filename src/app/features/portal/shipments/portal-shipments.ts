import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MapMarker, MapRoute, NX_UI, Tone } from '../../../shared/ui';
import { STATUS_LABEL, Shipment, ShipmentStatus } from '../../../core/models/operations.model';
import { PortalService } from '../portal.service';
import { estimatedPosition, modeIcon, routeFraction } from '../tracking';
import { PortalShipmentCard } from '../ui/shipment-card';

const GROUPS = [
  { key: 'all', label: 'Tous' },
  { key: 'active', label: 'En cours' },
  { key: 'done', label: 'Livrés' },
  { key: 'hold', label: 'En attente' },
] as const;

type GroupKey = (typeof GROUPS)[number]['key'];

@Component({
  selector: 'nx-portal-shipments',
  imports: [PortalShipmentCard, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header title="Mes dossiers" subtitle="Suivez chacune de vos expéditions en temps réel, de l'ouverture du dossier à la livraison." />

      <div class="grid items-start gap-6 xl:grid-cols-[minmax(380px,440px)_minmax(0,1fr)]">
        <section aria-label="Liste des dossiers">
          <div class="mb-3 flex gap-2">
            <label class="relative flex-1">
              <nx-icon name="search" [size]="16" class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" />
              <input class="input !rounded-full !pl-10" type="search" placeholder="Rechercher un dossier, une ville…" [value]="query()" (input)="query.set($any($event.target).value)" />
            </label>
          </div>
          <div class="mb-4 flex flex-wrap gap-1.5">
            @for (g of groups; track g.key) {
              <button type="button" class="chip" [class.active]="group() === g.key" (click)="group.set(g.key)">{{ g.label }}<span class="opacity-60">{{ counts()[g.key] }}</span></button>
            }
          </div>

          @if (portal.loading()) {
            <nx-skeleton variant="cards" [count]="4" [height]="76" />
          } @else {
            <div class="space-y-3">
              @for (s of filtered(); track s.id) {
                <nx-portal-shipment-card [shipment]="s" [expanded]="openId() === s.id" (toggle)="select($event)" />
              } @empty {
                <div class="card"><nx-empty icon="package-search" title="Aucun dossier trouvé" text="Modifiez votre recherche ou votre filtre de statut." /></div>
              }
            </div>
          }
        </section>

        <section class="card relative isolate order-first overflow-hidden xl:sticky xl:top-4 xl:order-last" aria-label="Carte des expéditions">
          <nx-map [height]="mapHeight" [markers]="markers()" [routes]="routes()" [selectedId]="openId()" (markerClick)="select($event)" />
          <div class="absolute top-3 left-3 z-10 rounded-full border border-line bg-surface/95 px-3 py-1.5 text-xs font-semibold text-ink shadow-card backdrop-blur">
            <nx-icon name="radar" [size]="14" class="mr-1.5 text-brand" />{{ filtered().length }} expédition{{ filtered().length > 1 ? 's' : '' }} affichée{{ filtered().length > 1 ? 's' : '' }}
          </div>
        </section>
      </div>
    </div>
  `,
})
export class PortalShipments {
  protected readonly portal = inject(PortalService);
  protected readonly groups = GROUPS;
  protected readonly mapHeight = 520;

  protected readonly query = signal('');
  protected readonly group = signal<GroupKey>('all');
  protected readonly openId = signal<string | null>(null);

  private readonly inGroup = (s: Shipment, g: GroupKey): boolean => {
    switch (g) {
      case 'active': return !['delivered', 'closed', 'cancelled', 'on_hold'].includes(s.status);
      case 'done': return s.status === 'delivered' || s.status === 'closed';
      case 'hold': return s.status === 'on_hold';
      default: return true;
    }
  };

  protected readonly counts = computed(() => {
    const all = this.portal.shipments();
    return Object.fromEntries(GROUPS.map((g) => [g.key, all.filter((s) => this.inGroup(s, g.key)).length])) as Record<GroupKey, number>;
  });

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const g = this.group();
    return this.portal.shipments().filter((s) => this.inGroup(s, g) && (!q || [s.reference, s.goods, s.origin.city, s.destination.city, STATUS_LABEL[s.status as ShipmentStatus]].join(' ').toLowerCase().includes(q)));
  });

  protected readonly routes = computed<MapRoute[]>(() => this.filtered().map((s) => ({
    id: s.id, from: [s.origin.lat, s.origin.lng], to: [s.destination.lat, s.destination.lng], progress: routeFraction(s), highlighted: s.id === this.openId(),
  })));

  protected readonly markers = computed<MapMarker[]>(() => this.filtered().map((s) => {
    const [lat, lng] = estimatedPosition(s);
    const tone: Tone = s.status === 'delivered' || s.status === 'closed' ? 'success' : s.status === 'on_hold' ? 'warning' : 'info';
    return { id: s.id, lat, lng, icon: modeIcon(s.mode), tone, label: s.reference };
  }));

  protected select(id: string): void { this.openId.update((c) => (c === id ? null : id)); }
}
