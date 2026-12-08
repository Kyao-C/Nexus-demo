import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NX_UI, toneColor } from '../../shared/ui';
import { DashboardService, modeIcon } from './dashboard.service';

/** Kanban des dossiers par statut : chaque carte ouvre le détail du dossier. */
@Component({
  selector: 'nx-dash-shipments',
  imports: [...NX_UI, RouterLink, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad flex h-full flex-col">
      <header class="mb-3 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2"><nx-icon name="ship" [size]="18" class="text-brand" /><h2 class="card-title">Shipments</h2></div>
        <a routerLink="/app/operations/shipments" class="btn btn-ghost btn-sm">Tous les dossiers<nx-icon name="arrow-right" [size]="14" /></a>
      </header>
      @if (svc.loading()) {
        <nx-skeleton variant="block" [height]="300" />
      } @else {
        <div class="-mx-1 grid flex-1 auto-cols-[minmax(11rem,1fr)] grid-flow-col gap-2.5 overflow-x-auto px-1 pb-1">
          @for (col of svc.board(); track col.key) {
            <div class="flex min-w-0 flex-col gap-2 rounded-xl bg-surface-2 p-1.5">
              <div class="flex items-center justify-between rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-white" [style.background]="color(col.tone)">
                <span class="truncate">{{ col.label }}</span><span class="mono">{{ col.total }}</span>
              </div>
              @for (c of col.cards; track c.id) {
                <a [routerLink]="['/app/operations/shipments', c.id]" class="block rounded-lg border border-line bg-surface p-2.5 transition hover:border-brand hover:shadow-sm">
                  <div class="flex items-center justify-between gap-2">
                    <span class="inline-flex min-w-0 items-center gap-1.5 text-[12.5px] font-semibold text-ink"><nx-icon [name]="icon(c.mode)" [size]="14" class="shrink-0 text-brand" /><span class="mono truncate">{{ c.reference }}</span></span>
                    <i class="size-2 shrink-0 rounded-full" [style.background]="c.late ? 'var(--danger)' : c.urgent ? 'var(--warning)' : 'var(--success)'" [title]="c.late ? 'En retard' : c.urgent ? 'Urgent' : 'Dans les délais'"></i>
                  </div>
                  <p class="mt-1 truncate text-xs text-muted">{{ c.client }}</p>
                  <p class="mt-0.5 flex items-center justify-between gap-2 text-[11.5px] text-faint"><span class="mono">{{ c.route }}</span><span [class.text-danger]="c.late">{{ c.dueAt | date: 'dd MMM' }}</span></p>
                </a>
              } @empty {
                <p class="px-2 py-6 text-center text-xs text-faint">Aucun dossier</p>
              }
              @if (col.total > col.cards.length) {
                <a routerLink="/app/operations/shipments" class="px-2 pb-1 text-center text-xs font-medium text-brand hover:underline">+ {{ col.total - col.cards.length }} autre{{ col.total - col.cards.length > 1 ? 's' : '' }}</a>
              }
            </div>
          }
        </div>
      }
    </section>
  `,
})
export class DashShipments {
  protected readonly svc = inject(DashboardService);
  protected readonly icon = modeIcon;
  protected readonly color = toneColor;
}
