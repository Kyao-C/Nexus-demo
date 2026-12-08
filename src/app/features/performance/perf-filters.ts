import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NX_UI } from '../../shared/ui';
import { OPERATION_TYPE_LABEL, OperationType } from '../../core/models/operations.model';
import { PERIOD_LABEL, PeriodKey, PerformanceAnalyticsService } from './performance-analytics.service';

/** Barre de filtres : période (dont personnalisée), agence, type d'opération. */
@Component({
  selector: 'nx-perf-filters',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad no-print flex flex-wrap items-end gap-x-6 gap-y-3" aria-label="Filtres">
      <div>
        <span class="label">Période</span>
        <div class="flex flex-wrap gap-1.5">
          @for (p of periods; track p) {
            <button type="button" class="chip" [class.active]="f().period === p" (click)="setPeriod(p)">{{ label[p] }}</button>
          }
        </div>
      </div>
      @if (f().period === 'custom') {
        <div class="flex items-end gap-2">
          <label class="block"><span class="label">Du</span><input type="date" class="input input-sm w-[9.5rem]" [value]="f().from" [max]="f().to" (change)="svc.patch({ from: $any($event.target).value })" /></label>
          <label class="block"><span class="label">Au</span><input type="date" class="input input-sm w-[9.5rem]" [value]="f().to" [min]="f().from" (change)="svc.patch({ to: $any($event.target).value })" /></label>
        </div>
      }
      <label class="block min-w-48">
        <span class="label">Agence</span>
        <select class="select select-sm" [value]="f().agencyId" (change)="svc.patch({ agencyId: $any($event.target).value })">
          <option value="all">Toutes les agences</option>
          @for (a of svc.agencies(); track a.id) { <option [value]="a.id" [selected]="a.id === f().agencyId">{{ a.name }}</option> }
        </select>
      </label>
      <label class="block min-w-44">
        <span class="label">Type d’opération</span>
        <select class="select select-sm" [value]="f().type" (change)="svc.patch({ type: $any($event.target).value })">
          <option value="all">Tous les types</option>
          @for (t of types; track t) { <option [value]="t" [selected]="t === f().type">{{ typeLabel[t] }}</option> }
        </select>
      </label>
      @if (dirty()) {
        <button type="button" class="btn btn-ghost btn-sm ml-auto" (click)="reset()"><nx-icon name="rotate-ccw" [size]="14" />Réinitialiser</button>
      }
    </section>
  `,
})
export class PerfFilters {
  protected readonly svc = inject(PerformanceAnalyticsService);
  protected readonly f = this.svc.effective;
  protected readonly periods: PeriodKey[] = ['30d', '90d', '12m', 'custom'];
  protected readonly label = PERIOD_LABEL;
  protected readonly types: OperationType[] = ['import', 'export', 'transport', 'transit'];
  protected readonly typeLabel = OPERATION_TYPE_LABEL;

  protected dirty(): boolean {
    const f = this.f();
    return f.period !== '90d' || f.agencyId !== 'all' || f.type !== 'all';
  }

  protected setPeriod(period: PeriodKey): void { this.svc.patch({ period }); }
  protected reset(): void { this.svc.patch({ period: '90d', agencyId: 'all', type: 'all' }); }
}
