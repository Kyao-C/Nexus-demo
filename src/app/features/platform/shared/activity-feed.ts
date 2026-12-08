import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { PlatformActivity } from '../../../core/models/tenant.model';
import { NX_UI, Tone } from '../../../shared/ui';

const LEVEL: Record<PlatformActivity['level'], { icon: string; tone: Tone }> = {
  info: { icon: 'activity', tone: 'info' },
  success: { icon: 'circle-check', tone: 'success' },
  warning: { icon: 'triangle-alert', tone: 'warning' },
  danger: { icon: 'shield-alert', tone: 'danger' },
};

/** Fil d'activité de la plateforme (timeline verticale, regroupée visuellement par ligne). */
@Component({
  selector: 'nx-activity-feed',
  imports: [DatePipe, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (items().length === 0) {
      <nx-empty icon="history" title="Aucune activité" text="Les actions d’administration apparaîtront ici." />
    } @else {
      <ol class="relative space-y-1">
        @for (a of visible(); track a.id) {
          <li class="relative flex gap-3 rounded-xl px-1 py-2 transition-colors hover:bg-surface-2">
            <nx-tone-icon [icon]="meta(a).icon" [tone]="meta(a).tone" [size]="34" />
            <div class="min-w-0 flex-1">
              <p class="text-[13px] leading-snug text-ink"><b class="font-semibold">{{ a.actor }}</b> {{ a.action }}@if (a.tenantName && showTenant()) { <span class="text-muted"> · {{ a.tenantName }}</span> }</p>
              <p class="mt-0.5 text-xs text-faint" [title]="a.at | date:'dd MMM y, HH:mm'">{{ a.at | ago }}</p>
            </div>
          </li>
        }
      </ol>
    }
  `,
})
export class NxActivityFeed {
  readonly items = input.required<PlatformActivity[]>();
  readonly limit = input(0);
  readonly showTenant = input(true);
  protected readonly visible = computed(() => (this.limit() ? this.items().slice(0, this.limit()) : this.items()));
  protected meta(a: PlatformActivity): { icon: string; tone: Tone } { return LEVEL[a.level]; }
}
