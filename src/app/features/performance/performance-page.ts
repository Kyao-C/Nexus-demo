import { ChangeDetectionStrategy, Component, DOCUMENT, inject, signal } from '@angular/core';
import { NX_UI } from '../../shared/ui';
import { AuditService } from '../../core/services/audit-notification-identity.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/ui.service';
import { PerformanceAnalyticsService } from './performance-analytics.service';
import { PerfFilters } from './perf-filters';
import { PerfKpis } from './perf-kpis';
import { PerfSummary } from './perf-summary';
import { PerfComparison } from './perf-comparison';
import { PerfCharts } from './perf-charts';
import { PerfAgencies } from './perf-agencies';
import { PerfAgents, PerfClients } from './perf-people';

type View = 'executive' | 'detail';

/** Nexus Performance : pilotage stratégique destiné à la direction. */
@Component({
  selector: 'nx-performance-page',
  imports: [...NX_UI, PerfFilters, PerfKpis, PerfSummary, PerfComparison, PerfCharts, PerfAgencies, PerfAgents, PerfClients],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page space-y-5">
      <nx-page-header eyebrow="Nexus Performance" title="Pilotage de la performance" subtitle="Indicateurs stratégiques calculés à partir des dossiers, dépenses et factures de Nexus Operations.">
        <div class="no-print inline-flex rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="Mode d’affichage">
          <button type="button" class="chip !border-0" [class.active]="view() === 'executive'" (click)="view.set('executive')"><nx-icon name="gauge" [size]="14" />Vue direction</button>
          <button type="button" class="chip !border-0" [class.active]="view() === 'detail'" (click)="view.set('detail')"><nx-icon name="layout-grid" [size]="14" />Vue détaillée</button>
        </div>
        <button type="button" class="btn btn-secondary no-print" (click)="print()"><nx-icon name="printer" [size]="16" />Imprimer</button>
        <button type="button" class="btn btn-primary no-print" (click)="exportCsv()"><nx-icon name="download" [size]="16" />Exporter (CSV)</button>
      </nx-page-header>

      <nx-perf-filters />
      <nx-perf-kpis />

      <div class="grid items-start gap-4 xl:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <nx-perf-summary />
        <nx-perf-comparison />
      </div>

      @if (view() === 'detail') {
        <nx-perf-charts />
        <nx-perf-agencies />
        <div class="grid items-start gap-4 2xl:grid-cols-2">
          <nx-perf-agents />
          <nx-perf-clients />
        </div>
      } @else {
        <section class="card card-pad no-print flex flex-wrap items-center justify-between gap-3">
          <p class="text-[13px] text-muted">La vue direction synthétise l’essentiel. Passez à la vue détaillée pour les courbes, les agences, les agents et les clients.</p>
          <button type="button" class="btn btn-soft btn-sm" (click)="view.set('detail')"><nx-icon name="chart-line" [size]="14" />Afficher le détail</button>
        </section>
      }
    </div>
  `,
})
export class PerformancePage {
  private readonly svc = inject(PerformanceAnalyticsService);
  private readonly toast = inject(ToastService);
  private readonly audit = inject(AuditService);
  private readonly auth = inject(AuthService);
  private readonly doc = inject(DOCUMENT);

  protected readonly view = signal<View>('executive');

  protected exportCsv(): void {
    const csv = '\uFEFF' + this.svc.exportCsv();
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = this.doc.createElement('a');
    const tenant = this.auth.tenantId() ?? 'tenant';
    link.href = url;
    link.download = `kyao-nexus-performance-${tenant}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.audit.log({ action: 'Export du rapport de performance', resourceType: 'rapport', resourceId: 'performance', resourceLabel: `Performance — ${this.svc.report().periodLabel}`, context: 'Format CSV' });
    this.toast.success('Export généré', 'Le rapport de performance a été téléchargé au format CSV.');
  }

  protected print(): void {
    this.view.set('detail');
    this.toast.info('Impression', 'Ouverture de la boîte de dialogue d’impression…');
    setTimeout(() => window.print(), 250);
  }
}
