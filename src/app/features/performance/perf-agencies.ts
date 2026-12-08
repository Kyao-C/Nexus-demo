import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NX_UI, formatXof } from '../../shared/ui';
import { ChartSeries } from '../../shared/charts/charts';
import { PerformanceAnalyticsService } from './performance-analytics.service';
import { formatDays, formatPct } from './perf-format';

/** Comparaison entre agences : graphique groupé et tableau détaillé. */
@Component({
  selector: 'nx-perf-agencies',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card overflow-hidden">
      <header class="border-b border-line px-5 py-3.5">
        <h2 class="card-title">Performance par agence</h2>
        <p class="card-sub">Chiffre d’affaires, dépenses et marge sur {{ r().periodLabel }}</p>
      </header>
      @if (svc.loading()) {
        <nx-skeleton variant="block" [height]="260" />
      } @else if (rows().length === 0) {
        <nx-empty icon="building-2" title="Aucune agence" text="Ce tenant ne déclare pas encore d’agence ou de site." />
      } @else {
        <div class="grid gap-0 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div class="p-5">
            <nx-bar-chart [series]="series()" [labels]="labels()" [height]="250" />
            <ul class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
              @for (s of series(); track s.name) { <li class="inline-flex items-center gap-1.5"><i class="size-2.5 rounded-sm" [style.background]="s.color"></i>{{ s.name }}</li> }
            </ul>
          </div>
          <div class="overflow-x-auto border-t border-line xl:border-t-0 xl:border-l">
            <table class="table-x">
              <thead><tr><th>Agence</th><th class="text-right">Dossiers</th><th class="text-right">CA</th><th class="text-right">Marge</th><th class="text-right">Taux</th><th class="text-right">Délai</th><th class="text-right">À l’heure</th></tr></thead>
              <tbody>
                @for (a of rows(); track a.id) {
                  <tr>
                    <td><p class="font-medium text-ink">{{ a.name }}</p><p class="text-xs text-muted">{{ a.city }}</p></td>
                    <td class="mono text-right">{{ a.kpis.shipments }}</td>
                    <td class="mono text-right">{{ xof(a.kpis.revenue) }}</td>
                    <td class="mono text-right font-semibold" [class.text-danger]="a.kpis.margin < 0">{{ xof(a.kpis.margin) }}</td>
                    <td class="min-w-28 text-right">
                      <span class="mono text-xs font-semibold">{{ pct(a.kpis.marginRate) }}</span>
                      <nx-progress [value]="a.kpis.marginRate ?? 0" [color]="a.id === best()?.id ? 'var(--success)' : 'var(--brand)'" />
                    </td>
                    <td class="mono text-right">{{ days(a.kpis.avgLeadDays) }}</td>
                    <td class="mono text-right">{{ pct(a.kpis.onTimeRate) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </section>
  `,
})
export class PerfAgencies {
  protected readonly svc = inject(PerformanceAnalyticsService);
  protected readonly r = this.svc.report;
  protected readonly xof = (v: number): string => formatXof(v, 'compact');
  protected readonly pct = formatPct;
  protected readonly days = formatDays;

  protected readonly rows = computed(() => this.r().agencies);
  protected readonly labels = computed(() => this.rows().map((a) => a.name));
  protected readonly best = computed(() => [...this.rows()].sort((a, b) => (b.kpis.marginRate ?? -1) - (a.kpis.marginRate ?? -1))[0]);
  protected readonly series = computed<ChartSeries[]>(() => [
    { name: 'Chiffre d’affaires', color: 'var(--brand)', data: this.rows().map((a) => a.kpis.revenue) },
    { name: 'Dépenses', color: 'var(--warning)', data: this.rows().map((a) => a.kpis.expenses) },
    { name: 'Marge brute', color: 'var(--success)', data: this.rows().map((a) => Math.max(0, a.kpis.margin)) },
  ]);
}
