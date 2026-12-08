import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NX_UI } from '../../shared/ui';
import { MODE_LABEL, TransportMode } from '../../core/models/operations.model';
import { DashboardService, modeIcon } from './dashboard.service';

/** Carte de suivi : trajectoires et position estimée des expéditions en cours. */
@Component({
  selector: 'nx-dash-map',
  imports: [...NX_UI, RouterLink, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card flex h-full flex-col overflow-hidden">
      <header class="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-3">
        <div class="flex items-center gap-2"><nx-icon name="map-pin" [size]="18" class="text-brand" /><h2 class="card-title">Map & Tracking</h2><span class="text-xs text-muted">{{ data().count }} expédition{{ data().count > 1 ? 's' : '' }}</span></div>
        <label class="flex items-center gap-2 text-xs text-muted">Mode
          <select class="select select-sm !w-36" [value]="mode()" (change)="setMode($any($event.target).value)" aria-label="Filtrer par mode de transport">
            <option value="all" [selected]="mode() === 'all'">Tous les modes</option>
            @for (m of svc.trackedModes(); track m) { <option [value]="m" [selected]="m === mode()">{{ label[m] }}</option> }
          </select>
        </label>
      </header>
      @if (svc.loading()) {
        <nx-skeleton variant="block" [height]="330" />
      } @else if (data().count === 0) {
        <nx-empty icon="map" title="Aucune expédition en cours" text="Les dossiers en transit ou en formalités apparaîtront ici." />
      } @else {
        <div class="relative min-h-[330px] flex-1 border-t border-line">
          <nx-map [markers]="data().markers" [routes]="data().routes" [height]="330" [selectedId]="selectedId()" (markerClick)="select($event)" />
        </div>
        @if (selected(); as s) {
          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2 px-5 py-2.5 text-[13px]">
            <span class="inline-flex min-w-0 items-center gap-2"><nx-icon [name]="icon(s.mode)" [size]="16" class="text-brand" /><span class="mono font-semibold text-ink">{{ s.reference }}</span><span class="truncate text-muted">{{ s.client }} · {{ s.route }}</span></span>
            <span class="inline-flex items-center gap-3">
              <span [class]="s.late ? 'badge badge-danger' : 'badge badge-info'">{{ s.late ? 'En retard' : s.statusLabel }}</span>
              <span class="text-xs text-muted">ETA {{ s.eta | date: 'dd MMM y' }}</span>
              <a [routerLink]="['/app/operations/shipments', s.id]" class="btn btn-soft btn-sm">Ouvrir le dossier</a>
            </span>
          </div>
        } @else {
          <p class="border-t border-line px-5 py-2.5 text-xs text-muted">Cliquez sur un marqueur pour consulter l’expédition. Positions estimées d’après l’avancement du dossier.</p>
        }
      }
    </section>
  `,
})
export class DashMap {
  protected readonly svc = inject(DashboardService);
  protected readonly label = MODE_LABEL;
  protected readonly icon = modeIcon;
  protected readonly mode = signal<TransportMode | 'all'>('all');
  protected readonly selectedId = signal<string | null>(null);

  protected readonly data = computed(() => this.svc.mapData(this.mode(), this.selectedId()));
  protected readonly selected = computed(() => this.svc.tracked().find((t) => t.id === this.selectedId()) ?? null);

  protected setMode(value: string): void {
    this.mode.set(value as TransportMode | 'all');
    this.selectedId.set(null);
  }
  protected select(id: string): void { this.selectedId.set(id); }
}
