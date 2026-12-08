import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { NX_UI } from '../../../shared/ui';
import { TenantGrowth } from '../shared/platform-analytics.service';

/** Croissance du réseau : dossiers cumulés (lignes) ou ouverts par mois (barres empilées), par entreprise. */
@Component({
  selector: 'nx-network-growth-card',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad h-full">
      <header class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="card-title">Croissance du réseau</h2>
          <p class="card-sub">Dossiers gérés par entreprise sur les 12 derniers mois</p>
        </div>
        <div class="flex gap-1.5" role="group" aria-label="Mode d’affichage">
          <button type="button" class="chip" [class.active]="mode() === 'cumulative'" (click)="mode.set('cumulative')">Cumulé</button>
          <button type="button" class="chip" [class.active]="mode() === 'monthly'" (click)="mode.set('monthly')">Ouvertures / mois</button>
        </div>
      </header>
      @if (loading()) {
        <nx-skeleton variant="block" [height]="260" />
      } @else {
        <div class="mt-4">
          @if (mode() === 'cumulative') { <nx-line-chart [series]="series()" [labels]="labels()" [height]="260" [area]="false" /> }
          @else { <nx-bar-chart [series]="series()" [labels]="labels()" [height]="260" [stacked]="true" /> }
        </div>
        <ul class="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
          @for (g of growth(); track g.tenantId) {
            <li class="flex items-center gap-2"><span class="size-2.5 rounded-full" [style.background]="g.color"></span><span class="text-muted">{{ g.name }}</span><b class="mono text-ink">{{ g.cumulative[g.cumulative.length - 1] }}</b></li>
          }
        </ul>
      }
    </section>
  `,
})
export class NxNetworkGrowthCard {
  readonly growth = input.required<TenantGrowth[]>();
  readonly labels = input.required<string[]>();
  readonly loading = input(false);

  protected readonly mode = signal<'cumulative' | 'monthly'>('cumulative');
  protected readonly series = computed(() =>
    this.growth().map((g) => ({ name: g.name, color: g.color, data: this.mode() === 'cumulative' ? g.cumulative : g.monthly })),
  );
}
