import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MODULE_LABEL, PLANS } from '../../../core/data/seed-catalog';
import { ModuleKey } from '../../../core/models/auth.model';
import { PlanKey } from '../../../core/models/tenant.model';
import { PlatformService } from '../../../core/services/platform.service';
import { NX_UI } from '../../../shared/ui';
import { MODULE_INFO } from '../../tenant-admin/shared/module-info';

const PLAN_COLOR: Record<PlanKey, string> = { starter: '#94A3B8', business: '#2563EB', enterprise: '#0891B2' };
const MODULES = Object.keys(MODULE_LABEL) as ModuleKey[];

/** Plans & abonnements : comparatif des offres, répartition des entreprises et revenu récurrent par plan. */
@Component({
  selector: 'nx-plans-page',
  imports: [RouterLink, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page space-y-6">
      <nx-page-header eyebrow="Platform Administration" title="Plans & abonnements" subtitle="Offres commerciales Kyao Nexus, entreprises abonnées et revenu récurrent.">
        <a routerLink="/platform/tenants" [queryParams]="{ create: 1 }" class="btn btn-primary"><nx-icon name="plus" [size]="16" />Nouvelle entreprise</a>
      </nx-page-header>

      <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Indicateurs d’abonnement">
        <nx-stat label="MRR" [value]="(totals().mrr | xof:'compact')" icon="banknote" tone="success" hint="Entreprises non suspendues" />
        <nx-stat label="ARR estimé" [value]="(totals().mrr * 12 | xof:'compact')" icon="trending-up" tone="info" hint="MRR × 12" />
        <nx-stat label="Revenu moyen / entreprise" [value]="(arpa() | xof:'compact')" icon="gauge" tone="cyan" hint="Par mois" />
        <nx-stat label="Entreprises en essai" [value]="totals().trial" icon="hourglass" tone="warning" hint="Potentiel de conversion" />
      </section>

      <section class="grid gap-4 lg:grid-cols-3">
        @for (r of rows(); track r.plan.key) {
          <article class="card card-pad flex flex-col" [class.!border-brand]="r.plan.highlighted">
            <header class="flex items-center justify-between">
              <h2 class="flex items-center gap-2 text-base font-semibold text-ink"><span class="size-2.5 rounded-full" [style.background]="r.color"></span>{{ r.plan.name }}</h2>
              @if (r.plan.highlighted) { <nx-badge tone="info">Le plus choisi</nx-badge> }
            </header>
            <p class="mono mt-3 text-2xl font-bold text-ink">{{ r.plan.priceMonthlyXof | xof }}<span class="text-xs font-medium text-muted"> / mois</span></p>
            <p class="mt-1 text-xs text-muted">{{ r.plan.usersLimit }} utilisateurs · {{ r.plan.shipmentsLimit ? (r.plan.shipmentsLimit + ' dossiers / an') : 'dossiers illimités' }}</p>
            <ul class="mt-4 flex-1 space-y-2 text-[13px] text-muted">
              @for (f of r.plan.features; track f) { <li class="flex items-start gap-2"><nx-icon name="check" [size]="14" class="mt-0.5 shrink-0 text-success" />{{ f }}</li> }
            </ul>
            <dl class="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 text-center">
              <div><dt class="text-[11px] text-muted">Entreprises</dt><dd class="mono text-base font-semibold text-ink">{{ r.tenants.length }}</dd></div>
              <div><dt class="text-[11px] text-muted">MRR</dt><dd class="mono text-base font-semibold text-ink">{{ r.mrr | xof:'compact' }}</dd></div>
            </dl>
          </article>
        }
      </section>

      <section class="grid gap-4 xl:grid-cols-3">
        <div class="card card-pad xl:col-span-1">
          <h2 class="card-title">Revenu récurrent par plan</h2><p class="card-sub">Part du MRR total</p>
          <div class="mt-4 flex items-center gap-5">
            <nx-donut [slices]="slices()" [size]="140" [thickness]="18" [centerValue]="(totals().mrr | xof:'compact')" centerLabel="MRR" />
            <ul class="min-w-0 flex-1 space-y-3 text-[13px]">
              @for (r of rows(); track r.plan.key) {
                <li><div class="mb-1 flex justify-between"><span class="text-ink">{{ r.plan.name }}</span><span class="mono text-xs text-muted">{{ r.share }} %</span></div><nx-progress [value]="r.share" [color]="r.color" /></li>
              }
            </ul>
          </div>
        </div>
        <div class="card card-pad xl:col-span-2">
          <h2 class="card-title">Modules inclus par plan</h2><p class="card-sub">Matrice des droits d’accès commerciaux</p>
          <div class="mt-3 overflow-x-auto">
            <table class="table-x">
              <thead><tr><th>Module</th>@for (p of plans; track p.key) { <th class="text-center">{{ p.name }}</th> }</tr></thead>
              <tbody>
                @for (m of modules; track m.key) {
                  <tr><td><span class="flex items-center gap-2"><nx-icon [name]="m.icon" [size]="15" class="text-brand" /><span class="text-ink">{{ m.label }}</span></span></td>
                    @for (p of plans; track p.key) {
                      <td class="text-center">@if (p.modules.includes(m.key)) { <nx-icon name="circle-check" [size]="17" class="text-success" /> } @else { <span class="text-faint">—</span> }</td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section class="card card-pad">
        <h2 class="card-title">Entreprises par plan</h2><p class="card-sub mb-4">Cliquez sur une entreprise pour ouvrir sa fiche et gérer son abonnement.</p>
        <div class="grid gap-4 md:grid-cols-3">
          @for (r of rows(); track r.plan.key) {
            <div>
              <h3 class="mb-2 flex items-center gap-2 text-[13px] font-semibold text-ink"><span class="size-2 rounded-full" [style.background]="r.color"></span>{{ r.plan.name }} <span class="mono text-muted">({{ r.tenants.length }})</span></h3>
              <ul class="space-y-2">
                @for (t of r.tenants; track t.id) {
                  <li><a [routerLink]="['/platform/tenants', t.id]" [queryParams]="{ tab: 'subscription' }" class="flex items-center gap-3 rounded-xl border border-line p-2.5 transition-colors hover:bg-surface-2">
                    <nx-tenant-logo [monogram]="t.branding.monogram" [color]="t.branding.primaryColor" [logoUrl]="t.branding.logoUrl" [size]="30" />
                    <span class="min-w-0 flex-1"><b class="block truncate text-[13px] text-ink">{{ t.name }}</b><span class="mono text-xs text-muted">{{ t.mrrXof | xof:'compact' }} / mois</span></span>
                    <nx-status kind="tenant" [value]="t.status" /></a></li>
                } @empty { <li class="rounded-xl border border-dashed border-line p-3 text-center text-xs text-muted">Aucune entreprise</li> }
              </ul>
            </div>
          }
        </div>
      </section>
    </div>
  `,
})
export class PlansPage {
  private readonly platform = inject(PlatformService);

  protected readonly plans = PLANS;
  protected readonly modules = MODULES.map((key) => ({ key, label: MODULE_LABEL[key], icon: MODULE_INFO[key].icon }));
  protected readonly totals = this.platform.totals;
  protected readonly rows = computed(() => {
    const total = this.totals().mrr;
    return PLANS.map((plan) => {
      const tenants = this.platform.tenants().filter((t) => t.plan === plan.key);
      const mrr = tenants.filter((t) => t.status !== 'suspended').reduce((n, t) => n + t.mrrXof, 0);
      return { plan, tenants, mrr, color: PLAN_COLOR[plan.key], share: total ? Math.round((mrr / total) * 100) : 0 };
    });
  });
  protected readonly slices = computed(() => this.rows().filter((r) => r.mrr > 0).map((r) => ({ label: r.plan.name, value: r.mrr, color: r.color })));
  protected readonly arpa = computed(() => {
    const paying = this.platform.tenants().filter((t) => t.status !== 'suspended');
    return paying.length ? Math.round(this.totals().mrr / paying.length) : 0;
  });
}
