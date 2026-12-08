import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PLAN_BY_KEY } from '../../../core/data/seed-catalog';
import { Tenant } from '../../../core/models/tenant.model';
import { PlatformService } from '../../../core/services/platform.service';
import { Column, NX_UI } from '../../../shared/ui';
import { NxActivityFeed } from '../shared/activity-feed';
import { PlatformAnalyticsService } from '../shared/platform-analytics.service';
import { TenantActionsService } from '../shared/tenant-actions.service';
import { NxNetworkGrowthCard } from './network-growth-card';
import { NxLicenseUsageCard, NxPlanSplitCard, NxTopModulesCard } from './network-insights';

@Component({
  selector: 'nx-platform-dashboard',
  imports: [RouterLink, ...NX_UI, NxActivityFeed, NxNetworkGrowthCard, NxPlanSplitCard, NxLicenseUsageCard, NxTopModulesCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page space-y-6">
      <nx-page-header eyebrow="Kyao Consulting · Platform Administration" title="Vue d’ensemble de la plateforme" subtitle="Pilotage du réseau d’entreprises clientes, des abonnements et de l’usage.">
        <a routerLink="/platform/activity" class="btn btn-secondary"><nx-icon name="history" [size]="16" />Historique</a>
        <a routerLink="/platform/tenants" [queryParams]="{ create: 1 }" class="btn btn-primary"><nx-icon name="plus" [size]="16" />Nouvelle entreprise</a>
      </nx-page-header>

      <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Indicateurs clés">
        <nx-stat label="Entreprises actives" [value]="totals().active" icon="building2" tone="success" [hint]="totals().tenants + ' entreprises au total'" />
        <nx-stat label="Entreprises en essai" [value]="totals().trial" icon="hourglass" tone="warning" hint="Conversion à suivre" />
        <nx-stat label="Entreprises suspendues" [value]="totals().suspended" icon="ban" [tone]="totals().suspended ? 'danger' : 'neutral'" [upIsGood]="false" hint="Accès bloqué pour leurs utilisateurs" />
        <nx-stat label="Utilisateurs" [value]="totals().users" icon="users" tone="info" [hint]="licenseHint()" />
        <nx-stat label="Dossiers gérés" [value]="totals().shipments" icon="package" tone="cyan" [delta]="momDelta()" [spark]="networkMonthly()" [hint]="openShipments() + ' dossiers ouverts'" />
        <nx-stat label="MRR" [value]="(totals().mrr | xof:'compact')" icon="banknote" tone="success" [hint]="'ARR ≈ ' + (totals().mrr * 12 | xof:'compact')" />
        <nx-stat label="Créances clients (réseau)" [value]="(totals().receivables | xof:'compact')" icon="wallet" tone="warning" hint="Factures émises non soldées" />
        <nx-stat label="Taux d’usage des licences" [value]="licensePct()" unit="%" icon="gauge" tone="violet" hint="Utilisateurs / limites des plans" />
      </section>

      <section class="grid gap-4 xl:grid-cols-3">
        <div class="xl:col-span-2"><nx-network-growth-card [growth]="analytics.growth()" [labels]="monthLabels()" [loading]="analytics.loading()" /></div>
        <nx-plan-split-card />
      </section>

      <section class="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <nx-license-usage-card />
        <nx-top-modules-card />
        <div class="card card-pad lg:col-span-2 xl:col-span-1">
          <header class="mb-3 flex items-center justify-between"><div><h2 class="card-title">Activité récente</h2><p class="card-sub">Dernières actions d’administration</p></div>
            <a routerLink="/platform/activity" class="btn btn-ghost btn-sm">Tout voir</a></header>
          <nx-activity-feed [items]="platform.activity()" [limit]="6" />
        </div>
      </section>

      <section>
        <header class="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h2 class="card-title">Entreprises clientes</h2><p class="card-sub">Accès rapide pour agir au nom d’une entreprise</p></div>
          <a routerLink="/platform/tenants" class="btn btn-secondary btn-sm">Gérer les entreprises<nx-icon name="arrow-right" [size]="14" /></a></header>
        <nx-table [columns]="columns" [rows]="platform.tenants()" [loading]="platform.loading()" [pageSize]="10" [clickable]="true" searchPlaceholder="Rechercher une entreprise…" (rowClick)="open($event)">
          <ng-template nxCell="name" let-t>
            <span class="flex items-center gap-3"><nx-tenant-logo [monogram]="t.branding.monogram" [color]="t.branding.primaryColor" [logoUrl]="t.branding.logoUrl" [size]="32" />
              <span class="min-w-0"><b class="block truncate text-ink">{{ t.name }}</b><span class="block truncate text-xs text-muted">{{ t.city }}, {{ t.country }}</span></span></span>
          </ng-template>
          <ng-template nxCell="status" let-t><nx-status kind="tenant" [value]="t.status" /></ng-template>
          <ng-template nxCell="plan" let-t><nx-badge tone="info">{{ planName(t) }}</nx-badge></ng-template>
          <ng-template nxCell="users" let-t><span class="mono text-[13px]"><b>{{ usersOf(t) }}</b><span class="text-muted"> / {{ t.usersLimit }}</span></span></ng-template>
          <ng-template nxCell="mrr" let-t><span class="mono text-[13px]">{{ t.mrrXof | xof:'compact' }}</span></ng-template>
          <ng-template nxCell="actions" let-t>
            <span class="flex justify-end gap-1.5">
              <button type="button" class="btn btn-soft btn-sm" (click)="$event.stopPropagation(); actAs(t)"><nx-icon name="arrow-up-right" [size]="14" />Agir pour l’entreprise</button>
            </span>
          </ng-template>
        </nx-table>
      </section>
    </div>
  `,
})
export class PlatformDashboard {
  protected readonly platform = inject(PlatformService);
  protected readonly analytics = inject(PlatformAnalyticsService);
  private readonly actions = inject(TenantActionsService);
  private readonly router = inject(Router);

  protected readonly totals = this.platform.totals;
  protected readonly monthLabels = computed(() => this.analytics.months().map((m) => m.label));
  protected readonly networkMonthly = computed(() => {
    const g = this.analytics.growth();
    return this.analytics.months().map((_, i) => g.reduce((n, t) => n + t.monthly[i], 0));
  });
  protected readonly momDelta = computed(() => {
    const s = this.networkMonthly();
    const [prev, cur] = [s[s.length - 2] ?? 0, s[s.length - 1] ?? 0];
    return prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null;
  });
  protected readonly openShipments = computed(() => this.platform.stats().reduce((n, s) => n + s.openShipments, 0));
  protected readonly licensePct = computed(() => {
    const active = this.platform.tenants().filter((t) => t.status !== 'suspended');
    const limit = active.reduce((n, t) => n + t.usersLimit, 0);
    return limit ? Math.round((active.reduce((n, t) => n + this.analytics.staffCount(t.id), 0) / limit) * 100) : 0;
  });
  protected readonly licenseHint = computed(() => `${this.platform.tenants().reduce((n, t) => n + t.usersLimit, 0)} licences disponibles`);

  protected readonly columns: Column<Tenant>[] = [
    { key: 'name', label: 'Entreprise', value: (t) => t.name, sortable: true },
    { key: 'status', label: 'Statut', value: (t) => t.status, sortable: true, hideBelow: 'sm' },
    { key: 'plan', label: 'Plan', value: (t) => t.plan, sortable: true, hideBelow: 'md' },
    { key: 'users', label: 'Utilisateurs', value: (t) => this.usersOf(t), sortable: true, hideBelow: 'md' },
    { key: 'mrr', label: 'MRR', value: (t) => t.mrrXof, sortable: true, align: 'right', hideBelow: 'lg' },
    { key: 'actions', label: '', align: 'right' },
  ];

  constructor() { this.analytics.reload(); this.platform.reloadStats(); }

  protected planName(t: Tenant): string { return PLAN_BY_KEY[t.plan].name; }
  protected usersOf(t: Tenant): number { return this.analytics.staffCount(t.id); }
  protected open(t: Tenant): void { void this.router.navigate(['/platform/tenants', t.id]); }
  protected actAs(t: Tenant): void { this.actions.actAs(t); }
}
