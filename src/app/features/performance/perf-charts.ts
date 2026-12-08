import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NX_UI } from '../../shared/ui';
import { ChartSeries } from '../../shared/charts/charts';
import { PerformanceAnalyticsService } from './performance-analytics.service';

/** Graphiques temporels : CA & marge, volume par type, délai de traitement, ponctualité. */
@Component({
  selector: 'nx-perf-charts',
  imports: [...NX_UI, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-4 lg:grid-cols-2">
      <section class="card card-pad">
        <h2 class="card-title">Chiffre d’affaires et marge</h2><p class="card-sub mb-3">Facturé vs marge brute (FCFA)</p>
        @if (svc.loading()) { <nx-skeleton variant="block" [height]="250" /> } @else { <nx-line-chart [series]="revenueSeries()" [labels]="r().series.labels" [height]="250" /> }
        <ng-container *ngTemplateOutlet="legend; context: { items: revenueSeries() }" />
      </section>
      <section class="card card-pad">
        <h2 class="card-title">Volume d’activité par type</h2><p class="card-sub mb-3">Dossiers ouverts, empilés par type d’opération</p>
        @if (svc.loading()) { <nx-skeleton variant="block" [height]="250" /> } @else { <nx-bar-chart [series]="volumeSeries()" [labels]="r().series.labels" [stacked]="true" [height]="250" [format]="count" /> }
        <ng-container *ngTemplateOutlet="legend; context: { items: volumeSeries() }" />
      </section>
      <section class="card card-pad">
        <h2 class="card-title">Délai moyen de traitement</h2><p class="card-sub mb-3">Jours entre ouverture et clôture, par date de clôture</p>
        @if (svc.loading()) { <nx-skeleton variant="block" [height]="220" /> } @else { <nx-line-chart [series]="leadSeries()" [labels]="r().series.labels" [height]="220" [format]="days" /> }
      </section>
      <section class="card card-pad">
        <h2 class="card-title">Dossiers dans les délais</h2><p class="card-sub mb-3">Part des dossiers échus livrés ou clôturés à temps</p>
        @if (svc.loading()) { <nx-skeleton variant="block" [height]="220" /> } @else { <nx-line-chart [series]="onTimeSeries()" [labels]="r().series.labels" [height]="220" [format]="rate" /> }
      </section>
    </div>
    <ng-template #legend let-items="items">
      <ul class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        @for (s of items; track s.name) { <li class="inline-flex items-center gap-1.5"><i class="size-2.5 rounded-sm" [style.background]="s.color"></i>{{ s.name }}</li> }
      </ul>
    </ng-template>
  `,
})
export class PerfCharts {
  protected readonly svc = inject(PerformanceAnalyticsService);
  protected readonly r = this.svc.report;
  protected readonly count = (v: number): string => String(Math.round(v));
  protected readonly days = (v: number): string => `${v} j`;
  protected readonly rate = (v: number): string => `${v} %`;

  protected readonly revenueSeries = computed<ChartSeries[]>(() => [
    { name: 'Chiffre d’affaires', color: 'var(--brand)', data: this.r().series.revenue },
    { name: 'Marge brute', color: 'var(--success)', data: this.r().series.margin.map((v) => Math.max(0, v)) },
  ]);
  protected readonly volumeSeries = computed<ChartSeries[]>(() => {
    const t = this.r().series.byType;
    return [
      { name: 'Import', color: 'var(--brand)', data: t.import }, { name: 'Export', color: 'var(--cyan)', data: t.export },
      { name: 'Transport', color: 'var(--violet)', data: t.transport }, { name: 'Transit', color: 'var(--warning)', data: t.transit },
    ];
  });
  protected readonly leadSeries = computed<ChartSeries[]>(() => [{ name: 'Délai moyen', color: 'var(--violet)', data: this.r().series.leadDays }]);
  protected readonly onTimeSeries = computed<ChartSeries[]>(() => [{ name: 'Dans les délais', color: 'var(--success)', data: this.r().series.onTime }]);
}
