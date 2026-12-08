import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { OperationsService } from '../../core/services/operations.service';
import { ToastService } from '../../core/services/ui.service';
import { NX_UI } from '../../shared/ui';
import { downloadCsv } from '../operations/common/ops-utils';
import { FinanceCash } from './finance-cash';
import { FinancePeriod, FinanceService } from './finance.service';
import { FinanceReceivables } from './finance-receivables';

const PERIODS: { key: FinancePeriod; label: string }[] = [{ key: 30, label: '30 jours' }, { key: 90, label: '90 jours' }, { key: 365, label: '12 mois' }];

/** Cockpit financier : CA, marge, créances, DSO, vieillissement, trésorerie prévisionnelle. */
@Component({
  selector: 'nx-finance-page',
  imports: [...NX_UI, RouterLink, FinanceReceivables, FinanceCash],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Finance" title="Pilotage financier" subtitle="Chiffre d’affaires, marge, créances et trésorerie du tenant — calculés sur vos factures et dépenses.">
        <div class="inline-flex rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="Période">
          @for (p of periods; track p.key) {
            <button type="button" class="btn btn-sm" [class.btn-soft]="fin.period() === p.key" [class.btn-ghost]="fin.period() !== p.key" (click)="fin.period.set(p.key)">{{ p.label }}</button>
          }
        </div>
        <button type="button" class="btn btn-secondary" (click)="exportCsv()"><nx-icon name="download" [size]="16" />Exporter</button>
        <a class="btn btn-secondary" routerLink="/app/operations/expenses"><nx-icon name="receipt" [size]="16" />Dépenses</a>
        <a class="btn btn-primary" routerLink="/app/operations/invoices"><nx-icon name="banknote" [size]="16" />Facturation</a>
      </nx-page-header>

      @if (ops.loading()) {
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"><nx-skeleton variant="block" [height]="110" /><nx-skeleton variant="block" [height]="110" /><nx-skeleton variant="block" [height]="110" /><nx-skeleton variant="block" [height]="110" /><nx-skeleton variant="block" [height]="110" /></div>
        <div class="mt-5"><nx-skeleton variant="block" [height]="320" /></div>
      } @else {
        <div class="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          <nx-stat label="Chiffre d’affaires" [value]="k().revenue | xof: 'compact'" icon="chart-line" tone="info" [delta]="k().revenueDelta" [hint]="periodHint()" />
          <nx-stat label="Dépenses" [value]="k().expenses | xof: 'compact'" icon="receipt" tone="warning" [delta]="k().expensesDelta" [upIsGood]="false" [hint]="periodHint()" />
          <nx-stat label="Marge brute" [value]="k().margin | xof: 'compact'" icon="coins" [tone]="k().margin >= 0 ? 'success' : 'danger'" [delta]="k().marginDelta" [hint]="k().marginRate + ' % du CA'" />
          <nx-stat label="Créances clients" [value]="k().receivables | xof: 'compact'" icon="wallet" tone="cyan" [hint]="k().overdueRate + ' % échues'" />
          <nx-stat label="En retard" [value]="k().overdue | xof: 'compact'" icon="triangle-alert" tone="danger" [hint]="k().overdueCount + ' facture(s) échue(s)'" />
          <nx-stat label="DSO" [value]="k().dso" unit="jours" icon="clock" [tone]="k().dso > 60 ? 'warning' : 'success'" hint="Délai moyen d’encaissement" />
        </div>
        <div class="space-y-5">
          <nx-finance-receivables [canWrite]="canWrite()" />
          <nx-finance-cash />
        </div>
      }
    </div>
  `,
})
export class FinancePage {
  protected readonly fin = inject(FinanceService);
  protected readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  protected readonly periods = PERIODS;
  protected readonly k = this.fin.kpis;
  protected readonly canWrite = computed(() => this.auth.can('finance:write'));
  protected readonly periodHint = computed(() => `vs ${PERIODS.find((p) => p.key === this.fin.period())?.label} précédents`);

  protected exportCsv(): void {
    const rows = this.fin.priorityInvoices().map((o) => [o.invoice.number, o.clientName, o.shipmentRef, o.invoice.dueAt, o.daysOverdue, o.rest]);
    if (!rows.length) { this.toast.info('Rien à exporter', 'Aucune facture en retard à exporter.'); return; }
    downloadCsv('factures-en-retard.csv', ['Facture', 'Client', 'Dossier', 'Échéance', 'Jours de retard', 'Reste dû (FCFA)'], rows);
    this.toast.success('Export généré', `${rows.length} facture(s) en retard exportée(s) au format CSV.`);
  }
}
