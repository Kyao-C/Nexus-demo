import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NX_UI } from '../../shared/ui';
import { AuthService } from '../../core/services/auth.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { RoleKey } from '../../core/models/auth.model';
import { DashboardService } from './dashboard.service';
import { DashKpis } from './dash-kpis';
import { DashShipments } from './dash-shipments';
import { DashMap } from './dash-map';
import { DashCustoms, DashOnTime, DashQuotes, DashTransport } from './dash-cards';
import { DashActivity, DashHealth, DashIntegrations } from './dash-activity';

const SUBTITLE: Partial<Record<RoleKey, string>> = {
  general_manager: 'Vue exécutive : activité, trésorerie et conformité de l’entreprise en un coup d’œil.',
  operations_director: 'Pilotez les expéditions, les délais et les points de blocage en cours.',
  transit_manager: 'Dossiers de votre équipe, formalités douanières et validations à traiter.',
  transit_agent: 'Vos dossiers en cours, les formalités à accomplir et les échéances proches.',
  finance_manager: 'Chiffre d’affaires, marges et dossiers à facturer ou à encaisser.',
  sales_manager: 'Pipeline commercial, demandes de devis et activité de vos clients.',
  compliance_officer: 'Validations, documents sensibles et conformité des opérations.',
  tenant_admin: 'Synthèse de l’activité de votre entreprise et de ses intégrations.',
  platform_admin: 'Vue de l’entreprise sélectionnée.',
};

/** Tableau de bord exécutif : assemble les cartes selon les modules souscrits et les droits du profil. */
@Component({
  selector: 'nx-dashboard-page',
  imports: [...NX_UI, RouterLink, DatePipe, DashKpis, DashShipments, DashMap, DashQuotes, DashCustoms, DashTransport, DashOnTime, DashActivity, DashIntegrations, DashHealth],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page space-y-4">
      <nx-page-header [eyebrow]="tenantName()" title="Tableau de bord" [subtitle]="subtitle()">
        <span class="hidden text-xs text-muted md:inline">{{ svc.today() | date: 'EEEE d MMMM y' }}</span>
        @if (svc.canCreate()) { <a routerLink="/app/operations/shipments/new" class="btn btn-primary"><nx-icon name="plus" [size]="16" />Nouveau dossier</a> }
        @if (svc.canPerformance()) { <a routerLink="/app/performance" class="btn btn-secondary"><nx-icon name="gauge" [size]="16" />Performance</a> }
      </nx-page-header>

      @if (svc.canOps()) {
        <nx-dash-kpis />
        <div class="grid items-stretch gap-4 xl:grid-cols-[minmax(0,13fr)_minmax(0,10fr)]">
          <nx-dash-shipments />
          <nx-dash-map />
        </div>
      } @else {
        <section class="card">
          <nx-empty icon="package" title="Nexus Operations indisponible" text="Ce module n’est pas activé pour votre entreprise ou n’est pas accessible avec votre profil. Contactez votre administrateur." />
        </section>
      }

      <div class="grid gap-4 grid-cols-[repeat(auto-fit,minmax(17rem,1fr))]">
        @if (svc.canQuotes()) { <nx-dash-quotes /> }
        @if (svc.workItems().length) { <nx-dash-customs /> }
        @if (svc.canOps()) { <nx-dash-transport /><nx-dash-ontime /> }
      </div>

      <div class="grid items-stretch gap-4 xl:grid-cols-3">
        @if (svc.canAudit()) { <nx-dash-activity /> }
        <nx-dash-integrations />
        <nx-dash-health />
      </div>
    </div>
  `,
})
export class DashboardPage {
  protected readonly svc = inject(DashboardService);
  private readonly auth = inject(AuthService);
  private readonly ctx = inject(TenantContextService);

  protected readonly tenantName = computed(() => this.ctx.tenant()?.name ?? 'Kyao Nexus');
  protected readonly subtitle = computed(() => SUBTITLE[this.auth.role()?.key ?? 'tenant_admin'] ?? 'Synthèse de l’activité de votre entreprise.');
}
