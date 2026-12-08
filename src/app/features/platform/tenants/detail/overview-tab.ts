import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { PLAN_BY_KEY } from '../../../../core/data/seed-catalog';
import { Tenant } from '../../../../core/models/tenant.model';
import { PlatformService } from '../../../../core/services/platform.service';
import { NX_UI } from '../../../../shared/ui';
import { PlatformAnalyticsService } from '../../shared/platform-analytics.service';

/** Onglet « Vue d'ensemble » de la fiche entreprise. */
@Component({
  selector: 'nx-tenant-overview-tab',
  imports: [DatePipe, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5">
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <nx-stat label="Utilisateurs" [value]="licenses()" [unit]="'/ ' + tenant().usersLimit" icon="users" tone="info" [hint]="usagePct() + ' % des licences'" />
        <nx-stat label="Dossiers" [value]="stats()?.shipments ?? 0" icon="package" tone="cyan" [hint]="(stats()?.openShipments ?? 0) + ' ouverts'" />
        <nx-stat label="Chiffre d’affaires facturé" [value]="(stats()?.revenueXof ?? 0 | xof:'compact')" icon="banknote" tone="success" hint="Factures émises" />
        <nx-stat label="Créances" [value]="(stats()?.receivablesXof ?? 0 | xof:'compact')" icon="wallet" tone="warning" hint="Solde restant dû" />
      </div>

      <div class="grid gap-5 xl:grid-cols-3">
        <section class="card card-pad xl:col-span-2">
          <h3 class="card-title">Informations de l’entreprise</h3>
          <dl class="mt-4 grid gap-x-8 gap-y-4 text-[13px] sm:grid-cols-2">
            @for (f of fields(); track f.label) {
              <div><dt class="text-xs text-muted">{{ f.label }}</dt><dd class="mt-0.5 font-medium text-ink" [class.mono]="f.mono">{{ f.value || '—' }}</dd></div>
            }
          </dl>
        </section>
        <section class="card card-pad">
          <h3 class="card-title">Abonnement</h3>
          <div class="mt-4 space-y-3 text-[13px]">
            <div class="flex items-center justify-between"><span class="text-muted">Plan</span><nx-badge tone="info">{{ plan().name }}</nx-badge></div>
            <div class="flex items-center justify-between"><span class="text-muted">Statut</span><nx-status kind="tenant" [value]="tenant().status" /></div>
            <div class="flex items-center justify-between"><span class="text-muted">Tarif mensuel</span><b class="mono">{{ tenant().mrrXof | xof }}</b></div>
            <div class="flex items-center justify-between"><span class="text-muted">Client depuis</span><b>{{ tenant().createdAt | date:'dd MMM y' }}</b></div>
            <div class="flex items-center justify-between"><span class="text-muted">Modules</span><b>{{ tenant().modules.length }} / 6</b></div>
            <div class="border-t border-line pt-3"><span class="text-xs text-muted">Administrateur</span>
              @if (admin(); as a) { <p class="mt-1 flex items-center gap-2"><nx-avatar [text]="a.initials" [color]="a.color" [size]="28" /><span><b class="block text-ink">{{ a.name }}</b><span class="text-xs text-muted">{{ a.email }}</span></span></p> }
              @else { <p class="mt-1 text-muted">—</p> }</div>
          </div>
        </section>
      </div>

      <section class="card card-pad">
        <h3 class="card-title">Agences & sites ({{ tenant().agencies.length }})</h3>
        <ul class="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          @for (a of tenant().agencies; track a.id) {
            <li class="flex items-start gap-3 rounded-xl border border-line p-3"><nx-tone-icon icon="map-pin" tone="cyan" [size]="34" />
              <div class="min-w-0"><b class="block truncate text-[13px] text-ink">{{ a.name }}</b><span class="block text-xs text-muted">{{ a.type }} · {{ a.city }}</span></div></li>
          }
        </ul>
      </section>
    </div>
  `,
})
export class NxTenantOverviewTab {
  readonly tenant = input.required<Tenant>();
  private readonly platform = inject(PlatformService);
  private readonly analytics = inject(PlatformAnalyticsService);

  protected readonly stats = computed(() => this.platform.statsFor(this.tenant().id));
  protected readonly plan = computed(() => PLAN_BY_KEY[this.tenant().plan]);
  protected readonly licenses = computed(() => this.analytics.staffCount(this.tenant().id));
  protected readonly usagePct = computed(() => Math.round((this.licenses() / Math.max(1, this.tenant().usersLimit)) * 100));
  protected readonly admin = computed(() => {
    const u = (this.analytics.users()[this.tenant().id] ?? []).find((x) => x.roleKey === 'tenant_admin');
    return u ? { name: `${u.firstName} ${u.lastName}`, email: u.email, initials: (u.firstName[0] + u.lastName[0]).toUpperCase(), color: u.avatarColor } : null;
  });
  protected readonly fields = computed(() => {
    const t = this.tenant();
    return [
      { label: 'Raison sociale', value: t.legalName }, { label: 'Adresse', value: [t.address, t.city, t.country].filter(Boolean).join(', ') },
      { label: 'Email', value: t.email }, { label: 'Téléphone', value: t.phone }, { label: 'Site web', value: t.website },
      { label: 'NIF', value: t.taxId, mono: true }, { label: 'RCCM', value: t.rccm, mono: true }, { label: 'Identifiant technique', value: t.id, mono: true },
    ];
  });
}
