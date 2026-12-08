import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CategoryScore } from '../shared/compliance-insights.service';

/** Barres empilées horizontales conforme / non conforme par catégorie. */
@Component({
  selector: 'cp-category-compliance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="space-y-4">
      @for (c of categories(); track c.key) {
        <li>
          <div class="mb-1.5 flex items-baseline justify-between gap-2 text-[13px]">
            <span class="font-semibold text-ink">{{ c.label }}</span>
            <span class="mono text-xs text-muted">{{ c.total }} points · <b class="text-ink">{{ c.pct }}%</b></span>
          </div>
          <div class="flex h-2.5 overflow-hidden rounded-full bg-line" role="img" [attr.aria-label]="c.label + ' : ' + c.compliant + ' conformes, ' + c.nonCompliant + ' non conformes'">
            @if (c.total) {
              <div class="h-full bg-success transition-all duration-500" [style.width.%]="(c.compliant / c.total) * 100"></div>
              <div class="h-full bg-danger transition-all duration-500" [style.width.%]="(c.nonCompliant / c.total) * 100"></div>
            }
          </div>
          <p class="mt-1 flex gap-3 text-[11px] text-muted">
            <span class="inline-flex items-center gap-1"><i class="size-1.5 rounded-full bg-success"></i>{{ c.compliant }}</span>
            <span class="inline-flex items-center gap-1"><i class="size-1.5 rounded-full bg-danger"></i>{{ c.nonCompliant }}</span>
          </p>
        </li>
      }
    </ul>
    <div class="mt-5 flex items-center gap-4 border-t border-line pt-3 text-[11px] text-muted">
      <span class="inline-flex items-center gap-1.5"><i class="size-2.5 rounded-[3px] bg-success"></i>Conforme</span>
      <span class="inline-flex items-center gap-1.5"><i class="size-2.5 rounded-[3px] bg-danger"></i>Non conforme</span>
    </div>
  `,
})
export class CategoryCompliance {
  readonly categories = input.required<CategoryScore[]>();
}
