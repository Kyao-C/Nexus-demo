import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NX_UI, toneColor } from '../../shared/ui';
import { ChartSeries } from '../../shared/charts/charts';
import { DashboardService } from './dashboard.service';

/** Entonnoir des devis. */
@Component({
  selector: 'nx-dash-quotes',
  imports: [...NX_UI, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad flex h-full flex-col">
      <header class="mb-3 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2"><nx-icon name="quote" [size]="18" class="text-brand" /><h2 class="card-title">Quotes Pipeline</h2></div>
        <a routerLink="/app/customers" class="btn btn-ghost btn-sm" aria-label="Ouvrir les devis"><nx-icon name="arrow-right" [size]="14" /></a>
      </header>
      @if (svc.loading()) {
        <nx-skeleton variant="block" [height]="150" />
      } @else if (f().total === 0) {
        <nx-empty icon="quote" title="Aucun devis" text="Les demandes de devis du portail client apparaîtront ici." />
      } @else {
        <div class="flex flex-1 items-center gap-4">
          <nx-funnel [stages]="f().stages" [width]="130" [height]="132" class="shrink-0" />
          <ul class="min-w-0 flex-1 space-y-2 text-[12.5px]">
            @for (s of f().stages; track s.label) {
              <li class="flex items-center gap-2"><i class="size-2.5 shrink-0 rounded-sm" [style.background]="s.color"></i><span class="flex-1 truncate text-muted">{{ s.label }}</span><span class="mono font-semibold text-ink">{{ s.value }}</span></li>
            }
          </ul>
        </div>
        <footer class="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-xs text-muted">
          <span>En cours : <strong class="mono text-ink">{{ f().openAmount | xof: 'compact' }}</strong></span>
          <span>Conversion : <strong class="mono text-ink">{{ f().conversion === null ? '—' : f().conversion + ' %' }}</strong></span>
        </footer>
      }
    </section>
  `,
})
export class DashQuotes {
  protected readonly svc = inject(DashboardService);
  protected readonly f = this.svc.funnel;
}

/** Documents, déclarations et validations nécessitant une action. */
@Component({
  selector: 'nx-dash-customs',
  imports: [...NX_UI, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad flex h-full flex-col">
      <header class="mb-2 flex items-center gap-2"><nx-icon name="shield-check" [size]="18" class="text-brand" /><h2 class="card-title">Customs & Compliance</h2></header>
      @if (svc.loading()) {
        <nx-skeleton [count]="3" />
      } @else if (svc.workItems().length === 0) {
        <nx-empty icon="shield-check" title="Rien à signaler" text="Aucun élément de douane ou de conformité n’est accessible avec votre profil." />
      } @else {
        <ul class="-mx-2 flex-1 divide-y divide-line">
          @for (w of svc.workItems(); track w.key) {
            <li>
              <a [routerLink]="w.link" class="flex items-center gap-3 rounded-lg px-2 py-2.5 transition hover:bg-surface-2">
                <nx-tone-icon [icon]="w.icon" [tone]="w.tone" [size]="34" />
                <span class="min-w-0 flex-1"><span class="block truncate text-[13px] font-medium text-ink">{{ w.label }}</span><span class="block truncate text-xs text-muted">{{ w.hint }}</span></span>
                <span class="mono text-lg font-bold" [style.color]="w.count > 0 ? color(w.tone) : 'var(--faint)'">{{ w.count }}</span>
              </a>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class DashCustoms {
  protected readonly svc = inject(DashboardService);
  protected readonly color = toneColor;
}

/** Répartition des dossiers actifs par mode de transport. */
@Component({
  selector: 'nx-dash-transport',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad flex h-full flex-col">
      <header class="mb-3 flex items-center gap-2"><nx-icon name="chart-pie" [size]="18" class="text-brand" /><h2 class="card-title">Transport Utilization</h2></header>
      @if (svc.loading()) {
        <nx-skeleton variant="block" [height]="140" />
      } @else if (u().total === 0) {
        <nx-empty icon="chart-pie" title="Aucun dossier actif" />
      } @else {
        <div class="flex flex-1 items-center gap-4">
          <nx-donut [slices]="u().slices" [size]="132" [thickness]="16" [centerValue]="u().total" centerLabel="dossiers" class="shrink-0" />
          <ul class="min-w-0 flex-1 space-y-2 text-[12.5px]">
            @for (s of u().slices; track s.label) {
              <li class="flex items-center gap-2"><i class="size-2.5 shrink-0 rounded-sm" [style.background]="s.color"></i><span class="flex-1 truncate text-muted">{{ s.label }}</span><span class="mono font-semibold text-ink">{{ share(s.value) }} %</span></li>
            }
          </ul>
        </div>
      }
    </section>
  `,
})
export class DashTransport {
  protected readonly svc = inject(DashboardService);
  protected readonly u = this.svc.utilization;
  protected share(v: number): number { return Math.round((v / Math.max(1, this.u().total)) * 100); }
}

/** Ponctualité mensuelle. */
@Component({
  selector: 'nx-dash-ontime',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad flex h-full flex-col">
      <header class="mb-1 flex items-start justify-between gap-2">
        <div class="flex items-center gap-2"><nx-icon name="chart-line" [size]="18" class="text-brand" /><h2 class="card-title">On-Time Performance</h2></div>
        <div class="text-right"><p class="mono text-lg font-bold leading-none text-ink">{{ rate() }}</p><p class="text-[11px] text-muted">30 derniers jours</p></div>
      </header>
      @if (svc.loading()) {
        <nx-skeleton variant="block" [height]="150" />
      } @else {
        <nx-line-chart [series]="series()" [labels]="o().labels" [height]="150" [format]="fmt" />
      }
    </section>
  `,
})
export class DashOnTime {
  protected readonly svc = inject(DashboardService);
  protected readonly o = this.svc.onTime;
  protected readonly fmt = (v: number): string => `${v} %`;
  protected readonly rate = computed(() => (this.o().rate30 === null ? '—' : `${this.o().rate30} %`));
  protected readonly series = computed<ChartSeries[]>(() => [{ name: 'Dans les délais', color: 'var(--brand)', data: this.o().values }]);
}
