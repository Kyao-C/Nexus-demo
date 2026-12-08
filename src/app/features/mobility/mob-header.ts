import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NX_UI } from '../../shared/ui';

/** En-tête d'écran mobile : titre, sous-titre et bouton retour optionnel. */
@Component({
  selector: 'mob-header',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-center gap-2 px-4 pb-3 pt-4">
      @if (backable()) {
        <button type="button" class="grid size-11 flex-none place-items-center rounded-full border border-line bg-surface text-ink active:scale-95" aria-label="Retour" (click)="back.emit()">
          <nx-icon name="arrow-left" [size]="20" />
        </button>
      }
      <div class="min-w-0 flex-1">
        <h1 class="truncate text-[20px] font-bold leading-tight tracking-tight text-ink">{{ title() }}</h1>
        @if (subtitle()) { <p class="truncate text-[12.5px] text-muted">{{ subtitle() }}</p> }
      </div>
      <ng-content />
    </div>
  `,
})
export class MobHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly backable = input(false);
  readonly back = output<void>();
}
