import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NX_UI } from '../../../shared/ui';
import { OperationsAnalyticsService } from './operations-analytics.service';
import { OperationsService } from '../../../core/services/operations.service';

const COLLAPSED = 6;

/** File de travail : dossiers qui demandent une action aujourd'hui, classés par urgence. */
@Component({
  selector: 'nx-action-list',
  imports: [...NX_UI, RouterLink, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card h-full">
      <header class="flex flex-wrap items-start justify-between gap-2 px-5 pt-5">
        <div>
          <h2 class="card-title">Dossiers nécessitant une action</h2>
          <p class="card-sub">{{ items().length }} dossier(s) à traiter — triés par urgence</p>
        </div>
        <a routerLink="/app/operations/shipments" [queryParams]="{ view: 'late' }" class="btn btn-ghost btn-sm">Voir les retards<nx-icon name="arrow-right" [size]="14" /></a>
      </header>

      <ul class="mt-3 divide-y divide-line">
        @for (it of visible(); track it.shipment.id) {
          <li>
            <a [routerLink]="['/app/operations/shipments', it.shipment.id]" class="group flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 transition hover:bg-surface-2">
              <nx-tone-icon [icon]="it.reasons[0].tone === 'danger' ? 'triangle-alert' : it.reasons[0].tone === 'info' ? 'file-text' : 'clock'" [tone]="it.reasons[0].tone" [size]="38" />
              <div class="min-w-0 flex-1 basis-56">
                <p class="flex items-center gap-2 text-[13.5px]"><span class="mono font-semibold text-ink">{{ it.shipment.reference }}</span><span class="truncate text-muted">{{ it.clientName }}</span></p>
                <p class="mt-0.5 truncate text-xs text-faint">{{ it.shipment.goods }} · {{ it.shipment.origin.city }} → {{ it.shipment.destination.city }}</p>
              </div>
              <div class="flex flex-wrap gap-1.5">
                @for (r of it.reasons.slice(0, 2); track r.label) { <nx-badge [tone]="r.tone">{{ r.label }}</nx-badge> }
                @if (it.reasons.length > 2) { <nx-badge>+{{ it.reasons.length - 2 }}</nx-badge> }
              </div>
              <span class="hidden w-24 text-right text-xs text-muted md:block">Éch. {{ it.shipment.dueAt | date: 'dd MMM y' }}</span>
              <nx-icon name="chevron-right" [size]="16" class="text-faint transition group-hover:translate-x-0.5 group-hover:text-ink" />
            </a>
          </li>
        } @empty {
          <li><nx-empty icon="circle-check" title="Rien à signaler" text="Aucun dossier ne nécessite d’action pour le moment." /></li>
        }
      </ul>

      @if (items().length > collapsed) {
        <footer class="border-t border-line p-3 text-center">
          <button type="button" class="btn btn-ghost btn-sm" (click)="expanded.set(!expanded())">
            {{ expanded() ? 'Réduire la liste' : 'Afficher les ' + (items().length - collapsed) + ' autres' }}
            <nx-icon [name]="expanded() ? 'chevron-up' : 'chevron-down'" [size]="14" />
          </button>
        </footer>
      }
    </section>
  `,
})
export class ActionList {
  private readonly analytics = inject(OperationsAnalyticsService);
  protected readonly ops = inject(OperationsService);
  protected readonly collapsed = COLLAPSED;
  protected readonly expanded = signal(false);
  protected readonly items = this.analytics.actionItems;
  protected readonly visible = computed(() => (this.expanded() ? this.items().slice(0, 25) : this.items().slice(0, COLLAPSED)));
}
