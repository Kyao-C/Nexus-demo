import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { PLAN_BY_KEY } from '../../../core/data/seed-catalog';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { NX_UI, TabItem } from '../../../shared/ui';
import { NxBrandEditor } from '../shared/brand-editor';
import { NxCompanyForm } from '../shared/company-form';

/** Paramétrage de l'entreprise : informations administratives et identité visuelle (marque). */
@Component({
  selector: 'nx-company-page',
  imports: [...NX_UI, NxCompanyForm, NxBrandEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      @if (tenant(); as t) {
        <nx-page-header title="Entreprise & marque" subtitle="Coordonnées, informations administratives et identité visuelle appliquées à toute l’interface et au portail client." eyebrow="Administration" />

        <div class="card card-pad mb-5 flex flex-wrap items-center gap-4">
          <nx-tenant-logo [monogram]="t.branding.monogram" [color]="t.branding.primaryColor" [logoUrl]="t.branding.logoUrl" [size]="52" />
          <div class="min-w-0 flex-1">
            <h2 class="truncate text-[16px] font-semibold text-ink">{{ t.name }}</h2>
            <p class="truncate text-[13px] text-muted">{{ t.legalName }} · {{ t.city }}, {{ t.country }}</p>
          </div>
          <div class="flex items-center gap-2"><nx-status kind="tenant" [value]="t.status" /><nx-badge tone="info">Plan {{ plan(t.plan) }}</nx-badge></div>
        </div>

        <nx-tabs [tabs]="tabs" [(active)]="tab" />
        <div class="mt-5">
          @if (tab() === 'infos') {
            <section class="card card-pad"><nx-company-form [tenant]="t" /></section>
          } @else {
            <nx-brand-editor [tenant]="t" />
          }
        </div>
      }
    </div>
  `,
})
export class CompanyPage {
  protected readonly tenant = inject(TenantContextService).tenant;
  protected readonly tab = signal('infos');
  protected readonly tabs: TabItem[] = [
    { key: 'infos', label: 'Informations', icon: 'building-2' },
    { key: 'brand', label: 'Marque & logo', icon: 'palette' },
  ];

  protected plan(key: keyof typeof PLAN_BY_KEY): string { return PLAN_BY_KEY[key].name; }
}
