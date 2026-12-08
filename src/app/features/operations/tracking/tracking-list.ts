import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { Shipment } from '../../../core/models/operations.model';
import { OperationsService } from '../../../core/services/operations.service';
import { NX_UI } from '../../../shared/ui';
import { MODE_ICON } from '../common/ops-utils';
import { etaText, trackInfo } from './tracking.util';

/** Liste des expéditions en cours (colonne gauche du suivi). */
@Component({
  selector: 'nx-tracking-list',
  imports: [...NX_UI, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="space-y-2.5">
      @for (c of cards(); track c.s.id) {
        <li>
          <button type="button" class="group w-full rounded-xl border bg-surface p-3.5 text-left transition-all hover:border-brand/40 hover:shadow-card"
            [class]="c.s.id === selectedId() ? 'border-brand shadow-card ring-2 ring-brand/15' : 'border-line'" [attr.aria-pressed]="c.s.id === selectedId()" (click)="select.emit(c.s.id)">
            <div class="flex items-center justify-between gap-2">
              <span class="mono truncate text-[15px] font-bold tracking-tight text-ink">{{ c.s.reference }}</span>
              <nx-status kind="shipment" [value]="c.s.status" [late]="c.late" />
            </div>
            <div class="mt-3 flex items-center gap-2">
              <span class="mono rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-muted">{{ c.s.origin.code }}</span>
              <div class="relative h-5 flex-1">
                <span class="absolute inset-x-0 top-1/2 border-t border-dashed border-line"></span>
                <span class="absolute top-1/2 left-0 border-t-2 border-brand" [style.width.%]="c.s.progress"></span>
                <span class="absolute top-1/2 grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-brand bg-surface text-brand" [style.left.%]="clamp(c.s.progress)">
                  <nx-icon [name]="c.icon" [size]="11" />
                </span>
              </div>
              <span class="mono rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-muted">{{ c.s.destination.code }}</span>
            </div>
            <div class="mt-2 flex items-start justify-between gap-3 text-[12px]">
              <div class="min-w-0"><p class="truncate font-medium text-ink">{{ c.s.origin.city }}, {{ c.s.origin.country }}</p><p class="text-faint">{{ c.s.openedAt | date: 'dd MMM y' }}</p></div>
              <div class="min-w-0 text-right"><p class="truncate font-medium text-ink">{{ c.s.destination.city }}, {{ c.s.destination.country }}</p><p class="text-faint">{{ c.s.eta | date: 'dd MMM y' }}</p></div>
            </div>
            <div class="mt-3 flex items-center gap-3">
              <div class="flex-1"><nx-progress [value]="c.s.progress" [color]="c.late ? 'var(--danger)' : 'var(--brand)'" /></div>
              <span class="mono w-9 text-right text-[11px] font-semibold text-muted">{{ c.s.progress }}%</span>
            </div>
            <p class="mt-1.5 text-[11.5px]" [class]="c.eta.late ? 'font-semibold text-danger' : 'text-muted'">
              <nx-icon name="clock" [size]="11" class="mr-1 inline-block align-[-1px]" />ETA : {{ c.eta.text }}
            </p>
          </button>
        </li>
      } @empty {
        <li><nx-empty icon="package-search" title="Aucune expédition" text="Aucune expédition ne correspond à vos filtres." /></li>
      }
    </ul>
  `,
})
export class TrackingList {
  private readonly ops = inject(OperationsService);
  readonly shipments = input.required<Shipment[]>();
  readonly selectedId = input<string | null>(null);
  readonly select = output<string>();

  protected readonly cards = computed(() =>
    this.shipments().map((s) => ({ s, icon: MODE_ICON[s.mode], late: this.ops.isLate(s), eta: etaText(trackInfo(s)) })),
  );
  protected clamp(v: number): number { return Math.max(4, Math.min(96, v)); }
}
