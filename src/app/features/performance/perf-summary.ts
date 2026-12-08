import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NX_UI } from '../../shared/ui';
import { PerformanceAnalyticsService } from './performance-analytics.service';

/** Executive summary : cinq messages clés générés à partir des indicateurs. */
@Component({
  selector: 'nx-perf-summary',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card overflow-hidden">
      <header class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
        <div class="flex items-center gap-2.5">
          <nx-tone-icon icon="sparkles" tone="violet" [size]="34" />
          <div><h2 class="card-title">Executive summary</h2><p class="card-sub">Synthèse rédigée à partir des chiffres de {{ r().periodLabel }}</p></div>
        </div>
        <nx-badge tone="neutral" [plain]="true">Généré automatiquement · règles métier</nx-badge>
      </header>
      @if (svc.loading()) {
        <nx-skeleton variant="rows" [count]="5" />
      } @else {
        <ol class="divide-y divide-line">
          @for (m of r().summary; track m.title; let i = $index) {
            <li class="flex gap-3.5 px-5 py-3.5">
              <nx-tone-icon [icon]="m.icon" [tone]="m.tone" [size]="36" />
              <div class="min-w-0">
                <p class="text-[12px] font-semibold uppercase tracking-wide text-muted">{{ i + 1 }}. {{ m.title }}</p>
                <p class="mt-0.5 text-[13.5px] leading-relaxed text-ink">{{ m.text }}</p>
              </div>
            </li>
          }
        </ol>
      }
    </section>
  `,
})
export class PerfSummary {
  protected readonly svc = inject(PerformanceAnalyticsService);
  protected readonly r = this.svc.report;
}
