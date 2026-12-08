import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NX_UI } from '../../../shared/ui';
import { ChartLegend, LegendItem } from './chart-legend';
import { OperationsAnalyticsService } from './operations-analytics.service';

const COUNT = (v: number): string => String(Math.round(v));

@Component({
  selector: 'nx-evolution-card',
  imports: [...NX_UI, ChartLegend],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad h-full">
      <div class="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div><h2 class="card-title">Évolution des dossiers</h2><p class="card-sub">Ouvertures et clôtures sur 6 mois</p></div>
        <nx-chart-legend [items]="legend()" />
      </div>
      <nx-line-chart [series]="a.evolutionSeries()" [labels]="a.monthLabels()" [height]="250" [format]="fmt" />
    </section>
  `,
})
export class EvolutionCard {
  protected readonly a = inject(OperationsAnalyticsService);
  protected readonly fmt = COUNT;
  protected readonly legend = computed<LegendItem[]>(() => this.a.evolutionSeries().map((s) => ({ label: s.name, color: s.color, value: s.data.reduce((n, v) => n + v, 0) })));
}

@Component({
  selector: 'nx-type-split-card',
  imports: [...NX_UI, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad h-full">
      <h2 class="card-title">Répartition des opérations</h2>
      <p class="card-sub">Import, export, transport et transit</p>
      <div class="mt-4 flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
        <nx-donut [slices]="a.typeSlices()" [size]="168" [thickness]="20" [centerValue]="a.typeTotal()" centerLabel="dossiers" />
        <ul class="min-w-40 flex-1 space-y-1">
          @for (s of a.typeSlices(); track s.label) {
            <li>
              <a [routerLink]="'/app/operations/shipments'" [queryParams]="{ type: typeKey(s.label) }" class="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] transition hover:bg-surface-2">
                <i class="inline-block size-2.5 rounded-full" [style.background]="s.color"></i>
                <span class="flex-1 text-muted">{{ s.label }}</span>
                <span class="mono font-semibold text-ink">{{ s.value }}</span>
                <span class="w-9 text-right text-xs text-faint">{{ share(s.value) }}%</span>
              </a>
            </li>
          }
        </ul>
      </div>
    </section>
  `,
})
export class TypeSplitCard {
  protected readonly a = inject(OperationsAnalyticsService);
  protected typeKey(label: string): string {
    return ({ Import: 'import', Export: 'export', Transport: 'transport', Transit: 'transit' } as Record<string, string>)[label] ?? '';
  }
  protected share(v: number): number { return Math.round((v / Math.max(1, this.a.typeTotal())) * 100); }
}

@Component({
  selector: 'nx-status-split-card',
  imports: [...NX_UI, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad h-full">
      <h2 class="card-title">Répartition par statut</h2>
      <p class="card-sub">Dossiers non archivés</p>
      <ul class="mt-4 space-y-1">
        @for (s of a.statusSlices(); track s.status) {
          <li>
            <a routerLink="/app/operations/shipments" [queryParams]="{ status: s.status }" class="block rounded-lg px-2 py-1.5 transition hover:bg-surface-2">
              <div class="mb-1 flex items-center justify-between text-[13px]">
                <span class="text-muted">{{ s.label }}</span>
                <span class="mono font-semibold text-ink">{{ s.value }} <span class="font-normal text-faint">· {{ s.share }}%</span></span>
              </div>
              <nx-progress [value]="s.share" [color]="s.color" />
            </a>
          </li>
        } @empty {
          <li><nx-empty icon="chart-pie" title="Aucune donnée" text="Aucun dossier à répartir." /></li>
        }
      </ul>
    </section>
  `,
})
export class StatusSplitCard {
  protected readonly a = inject(OperationsAnalyticsService);
}

@Component({
  selector: 'nx-volume-card',
  imports: [...NX_UI, ChartLegend],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad h-full">
      <div class="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div><h2 class="card-title">Volume mensuel d’activité</h2><p class="card-sub">Dossiers ouverts par type d’opération</p></div>
        <nx-chart-legend [items]="legend()" />
      </div>
      <nx-bar-chart [series]="a.volumeSeries()" [labels]="a.monthLabels()" [stacked]="true" [height]="250" [format]="fmt" />
    </section>
  `,
})
export class VolumeCard {
  protected readonly a = inject(OperationsAnalyticsService);
  protected readonly fmt = COUNT;
  protected readonly legend = computed<LegendItem[]>(() => this.a.volumeSeries().map((s) => ({ label: s.name, color: s.color })));
}

@Component({
  selector: 'nx-agency-card',
  imports: [...NX_UI, ChartLegend],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad h-full">
      <div class="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div><h2 class="card-title">Performance par agence</h2><p class="card-sub">En cours, en retard et clôturés</p></div>
        <nx-chart-legend [items]="legend()" />
      </div>
      @if (a.agencyLabels().length) {
        <nx-bar-chart [series]="a.agencySeries()" [labels]="a.agencyLabels()" [height]="250" [format]="fmt" />
      } @else {
        <nx-empty icon="building-2" title="Aucune agence" text="Ajoutez des agences dans l’administration de l’entreprise." />
      }
    </section>
  `,
})
export class AgencyCard {
  protected readonly a = inject(OperationsAnalyticsService);
  protected readonly fmt = COUNT;
  protected readonly legend = computed<LegendItem[]>(() => this.a.agencySeries().map((s) => ({ label: s.name, color: s.color })));
}
