import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { NX_UI } from '../../../../shared/ui';

export interface InfoRow { label: string; value: string | number | null | undefined; mono?: boolean }

/** Carte d'informations clé/valeur réutilisable (fiche dossier). */
@Component({
  selector: 'nx-info-card',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="card card-pad h-full">
      <header class="mb-3.5 flex items-center gap-2.5">
        <nx-tone-icon [icon]="icon()" [tone]="tone()" [size]="32" />
        <h3 class="flex-1 text-sm font-semibold text-ink">{{ title() }}</h3>
        <ng-content select="[actions]" />
      </header>
      <dl class="space-y-2.5 text-[13px]">
        @for (r of rows(); track r.label) {
          <div class="flex items-baseline justify-between gap-4"><dt class="shrink-0 text-muted">{{ r.label }}</dt><dd class="min-w-0 truncate text-right font-medium text-ink" [class.mono]="r.mono" [title]="'' + (r.value ?? '')">{{ r.value === null || r.value === undefined || r.value === '' ? '—' : r.value }}</dd></div>
        }
      </dl>
      <ng-content />
    </article>
  `,
})
export class InfoCard {
  readonly title = input.required<string>();
  readonly icon = input('info');
  readonly tone = input<'info' | 'cyan' | 'violet' | 'warning' | 'success'>('info');
  readonly rows = input<InfoRow[]>([]);
}
