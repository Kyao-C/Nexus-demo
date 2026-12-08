import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Tenant } from '../../../../core/models/tenant.model';
import { NxBrandEditor } from '../../../tenant-admin/shared/brand-editor';
import { NxCompanyForm } from '../../../tenant-admin/shared/company-form';

/** Onglet « Identité & marque » : informations administratives (Reactive Form) et charte visuelle de l'entreprise. */
@Component({
  selector: 'nx-tenant-identity-tab',
  imports: [NxCompanyForm, NxBrandEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5">
      <section class="card card-pad">
        <h3 class="card-title">Informations de l’entreprise</h3>
        <p class="card-sub mb-4">Raison sociale, coordonnées et identifiants administratifs.</p>
        <nx-company-form [tenant]="tenant()" />
      </section>
      <section class="card card-pad">
        <h3 class="card-title">Logo & couleurs</h3>
        <p class="card-sub mb-4">Appliqués à l’espace de l’entreprise et à son portail client.</p>
        <nx-brand-editor [tenant]="tenant()" />
      </section>
    </div>
  `,
})
export class NxTenantIdentityTab {
  readonly tenant = input.required<Tenant>();
}
