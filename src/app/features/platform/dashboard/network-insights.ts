import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MODULE_LABEL, PLANS } from '../../../core/data/seed-catalog';
import { ModuleKey } from '../../../core/models/auth.model';
import { PlatformService } from '../../../core/services/platform.service';
import { NX_UI } from '../../../shared/ui';
import { PlatformAnalyticsService } from '../shared/platform-analytics.service';
import { MODULE_INFO } from '../../tenant-admin/shared/module-info';

const PLAN_COLOR: Record<string, string> = { starter: '#94A3B8', business: '#2563EB', enterprise: '#0891B2' };

/** Répartition des entreprises par plan (donut) avec MRR associé. */
@Component({
  selector: 'nx-plan-split-card',
  imports: [...NX_UI, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad h-full">
      <header class="flex items-start justify-between gap-3">
        <div><h2 class="card-title">Répartition par plan</h2><p class="card-sub">Entreprises et revenu récurrent</p></div>
        <a routerLink="/platform/plans" class="btn btn-ghost btn-sm">Plans<nx-icon name="arrow-right" [size]="14" /></a>
      </header>
      <div class="mt-4 flex flex-wrap items-center gap-5">
        <nx-donut [slices]="slices()" [size]="150" [thickness]="18" [centerValue]="total()" centerLabel="entreprises" />
        <ul class="min-w-0 flex-1 space-y-2.5 text-[13px]">
          @for (r of rows(); track r.key) {
            <li class="flex items-center gap-2"><span class="size-2.5 rounded-full" [style.background]="r.color"></span><span class="flex-1 text-ink">{{ r.name }}</span><span class="mono font-semibold">{{ r.count }}</span><span class="mono w-24 text-right text-xs text-muted">{{ r.mrr | xof:'compact' }}</span></li>
          }
        </ul>
      </div>
    </section>
  `,
})
export class NxPlanSplitCard {
  private readonly platform = inject(PlatformService);
  protected readonly rows = computed(() =>
    PLANS.map((p) => {
      const list = this.platform.tenants().filter((t) => t.plan === p.key);
      return { key: p.key, name: p.name, color: PLAN_COLOR[p.key], count: list.length, mrr: list.filter((t) => t.status !== 'suspended').reduce((n, t) => n + t.mrrXof, 0) };
    }),
  );
  protected readonly slices = computed(() => this.rows().filter((r) => r.count > 0).map((r) => ({ label: r.name, value: r.count, color: r.color })));
  protected readonly total = computed(() => this.platform.tenants().length);
}

/** Utilisation des licences utilisateurs par entreprise. */
@Component({
  selector: 'nx-license-usage-card',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad h-full">
      <h2 class="card-title">Utilisation des licences</h2>
      <p class="card-sub">Utilisateurs actifs vs limite du plan</p>
      <ul class="mt-4 space-y-4">
        @for (r of rows(); track r.id) {
          <li>
            <div class="mb-1.5 flex items-center justify-between gap-2 text-[13px]">
              <span class="flex min-w-0 items-center gap-2"><nx-tenant-logo [monogram]="r.monogram" [color]="r.color" [logoUrl]="r.logo" [size]="22" /><span class="truncate font-medium text-ink">{{ r.name }}</span></span>
              <span class="mono shrink-0 text-xs"><b class="text-ink">{{ r.users }}</b><span class="text-muted"> / {{ r.limit }}</span></span>
            </div>
            <nx-progress [value]="r.pct" [color]="r.pct >= 90 ? 'var(--danger)' : r.pct >= 75 ? 'var(--warning)' : 'var(--brand)'" />
          </li>
        } @empty { <li><nx-empty icon="users" title="Aucune entreprise" /></li> }
      </ul>
    </section>
  `,
})
export class NxLicenseUsageCard {
  private readonly platform = inject(PlatformService);
  private readonly analytics = inject(PlatformAnalyticsService);
  protected readonly rows = computed(() =>
    this.platform.tenants().map((t) => {
      const users = this.analytics.staffCount(t.id);
      return { id: t.id, name: t.name, monogram: t.branding.monogram, color: t.branding.primaryColor, logo: t.branding.logoUrl, users, limit: t.usersLimit, pct: Math.min(100, Math.round((users / Math.max(1, t.usersLimit)) * 100)) };
    }),
  );
}

/** Modules Nexus les plus souscrits. */
@Component({
  selector: 'nx-top-modules-card',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad h-full">
      <h2 class="card-title">Modules les plus souscrits</h2>
      <p class="card-sub">Entreprises ayant activé le module</p>
      <ul class="mt-4 space-y-3.5">
        @for (m of rows(); track m.key) {
          <li class="flex items-center gap-3">
            <nx-tone-icon [icon]="m.icon" tone="info" [size]="32" />
            <div class="min-w-0 flex-1">
              <div class="mb-1 flex justify-between text-[13px]"><span class="truncate font-medium text-ink">{{ m.label }}</span><span class="mono text-xs text-muted">{{ m.count }} / {{ total() }}</span></div>
              <nx-progress [value]="m.pct" />
            </div>
          </li>
        }
      </ul>
    </section>
  `,
})
export class NxTopModulesCard {
  private readonly platform = inject(PlatformService);
  protected readonly total = computed(() => this.platform.tenants().length);
  protected readonly rows = computed(() => {
    const tenants = this.platform.tenants();
    return (Object.keys(MODULE_LABEL) as ModuleKey[])
      .map((key) => {
        const count = tenants.filter((t) => t.modules.includes(key)).length;
        return { key, label: MODULE_LABEL[key], icon: MODULE_INFO[key].icon, count, pct: tenants.length ? Math.round((count / tenants.length) * 100) : 0 };
      })
      .sort((a, b) => b.count - a.count);
  });
}
