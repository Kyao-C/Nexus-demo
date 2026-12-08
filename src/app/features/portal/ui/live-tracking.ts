import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Shipment } from '../../../core/models/operations.model';
import { ToastService } from '../../../core/services/ui.service';
import { MapMarker, MapRoute, NX_UI } from '../../../shared/ui';
import { distanceKm, estimatedPosition, etaLabel, modeIcon, routeFraction } from '../tracking';

/** Grande carte de suivi : trajectoire, position estimée, carte flottante « Suivi en direct ». */
@Component({
  selector: 'nx-live-tracking',
  imports: [DatePipe, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card relative isolate overflow-hidden" aria-label="Suivi en direct">
      <nx-map [height]="height" [markers]="markers()" [routes]="routes()" [selectedId]="'position'" />

      @if (showCard()) {
        <div class="absolute right-3 bottom-3 left-3 z-10 animate-rise rounded-2xl border border-line bg-surface/95 p-4 shadow-pop backdrop-blur sm:right-auto sm:w-[min(440px,calc(100%-1.5rem))]">
          <div class="mb-3 flex items-center gap-3">
            <nx-tone-icon icon="radar" tone="info" [size]="38" />
            <b class="flex-1 text-[14px] text-ink">Suivi en direct</b>
            <button type="button" class="btn btn-ghost btn-icon btn-sm" aria-label="Réduire la carte" (click)="showCard.set(false)"><nx-icon name="x" [size]="16" /></button>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span class="inline-flex items-center gap-1.5 text-muted">Dossier <b class="mono text-brand">{{ shipment().reference }}</b>
              <button type="button" class="text-faint hover:text-ink" aria-label="Copier la référence" (click)="copy()"><nx-icon name="copy" [size]="14" /></button></span>
            <nx-status kind="shipment" [value]="shipment().status" />
          </div>
          <div class="mt-4 flex items-center justify-between text-[11px] text-muted"><span>Départ</span><span>Destination</span></div>
          <div class="flex items-center justify-between text-[13px] font-semibold text-ink"><span>{{ shipment().origin.city }}</span><span>{{ shipment().destination.city }}</span></div>
          <div class="relative my-3 h-1.5 rounded-full bg-line">
            <div class="h-full rounded-full bg-brand transition-all duration-700" [style.width.%]="fraction() * 100"></div>
            <span class="absolute top-1/2 grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-brand text-white shadow" [style.left.%]="fraction() * 100"><nx-icon [name]="icon()" [size]="13" /></span>
          </div>
          <div class="flex items-start justify-between text-[11.5px] text-muted">
            <span>Ouverture<b class="block text-[12.5px] text-ink">{{ shipment().openedAt | date: 'dd MMM y' }}</b></span>
            <span class="text-right">Arrivée estimée<b class="block text-[12.5px] text-ink">{{ shipment().eta | date: 'dd MMM y' }}</b></span>
          </div>
        </div>
      } @else {
        <button type="button" class="btn btn-secondary btn-sm absolute bottom-3 left-3 z-10" (click)="showCard.set(true)"><nx-icon name="radar" [size]="15" />Suivi en direct</button>
      }

      <div class="absolute top-3 right-3 z-10 hidden w-44 space-y-2 sm:block">
        @for (m of metrics(); track m.label) {
          <div class="flex items-center gap-3 rounded-xl border border-line bg-surface/95 px-3 py-2.5 shadow-card backdrop-blur">
            <nx-icon [name]="m.icon" [size]="18" class="text-brand" />
            <span class="leading-tight"><span class="block text-[11px] text-muted">{{ m.label }}</span><b class="text-[13.5px] text-ink">{{ m.value }}</b></span>
          </div>
        }
      </div>
    </section>
  `,
})
export class LiveTracking {
  readonly shipment = input.required<Shipment>();
  private readonly toast = inject(ToastService);

  protected readonly height = 480;
  protected readonly showCard = signal(true);

  protected readonly fraction = computed(() => routeFraction(this.shipment()));
  protected readonly icon = computed(() => modeIcon(this.shipment().mode));
  protected readonly routes = computed<MapRoute[]>(() => {
    const s = this.shipment();
    return [{ id: s.id, from: [s.origin.lat, s.origin.lng], to: [s.destination.lat, s.destination.lng], progress: this.fraction(), highlighted: true }];
  });
  protected readonly markers = computed<MapMarker[]>(() => {
    const s = this.shipment();
    const [lat, lng] = estimatedPosition(s);
    const arrived = this.fraction() >= 1;
    return [
      { id: 'origin', lat: s.origin.lat, lng: s.origin.lng, icon: 'anchor', tone: 'neutral', label: s.origin.city },
      { id: 'destination', lat: s.destination.lat, lng: s.destination.lng, icon: 'flag', tone: 'success', label: s.destination.city },
      ...(arrived || this.fraction() === 0 ? [] : [{ id: 'position', lat, lng, icon: this.icon(), tone: 'info' as const, label: 'Position estimée' }]),
    ];
  });
  protected readonly metrics = computed(() => {
    const s = this.shipment();
    return [
      { icon: 'route', label: 'Distance totale', value: `${distanceKm(s).toLocaleString('fr-FR')} km` },
      { icon: 'clock', label: 'Livraison estimée', value: etaLabel(s) },
      { icon: 'package', label: 'Poids total', value: `${s.weightKg.toLocaleString('fr-FR')} kg` },
    ];
  });

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.shipment().reference);
      this.toast.success('Référence copiée', this.shipment().reference);
    } catch {
      this.toast.info('Référence', this.shipment().reference);
    }
  }
}
