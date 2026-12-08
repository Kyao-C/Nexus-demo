import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface ChipOption { key: string; label: string; count?: number }

/** Filtre à puces (sélection unique), utilisé dans les barres d'outils des tableaux. */
@Component({
  selector: 'cp-filter-chips',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center gap-1.5" role="group" [attr.aria-label]="label()">
      @for (o of options(); track o.key) {
        <button type="button" class="chip" [class.active]="o.key === value()" (click)="value.set(o.key)">
          {{ o.label }}@if (o.count !== undefined) { <span class="mono text-[11px] opacity-70">{{ o.count }}</span> }
        </button>
      }
    </div>
  `,
})
export class FilterChips {
  readonly options = input.required<ChipOption[]>();
  readonly value = model.required<string>();
  readonly label = input('Filtre');
}
