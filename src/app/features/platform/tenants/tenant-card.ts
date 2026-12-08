import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PLAN_BY_KEY } from '../../../core/data/seed-catalog';
import { Tenant } from '../../../core/models/tenant.model';
import { PlatformService } from '../../../core/services/platform.service';
import { NX_UI } from '../../../shared/ui';
import { PlatformAnalyticsService } from '../shared/platform-analytics.service';

/** Carte d'une entreprise cliente (vue grille). */
@Component({
  selector: 'nx-tenant-card',
  imports: [RouterLink, DatePipe, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="card card-pad flex h-full flex-col gap-4 transition-shadow hover:shadow-pop">
      <header class="flex items-start gap-3">
        <nx-tenant-logo [monogram]="tenant().branding.monogram" [color]="tenant().branding.primaryColor" [logoUrl]="tenant().branding.logoUrl" [size]="44" />
        <div class="min-w-0 flex-1">
          <a [routerLink]="['/platform/tenants', tenant().id]" class="block truncate text-[15px] font-semibold text-ink hover:text-brand">{{ tenant().name }}</a>
          <p class="truncate text-xs text-muted">{{ tenant().city }}, {{ tenant().country }}</p>
        </div>
        <nx-status kind="tenant" [value]="tenant().status" />
      </header>
      <div class="flex items-center gap-2"><nx-badge tone="info">{{ plan().name }}</nx-badge><span class="text-xs text-muted">depuis le {{ tenant().createdAt | date:'dd MMM y' }}</span></div>
      <div>
        <div class="mb-1.5 flex justify-between text-xs"><span class="text-muted">Utilisateurs</span><span class="mono"><b class="text-ink">{{ users() }}</b><span class="text-muted"> / {{ tenant().usersLimit }}</span></span></div>
        <nx-progress [value]="pct()" [color]="pct() >= 90 ? 'var(--danger)' : 'var(--brand)'" />
      </div>
      <dl class="grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
        <div><dt class="text-[11px] text-muted">Dossiers</dt><dd class="mono text-sm font-semibold">{{ shipments() }}</dd></div>
        <div><dt class="text-[11px] text-muted">Modules</dt><dd class="mono text-sm font-semibold">{{ tenant().modules.length }}/6</dd></div>
        <div><dt class="text-[11px] text-muted">MRR</dt><dd class="mono text-sm font-semibold">{{ tenant().mrrXof | xof:'compact' }}</dd></div>
      </dl>
      <footer class="mt-auto flex items-center gap-2">
        <a [routerLink]="['/platform/tenants', tenant().id]" class="btn btn-secondary btn-sm flex-1"><nx-icon name="eye" [size]="14" />Ouvrir la fiche</a>
        <button type="button" class="btn btn-soft btn-sm" (click)="actAs.emit(tenant())"><nx-icon name="arrow-up-right" [size]="14" />Agir</button>
        <button type="button" class="btn btn-ghost btn-icon btn-sm" [attr.aria-label]="tenant().status === 'suspended' ? 'Activer' : 'Suspendre'" [title]="tenant().status === 'suspended' ? 'Activer l’entreprise' : 'Suspendre l’entreprise'" (click)="toggle.emit(tenant())">
          <nx-icon [name]="tenant().status === 'suspended' ? 'play' : 'pause'" [size]="15" />
        </button>
      </footer>
    </article>
  `,
})
export class NxTenantCard {
  readonly tenant = input.required<Tenant>();
  readonly actAs = output<Tenant>();
  readonly toggle = output<Tenant>();
  private readonly platform = inject(PlatformService);
  private readonly analytics = inject(PlatformAnalyticsService);

  protected readonly plan = computed(() => PLAN_BY_KEY[this.tenant().plan]);
  protected readonly users = computed(() => this.analytics.staffCount(this.tenant().id));
  protected readonly shipments = computed(() => this.platform.statsFor(this.tenant().id)?.shipments ?? 0);
  protected readonly pct = computed(() => Math.min(100, Math.round((this.users() / Math.max(1, this.tenant().usersLimit)) * 100)));
}
