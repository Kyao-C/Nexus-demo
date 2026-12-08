import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, linkedSignal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PLAN_BY_KEY } from '../../../../core/data/seed-catalog';
import { PageMetaService } from '../../../../core/services/nav.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { NX_UI, TabItem } from '../../../../shared/ui';
import { PlatformAnalyticsService } from '../../shared/platform-analytics.service';
import { TenantActionsService } from '../../shared/tenant-actions.service';
import { NxTenantActivityTab } from './activity-tab';
import { NxTenantIdentityTab } from './identity-tab';
import { NxTenantModulesTab } from './modules-tab';
import { NxTenantOverviewTab } from './overview-tab';
import { NxTenantSubscriptionTab } from './subscription-tab';
import { NxTenantUsersTab } from './users-tab';

const TAB_KEYS = ['overview', 'users', 'modules', 'subscription', 'identity', 'activity'];

/** Fiche d'une entreprise cliente : vue d'ensemble, utilisateurs, modules, abonnement, identité, activité. */
@Component({
  selector: 'nx-tenant-detail-page',
  imports: [RouterLink, DatePipe, ...NX_UI, NxTenantOverviewTab, NxTenantUsersTab, NxTenantModulesTab, NxTenantSubscriptionTab, NxTenantIdentityTab, NxTenantActivityTab],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page space-y-5">
      @if (platform.loading() && !tenant()) {
        <nx-skeleton variant="block" [height]="120" />
      } @else if (tenant(); as t) {
        <a routerLink="/platform/tenants" class="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink"><nx-icon name="arrow-left" [size]="14" />Toutes les entreprises</a>

        <header class="card card-pad flex flex-wrap items-center gap-4">
          <nx-tenant-logo [monogram]="t.branding.monogram" [color]="t.branding.primaryColor" [logoUrl]="t.branding.logoUrl" [size]="56" />
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="truncate text-xl font-bold text-ink">{{ t.name }}</h1>
              <nx-status kind="tenant" [value]="t.status" />
              <nx-badge tone="info">{{ planName() }}</nx-badge>
            </div>
            <p class="mt-1 text-[13px] text-muted">{{ t.legalName }} · {{ t.city }}, {{ t.country }} · client depuis le {{ t.createdAt | date:'dd MMM y' }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn btn-primary" (click)="actions.actAs(t)" [disabled]="t.status === 'suspended'" [title]="t.status === 'suspended' ? 'Entreprise suspendue' : 'Ouvrir l’espace de l’entreprise'"><nx-icon name="arrow-up-right" [size]="16" />Agir pour l’entreprise</button>
            @if (t.status === 'suspended') {
              <button type="button" class="btn btn-secondary" (click)="actions.setStatus(t, 'active')"><nx-icon name="play" [size]="16" />Activer</button>
            } @else {
              <button type="button" class="btn btn-danger" (click)="actions.setStatus(t, 'suspended')"><nx-icon name="pause" [size]="16" />Suspendre</button>
            }
          </div>
        </header>

        @if (t.status === 'suspended') {
          <div class="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger/5 p-4 text-[13px] text-ink" role="alert">
            <nx-icon name="ban" [size]="18" class="mt-0.5 text-danger" />
            <p><b>Entreprise suspendue.</b> Ses utilisateurs et son portail client n’ont plus accès à Kyao Nexus. Le MRR n’est plus comptabilisé. Réactivez l’entreprise pour rétablir l’accès.</p>
          </div>
        }

        <nx-tabs [tabs]="tabs()" [(active)]="active" />

        @switch (active()) {
          @case ('users') { <nx-tenant-users-tab [tenant]="t" /> }
          @case ('modules') { <nx-tenant-modules-tab [tenant]="t" (openSubscription)="active.set('subscription')" /> }
          @case ('subscription') { <nx-tenant-subscription-tab [tenant]="t" /> }
          @case ('identity') { <nx-tenant-identity-tab [tenant]="t" /> }
          @case ('activity') { <nx-tenant-activity-tab [tenant]="t" /> }
          @default { <nx-tenant-overview-tab [tenant]="t" /> }
        }
      } @else {
        <div class="card"><nx-empty icon="building2" title="Entreprise introuvable" text="Cette entreprise n’existe pas ou n’est plus disponible.">
          <a routerLink="/platform/tenants" class="btn btn-secondary btn-sm">Retour aux entreprises</a></nx-empty></div>
      }
    </div>
  `,
})
export class TenantDetailPage {
  readonly tenantId = input.required<string>();
  /** Onglet initial (`?tab=modules`). */
  readonly tab = input<string>();

  protected readonly platform = inject(PlatformService);
  protected readonly actions = inject(TenantActionsService);
  private readonly analytics = inject(PlatformAnalyticsService);
  private readonly pageMeta = inject(PageMetaService);

  protected readonly tenant = computed(() => this.platform.byId(this.tenantId()));
  protected readonly planName = computed(() => { const t = this.tenant(); return t ? PLAN_BY_KEY[t.plan].name : ''; });
  protected readonly active = linkedSignal(() => { const k = this.tab(); return k && TAB_KEYS.includes(k) ? k : 'overview'; });

  protected readonly tabs = computed<TabItem[]>(() => {
    const t = this.tenant();
    const id = this.tenantId();
    return [
      { key: 'overview', label: 'Vue d’ensemble', icon: 'layout-dashboard' },
      { key: 'users', label: 'Utilisateurs', icon: 'users', count: this.analytics.staffCount(id) },
      { key: 'modules', label: 'Modules souscrits', icon: 'boxes', count: t?.modules.length ?? 0 },
      { key: 'subscription', label: 'Abonnement', icon: 'credit-card' },
      { key: 'identity', label: 'Identité & marque', icon: 'palette' },
      { key: 'activity', label: 'Activité', icon: 'history' },
    ];
  });

  constructor() {
    this.platform.reloadStats();
    this.analytics.reload();
    effect(() => { const t = this.tenant(); untracked(() => this.pageMeta.set(t?.name ?? null)); });
    inject(DestroyRef).onDestroy(() => this.pageMeta.set(null));
  }
}
