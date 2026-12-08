import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChartSeries, NX_UI, formatXof } from '../../shared/ui';
import { FinanceService } from './finance.service';

/** Trésorerie prévisionnelle, facturation vs dépenses et répartition des dépenses par catégorie. */
@Component({
  selector: 'nx-finance-cash',
  imports: [...NX_UI, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <section class="card card-pad">
        <div class="mb-3">
          <h2 class="card-title">Trésorerie prévisionnelle</h2>
          <p class="card-sub">6 prochaines semaines — encaissements aux échéances (60 % des échus recouvrés), dépenses à payer et rythme moyen de décaissement.</p>
        </div>
        <nx-bar-chart [series]="cashSeries()" [labels]="cashLabels()" [height]="220" />
        <div class="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted">
          @for (s of cashSeries(); track s.name) { <span class="flex items-center gap-1.5"><i class="size-2 rounded-full" [style.background]="s.color"></i>{{ s.name }}</span> }
        </div>
        <div class="mt-4 overflow-x-auto">
          <table class="table-x">
            <thead><tr><th>Semaine</th><th class="text-right">Net</th><th class="text-right">Position cumulée</th></tr></thead>
            <tbody>
              @for (w of fin.cashflow(); track w.label) {
                <tr>
                  <td class="font-medium text-ink">{{ w.label }}</td>
                  <td class="mono text-right" [class]="w.net >= 0 ? 'text-success' : 'text-danger'">{{ w.net >= 0 ? '+' : '' }}{{ fmt(w.net) }}</td>
                  <td class="mono text-right font-semibold" [class]="w.cumulative >= 0 ? 'text-ink' : 'text-danger'">{{ fmt(w.cumulative) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="card card-pad">
        <div class="mb-4 flex items-start justify-between gap-3">
          <div><h2 class="card-title">Dépenses par catégorie</h2><p class="card-sub">{{ periodLabel() }}</p></div>
          <a class="btn btn-ghost btn-sm" routerLink="/app/operations/expenses">Dépenses<nx-icon name="arrow-right" [size]="14" /></a>
        </div>
        @if (fin.expensesByCategory().slices.length) {
          <div class="flex flex-col items-center gap-5 sm:flex-row">
            <nx-donut [slices]="fin.expensesByCategory().slices" [size]="168" [centerValue]="fin.expensesByCategory().total | xof: 'compact'" centerLabel="Dépenses" />
            <ul class="w-full flex-1 space-y-2 text-[13px]">
              @for (s of fin.expensesByCategory().slices; track s.label) {
                <li class="flex items-center justify-between gap-3">
                  <span class="flex items-center gap-2 text-ink"><i class="size-2 rounded-full" [style.background]="s.color"></i>{{ s.label }}</span>
                  <span class="mono text-muted">{{ s.value | xof: 'compact' }} · {{ share(s.value) }} %</span>
                </li>
              }
            </ul>
          </div>
        } @else {
          <nx-empty icon="chart-pie" title="Aucune dépense" text="Aucune dépense enregistrée sur la période." />
        }
      </section>
    </div>

    <section class="card card-pad mt-5">
      <div class="mb-3"><h2 class="card-title">Facturation et dépenses — 6 mois</h2><p class="card-sub">Comparaison mensuelle du chiffre d’affaires facturé et des dépenses opérationnelles</p></div>
      <nx-bar-chart [series]="monthlySeries()" [labels]="fin.monthly().labels" [height]="220" />
      <div class="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted">
        @for (s of monthlySeries(); track s.name) { <span class="flex items-center gap-1.5"><i class="size-2 rounded-full" [style.background]="s.color"></i>{{ s.name }}</span> }
      </div>
    </section>
  `,
})
export class FinanceCash {
  protected readonly fin = inject(FinanceService);

  protected readonly cashLabels = computed(() => this.fin.cashflow().map((w) => w.label));
  protected readonly cashSeries = computed<ChartSeries[]>(() => [
    { name: 'Encaissements prévus', color: 'var(--success)', data: this.fin.cashflow().map((w) => w.inflow) },
    { name: 'Décaissements prévus', color: 'var(--danger)', data: this.fin.cashflow().map((w) => w.outflow) },
  ]);
  protected readonly monthlySeries = computed<ChartSeries[]>(() => [
    { name: 'Facturé', color: 'var(--brand)', data: this.fin.monthly().revenue },
    { name: 'Dépenses', color: 'var(--warning)', data: this.fin.monthly().expenses },
  ]);
  protected readonly periodLabel = computed(() => ({ 30: '30 derniers jours', 90: '90 derniers jours', 365: '12 derniers mois' })[this.fin.period()]);

  protected fmt(v: number): string { return formatXof(v, 'compact'); }
  protected share(v: number): number { const t = this.fin.expensesByCategory().total; return t ? Math.round((v / t) * 100) : 0; }
}
