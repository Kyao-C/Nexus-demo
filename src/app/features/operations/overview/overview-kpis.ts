import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { NX_UI } from '../../../shared/ui';
import { OperationsAnalyticsService } from './operations-analytics.service';

/** Rangée d'indicateurs clés de la vue d'ensemble (sparklines calculées sur les six derniers mois). */
@Component({
  selector: 'nx-overview-kpis',
  imports: [...NX_UI, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <a routerLink="/app/operations/shipments" [queryParams]="{ view: 'active' }" class="kpi-link" aria-label="Voir les dossiers actifs">
        <nx-stat label="Dossiers actifs" [value]="k().active" icon="package" tone="info" [spark]="k().sparkActive" [hint]="k().total + ' dossiers au total'" />
      </a>
      <div class="kpi-link">
        <nx-stat label="Dossiers en attente" [value]="k().pending" icon="hourglass" tone="warning" [spark]="k().sparkPending" hint="Brouillons, ouverts et suspendus" />
      </div>
      <a routerLink="/app/operations/shipments" [queryParams]="{ view: 'late' }" class="kpi-link" aria-label="Voir les dossiers en retard">
        <nx-stat label="Dossiers en retard" [value]="k().late" icon="triangle-alert" tone="danger" [spark]="k().sparkLate" [upIsGood]="false" [hint]="k().urgent + ' urgent(s) à traiter'" />
      </a>
      <a routerLink="/app/operations/shipments" [queryParams]="{ view: 'closed' }" class="kpi-link" aria-label="Voir les dossiers clôturés">
        <nx-stat label="Dossiers clôturés" [value]="k().closed" icon="check-check" tone="success" [spark]="k().sparkClosed" [delta]="k().closedDelta" [hint]="k().closed30 + ' sur 30 jours'" />
      </a>
      <a routerLink="/app/operations/tracking" class="kpi-link" aria-label="Suivre les expéditions">
        <nx-stat label="Expéditions en cours" [value]="k().shipmentsInProgress" icon="truck" tone="cyan" [spark]="k().sparkInProgress" [hint]="k().inTransit + ' en transit'" />
      </a>
      <a routerLink="/app/operations/expenses" class="kpi-link" aria-label="Voir les dépenses">
        <nx-stat label="Dépenses du mois" [value]="k().expensesMonthXof | xof: 'compact'" icon="wallet" tone="violet" [spark]="k().sparkExpenses" [delta]="k().expensesDelta" [upIsGood]="false" hint="vs même période du mois dernier" />
      </a>
      @if (canFinance()) {
        <a routerLink="/app/operations/invoices" class="kpi-link" aria-label="Voir la facturation">
          <nx-stat label="CA opérationnel (30 j)" [value]="k().revenue30dXof | xof: 'compact'" icon="circle-dollar-sign" tone="success" [spark]="k().sparkRevenue" [delta]="k().revenueDelta" hint="Factures émises" />
        </a>
        <a routerLink="/app/operations/invoices" class="kpi-link" aria-label="Voir les créances">
          <nx-stat label="Créances en cours" [value]="k().receivablesXof | xof: 'compact'" icon="banknote" tone="warning" [hint]="(k().overdueXof | xof: 'compact') + ' échus'" />
        </a>
      } @else {
        <div class="kpi-link">
          <nx-stat label="Dossiers urgents" [value]="k().urgent" icon="flame" tone="danger" hint="Priorité urgente, non clôturés" />
        </div>
      }
    </div>
  `,
  styles: `
    .kpi-link { display: block; border-radius: 1rem; transition: transform 0.15s ease, box-shadow 0.15s ease; }
    a.kpi-link:hover { transform: translateY(-2px); }
    a.kpi-link:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
  `,
})
export class OverviewKpis {
  private readonly analytics = inject(OperationsAnalyticsService);
  private readonly auth = inject(AuthService);
  protected readonly k = this.analytics.kpi;
  protected readonly canFinance = computed(() => this.auth.can('finance:read'));
}
