import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Incident } from '../../../core/models/operations.model';
import { NX_UI } from '../../../shared/ui';
import { FLOW, NEXT } from './incident-drawer';

export interface IncidentRow { id: string; incident: Incident; shipmentRef: string }

const ACCENT: Record<Incident['status'], string> = { open: 'bg-danger', investigating: 'bg-warning', resolved: 'bg-success', closed: 'bg-faint' };

/** Vue kanban des incidents : une colonne par étape du workflow. */
@Component({
  selector: 'nx-incident-kanban',
  imports: [...NX_UI, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      @for (col of columns(); track col.key) {
        <section class="flex min-h-48 flex-col rounded-2xl border border-line bg-surface-2/60 p-3">
          <header class="mb-3 flex items-center justify-between px-1">
            <h3 class="flex items-center gap-2 text-[13px] font-semibold text-ink"><i class="size-2 rounded-full" [class]="col.accent"></i>{{ col.label }}</h3>
            <span class="badge badge-plain">{{ col.rows.length }}</span>
          </header>
          <div class="flex flex-1 flex-col gap-2.5">
            @for (r of col.rows; track r.id) {
              <article class="card cursor-pointer p-3 transition hover:shadow-pop" tabindex="0" (click)="openRow.emit(r)" (keydown.enter)="openRow.emit(r)">
                <div class="mb-2 flex items-center justify-between gap-2">
                  <nx-status kind="severity" [value]="r.incident.severity" />
                  <span class="text-[11px] capitalize text-muted">{{ r.incident.category }}</span>
                </div>
                <p class="text-[13px] font-semibold leading-snug text-ink">{{ r.incident.title }}</p>
                <p class="mt-1 truncate text-xs text-muted">{{ r.shipmentRef }} · {{ r.incident.reportedAt | date: 'dd MMM' }}</p>
                @if (canWrite() && next(r.incident); as n) {
                  <button type="button" class="btn btn-soft btn-sm mt-2.5 w-full" (click)="$event.stopPropagation(); advance.emit(r)"><nx-icon [name]="n.icon" [size]="14" />{{ n.label }}</button>
                }
              </article>
            } @empty {
              <p class="grid flex-1 place-items-center py-6 text-center text-xs text-faint">Aucun incident</p>
            }
          </div>
        </section>
      }
    </div>
  `,
})
export class IncidentKanban {
  readonly rows = input.required<IncidentRow[]>();
  readonly canWrite = input(false);
  readonly openRow = output<IncidentRow>();
  readonly advance = output<IncidentRow>();

  protected readonly columns = computed(() => FLOW.map((f) => ({ ...f, accent: ACCENT[f.key], rows: this.rows().filter((r) => r.incident.status === f.key) })));

  protected next(i: Incident): (typeof NEXT)[Incident['status']] { return NEXT[i.status]; }
}
