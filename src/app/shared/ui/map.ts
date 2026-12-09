import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, output, viewChild } from '@angular/core';
import type * as Leaflet from 'leaflet';
import { iconSvg } from './icons';
import { Tone, toneColor } from './badge';
import { ThemeService } from '../../core/services/ui.service';

export interface MapMarker { id: string; lat: number; lng: number; icon: string; tone?: Tone; label?: string }
export interface MapRoute {
  id: string;
  from: [number, number];
  to: [number, number];
  /** 0..1 : portion déjà parcourue (trait plein) ; le reste est en pointillé. */
  progress?: number;
  color?: string;
  highlighted?: boolean;
}

const LIGHT_TILES = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';

/** Courbe de Bézier quadratique entre deux points (effet « trajectoire » sur la carte). */
export function arcPoints(from: [number, number], to: [number, number], steps = 48): [number, number][] {
  const [lat1, lng1] = from;
  const [lat2, lng2] = to;
  const mx = (lat1 + lat2) / 2;
  const my = (lng1 + lng2) / 2;
  const dx = lat2 - lat1;
  const dy = lng2 - lng1;
  const dist = Math.hypot(dx, dy) || 1;
  const bend = Math.min(dist * 0.18, 14);
  const cx = mx + (-dy / dist) * bend;
  const cy = my + (dx / dist) * bend;
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    out.push([(1 - t) * (1 - t) * lat1 + 2 * (1 - t) * t * cx + t * t * lat2, (1 - t) * (1 - t) * lng1 + 2 * (1 - t) * t * cy + t * t * lng2]);
  }
  return out;
}

/** Carte Leaflet (chargée à la demande) : marqueurs, trajectoires, sélection. */
@Component({
  selector: 'nx-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block overflow-hidden rounded-[inherit]', '[style.height.px]': 'height()' },
  template: `<div #host class="absolute inset-0"></div>`,
})
export class NxMap {
  readonly markers = input<MapMarker[]>([]);
  readonly routes = input<MapRoute[]>([]);
  readonly height = input(360);
  readonly zoom = input(3);
  readonly center = input<[number, number]>([10, 0]);
  readonly fit = input(true);
  readonly selectedId = input<string | null>(null);
  readonly markerClick = output<string>();

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly destroyRef = inject(DestroyRef);
  private readonly theme = inject(ThemeService);
  private L!: typeof Leaflet;
  private map: Leaflet.Map | null = null;
  private layer: Leaflet.LayerGroup | null = null;
  private ready = false;

  constructor() {
    afterNextRender(async () => {
      const leafletModule = await import('leaflet');
      const leaflet = 'default' in leafletModule ? leafletModule.default : leafletModule;
      if (!leaflet || typeof leaflet !== 'object' || !('map' in leaflet) || typeof leaflet.map !== 'function') {
        throw new Error('Leaflet failed to load its map API.');
      }
      this.L = leaflet as typeof Leaflet;
      const L = this.L;
      this.map = L.map(this.host().nativeElement, { center: this.center(), zoom: this.zoom(), zoomControl: false, attributionControl: false, scrollWheelZoom: true, worldCopyJump: true, minZoom: 2 });
      L.tileLayer(LIGHT_TILES, { subdomains: 'abcd', maxZoom: 18, attribution: '© OpenStreetMap © CARTO' }).addTo(this.map);
      L.control.zoom({ position: 'bottomright' }).addTo(this.map);
      L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(this.map);
      this.layer = L.layerGroup().addTo(this.map);
      const ro = new ResizeObserver(() => this.map?.invalidateSize());
      ro.observe(this.host().nativeElement);
      this.destroyRef.onDestroy(() => { ro.disconnect(); this.map?.remove(); this.map = null; });
      this.ready = true;
      this.render();
    });
    effect(() => {
      this.markers(); this.routes(); this.selectedId(); this.theme.theme();
      if (this.ready) this.render();
    });
  }

  private render(): void {
    if (!this.map || !this.layer) return;
    const L = this.L;
    this.layer.clearLayers();
    const bounds: [number, number][] = [];
    for (const r of this.routes()) {
      const pts = arcPoints(r.from, r.to);
      const color = r.color ?? 'var(--brand)';
      const resolved = color.startsWith('var(') ? getComputedStyle(document.documentElement).getPropertyValue(color.slice(4, -1)).trim() || '#2563eb' : color;
      const split = Math.max(0, Math.min(pts.length - 1, Math.round((r.progress ?? 0) * (pts.length - 1))));
      L.polyline(pts, { color: resolved, weight: r.highlighted ? 3 : 2, opacity: r.highlighted ? 0.55 : 0.35, dashArray: '6 8', interactive: false }).addTo(this.layer);
      if (split > 0) L.polyline(pts.slice(0, split + 1), { color: resolved, weight: r.highlighted ? 4 : 3, opacity: 0.95, interactive: false, lineCap: 'round' }).addTo(this.layer);
      bounds.push(r.from, r.to);
    }
    for (const m of this.markers()) {
      const color = toneColor(m.tone ?? 'info');
      const selected = m.id === this.selectedId();
      const icon = L.divIcon({
        className: '',
        html: `<div class="nx-marker" style="border-color:${color};color:${color};${selected ? `box-shadow:0 0 0 6px color-mix(in srgb, ${color} 22%, transparent), 0 4px 12px rgb(16 24 40 / 20%);transform:scale(1.12);` : ''}">${iconSvg(m.icon, 16, 2)}</div>`,
        iconSize: [32, 32], iconAnchor: [16, 16],
      });
      const marker = L.marker([m.lat, m.lng], { icon, title: m.label ?? '', zIndexOffset: selected ? 1000 : 0 }).addTo(this.layer);
      marker.on('click', () => this.markerClick.emit(m.id));
      bounds.push([m.lat, m.lng]);
    }
    if (this.fit() && bounds.length) this.map.fitBounds(bounds, { padding: [48, 48], maxZoom: 6, animate: false });
  }
}
