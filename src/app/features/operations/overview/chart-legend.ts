import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface LegendItem { label: string; color: string; value?: number | string }

/** Légende compacte partagée par les graphiques de la vue d'ensemble. */
@Component({
  selector: 'nx-chart-legend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted" [class.flex-col]="vertical()" [class.gap-y-2.5]="vertical()">
      @for (i of items(); track i.label) {
        <li class="flex items-center gap-2">
          <i class="inline-block size-2.5 shrink-0 rounded-full" [style.background]="i.color"></i>
          <span class="flex-1">{{ i.label }}</span>
          @if (i.value !== undefined) { <span class="mono font-semibold text-ink">{{ i.value }}</span> }
        </li>
      }
    </ul>
  `,
})
export class ChartLegend {
  readonly items = input.required<LegendItem[]>();
  readonly vertical = input(false);
}
