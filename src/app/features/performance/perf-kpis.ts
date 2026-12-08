import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NX_UI, formatXof } from '../../shared/ui';
import { PerformanceAnalyticsService } from './performance-analytics.service';
import { formatDays, formatPct } from './perf-format';

/** Les huit indicateurs clés, avec variation par rapport à la période précédente. */
@Component({
  selector: 'nx-perf-kpis',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (svc.loading()) {
      <nx-skeleton variant="cards" [count]="4" />
    } @else {
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <nx-stat label="Chiffre d’affaires" icon="banknote" tone="info" [value]="xof(r().cur.revenue)" [delta]="d('revenue')" [spark]="r().series.revenue" hint="vs période précédente" />
        <nx-stat label="Marge brute" icon="piggy-bank" tone="success" [value]="xof(r().cur.margin)" [delta]="d('margin')" [spark]="r().series.margin" [hint]="'Taux de marge ' + pct(r().cur.marginRate)" />
        <nx-stat label="Dossiers ouverts" icon="package" tone="cyan" [value]="r().cur.shipments" [delta]="d('shipments')" [spark]="totalByBucket()" [hint]="r().cur.active + ' actifs aujourd’hui'" />
        <nx-stat label="Coût moyen par dossier" icon="receipt" tone="warning" [value]="xof(r().cur.avgCost)" [delta]="d('avgCost')" [upIsGood]="false" hint="dépenses engagées / dossier" />
        <nx-stat label="Délai moyen de traitement" icon="timer" tone="violet" [value]="days(r().cur.avgLeadDays)" [delta]="d('avgLead')" [upIsGood]="false" [spark]="r().series.leadDays" hint="ouverture → clôture" />
        <nx-stat label="Dossiers dans les délais" icon="circle-check" tone="success" [value]="pct(r().cur.onTimeRate)" [hint]="onTimeHint()" />
        <nx-stat label="Productivité des agents" icon="users" tone="info" [value]="r().cur.perAgent" unit="dossiers / agent" [hint]="r().cur.agents + ' agents mobilisés'" />
        <nx-stat label="Créances clients" icon="wallet" tone="danger" [value]="xof(r().cur.receivables)" [hint]="xof(r().cur.overdue) + ' en retard'" />
      </div>
    }
  `,
})
export class PerfKpis {
  protected readonly svc = inject(PerformanceAnalyticsService);
  protected readonly r = this.svc.report;
  protected readonly xof = (v: number): string => formatXof(v, 'compact');
  protected readonly pct = formatPct;
  protected readonly days = formatDays;

  protected readonly totalByBucket = computed(() => {
    const t = this.r().series.byType;
    return t.import.map((_, i) => t.import[i] + t.export[i] + t.transport[i] + t.transit[i]);
  });

  protected d(key: string): number | null { return this.r().comparison.find((c) => c.key === key)?.delta ?? null; }

  protected onTimeHint(): string {
    const p = this.r().prev.onTimeRate;
    const c = this.r().cur.onTimeRate;
    return c !== null && p !== null ? `${c - p >= 0 ? '+' : ''}${Math.round((c - p) * 10) / 10} pts vs précédente` : 'dossiers échus livrés à temps';
  }
}
