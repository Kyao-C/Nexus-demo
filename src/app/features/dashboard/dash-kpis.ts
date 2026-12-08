import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NX_UI } from '../../shared/ui';
import { DashboardService } from './dashboard.service';

/** Cinq indicateurs clés avec tendance (sparkline) — chaque carte ouvre l'écran détaillé. */
@Component({
  selector: 'nx-dash-kpis',
  imports: [...NX_UI, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (svc.loading()) {
      <nx-skeleton variant="cards" [count]="5" />
    } @else {
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        @for (k of svc.kpis(); track k.key) {
          <a [routerLink]="k.link" class="block rounded-[var(--radius-card,14px)] transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-brand" [attr.aria-label]="k.label + ' : ' + k.value">
            <nx-stat [label]="k.label" [icon]="k.icon" [tone]="k.tone" [value]="k.value" [hint]="k.hint" [delta]="k.delta" [upIsGood]="k.upIsGood" [spark]="k.spark" />
          </a>
        }
      </div>
    }
  `,
})
export class DashKpis {
  protected readonly svc = inject(DashboardService);
}
