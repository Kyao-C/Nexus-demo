import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { PLANS } from '../../../../core/data/seed-catalog';
import { PlanKey, Tenant } from '../../../../core/models/tenant.model';
import { NX_UI } from '../../../../shared/ui';
import { PlatformAnalyticsService } from '../../shared/platform-analytics.service';
import { TenantActionsService } from '../../shared/tenant-actions.service';

/** Onglet « Abonnement » : plan courant, comparaison et changement de plan avec confirmation. */
@Component({
  selector: 'nx-tenant-subscription-tab',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5">
      <div class="grid gap-4 sm:grid-cols-3">
        <nx-stat label="Tarif mensuel" [value]="(tenant().mrrXof | xof:'compact')" icon="banknote" tone="success" [hint]="'ARR ≈ ' + (tenant().mrrXof * 12 | xof:'compact')" />
        <nx-stat label="Licences utilisateurs" [value]="users()" [unit]="'/ ' + tenant().usersLimit" icon="users" tone="info" [hint]="pct() + ' % utilisées'" />
        <nx-stat label="Modules inclus" [value]="tenant().modules.length" unit="/ 6" icon="boxes" tone="cyan" hint="Selon le plan souscrit" />
      </div>
      <section class="card card-pad">
        <h3 class="card-title">Plan d’abonnement</h3>
        <p class="card-sub">Le changement est appliqué immédiatement et journalisé.</p>
        <div class="mt-4 grid gap-4 lg:grid-cols-3">
          @for (p of plans; track p.key) {
            <article class="flex flex-col rounded-2xl border p-4" [class.border-brand]="p.key === tenant().plan" [class.bg-brand-soft]="p.key === tenant().plan" [class.border-line]="p.key !== tenant().plan">
              <header class="flex items-center justify-between"><b class="text-[15px] text-ink">{{ p.name }}</b>
                @if (p.key === tenant().plan) { <nx-badge tone="success">Plan actuel</nx-badge> } @else if (p.highlighted) { <nx-badge tone="info">Populaire</nx-badge> }</header>
              <p class="mono mt-2 text-xl font-bold text-ink">{{ p.priceMonthlyXof | xof:'compact' }}<span class="text-xs font-medium text-muted"> / mois</span></p>
              <ul class="mt-3 flex-1 space-y-1.5 text-[13px] text-muted">
                @for (f of p.features; track f) { <li class="flex items-start gap-2"><nx-icon name="check" [size]="14" class="mt-0.5 shrink-0 text-success" />{{ f }}</li> }
              </ul>
              <button type="button" class="btn mt-4" [class]="p.key === tenant().plan ? 'btn-ghost' : 'btn-secondary'" [disabled]="p.key === tenant().plan" (click)="change(p.key)">
                {{ p.key === tenant().plan ? 'Plan en cours' : label(p.key) }}</button>
            </article>
          }
        </div>
      </section>
    </div>
  `,
})
export class NxTenantSubscriptionTab {
  readonly tenant = input.required<Tenant>();
  private readonly actions = inject(TenantActionsService);
  private readonly analytics = inject(PlatformAnalyticsService);

  protected readonly plans = PLANS;
  protected readonly users = computed(() => this.analytics.staffCount(this.tenant().id));
  protected readonly pct = computed(() => Math.round((this.users() / Math.max(1, this.tenant().usersLimit)) * 100));

  protected label(key: PlanKey): string {
    const cur = PLANS.findIndex((p) => p.key === this.tenant().plan);
    return PLANS.findIndex((p) => p.key === key) > cur ? 'Passer à ce plan' : 'Rétrograder vers ce plan';
  }
  protected change(key: PlanKey): void { void this.actions.changePlan(this.tenant(), key); }
}
