import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { NX_UI } from '../../shared/ui';
import { PerformanceAnalyticsService } from './performance-analytics.service';
import { formatValue } from './perf-format';

/** Comparaison de la période courante avec la période précédente de même durée. */
@Component({
  selector: 'nx-perf-comparison',
  imports: [...NX_UI, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card overflow-hidden">
      <header class="border-b border-line px-5 py-3.5">
        <h2 class="card-title">Comparaison entre périodes</h2>
        <p class="card-sub">{{ r().range.from | date: 'dd MMM y' }} → {{ r().range.to | date: 'dd MMM y' }} · vs {{ r().previousRange.from | date: 'dd MMM y' }} → {{ r().previousRange.to | date: 'dd MMM y' }}</p>
      </header>
      <div class="overflow-x-auto">
        <table class="table-x">
          <thead><tr><th>Indicateur</th><th class="text-right">Période courante</th><th class="text-right">Précédente</th><th class="text-right">Variation</th></tr></thead>
          <tbody>
            @for (c of r().comparison; track c.key) {
              <tr>
                <td class="font-medium">{{ c.label }}</td>
                <td class="mono text-right font-semibold">{{ fmt(c.kind, c.current) }}</td>
                <td class="mono text-right text-muted">{{ fmt(c.kind, c.previous) }}</td>
                <td class="text-right">
                  @if (c.delta === null) { <span class="text-faint">—</span> } @else {
                    <span class="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold" [class]="good(c.delta, c.upIsGood) ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'">
                      <nx-icon [name]="c.delta >= 0 ? 'trending-up' : 'trending-down'" [size]="13" />{{ c.delta > 0 ? '+' : '' }}{{ c.delta }} {{ c.deltaUnit }}
                    </span>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class PerfComparison {
  private readonly svc = inject(PerformanceAnalyticsService);
  protected readonly r = this.svc.report;
  protected readonly fmt = formatValue;
  protected good(delta: number, upIsGood: boolean): boolean { return delta === 0 || (delta > 0) === upIsGood; }
}
