import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TRACKING_STEPS, ShipmentStatus, trackingStepsDone } from '../../../core/models/operations.model';
import { NxIcon } from '../../../shared/ui';

const STEP_ICONS = ['file-check', 'ship', 'anchor', 'landmark', 'boxes', 'package-check'];

/** Frise des 6 étapes de suivi client (créé → livré), dérivée du statut du dossier. */
@Component({
  selector: 'nx-tracking-steps',
  imports: [NxIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (compact()) {
      <ol class="flex items-start" aria-label="Étapes du dossier">
        @for (s of steps(); track s.key; let last = $last) {
          <li class="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center" [class.flex-none]="last" [class.!w-9]="last">
            <div class="flex w-full items-center">
              <span class="grid size-7 shrink-0 place-items-center rounded-full border-2 text-[11px] font-bold transition-colors" [class]="dot(s.state)">
                @if (s.state === 'done') { <nx-icon name="check" [size]="14" [stroke]="2.5" /> } @else { {{ s.index + 1 }} }
              </span>
              @if (!last) { <span class="h-0.5 flex-1" [class]="s.index < done() - 1 ? 'bg-brand' : 'bg-line'"></span> }
            </div>
            <span class="hidden px-0.5 text-[11px] leading-tight font-medium sm:block" [class]="s.state === 'pending' ? 'text-faint' : 'text-ink'">{{ s.label }}</span>
          </li>
        }
      </ol>
    } @else {
      <ol class="relative" aria-label="Étapes du dossier">
        @for (s of steps(); track s.key; let last = $last) {
          <li class="relative flex gap-3.5 pb-5 last:pb-0">
            @if (!last) { <span class="absolute top-9 bottom-0 left-[17px] w-0.5" [class]="s.index < done() - 1 ? 'bg-brand' : 'bg-line'"></span> }
            <span class="relative grid size-9 shrink-0 place-items-center rounded-full border-2" [class]="dot(s.state)"><nx-icon [name]="s.icon" [size]="16" /></span>
            <div class="min-w-0 pt-1.5">
              <p class="text-[13.5px] font-semibold" [class]="s.state === 'pending' ? 'text-faint' : 'text-ink'">{{ s.label }}</p>
              <p class="text-xs text-muted">{{ s.state === 'done' ? 'Étape franchie' : s.state === 'current' ? 'En cours' : 'À venir' }}</p>
            </div>
          </li>
        }
      </ol>
    }
  `,
})
export class TrackingSteps {
  readonly status = input.required<ShipmentStatus>();
  readonly compact = input(true);

  protected readonly done = computed(() => trackingStepsDone(this.status()));
  protected readonly steps = computed(() => {
    const done = this.done();
    return TRACKING_STEPS.map((s, index) => ({
      ...s, index, icon: STEP_ICONS[index],
      state: index < done ? ('done' as const) : index === done && done < TRACKING_STEPS.length ? ('current' as const) : ('pending' as const),
    }));
  });

  protected dot(state: 'done' | 'current' | 'pending'): string {
    if (state === 'done') return 'border-brand bg-brand text-white';
    if (state === 'current') return 'border-brand bg-surface text-brand shadow-[0_0_0_4px_color-mix(in_srgb,var(--brand)_18%,transparent)]';
    return 'border-line bg-surface text-faint';
  }
}
