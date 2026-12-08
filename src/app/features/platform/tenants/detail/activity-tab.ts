import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Tenant } from '../../../../core/models/tenant.model';
import { PlatformService } from '../../../../core/services/platform.service';
import { NX_UI } from '../../../../shared/ui';
import { NxActivityFeed } from '../../shared/activity-feed';

/** Onglet « Activité » : actions d'administration concernant l'entreprise. */
@Component({
  selector: 'nx-tenant-activity-tab',
  imports: [...NX_UI, NxActivityFeed],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad">
      <h3 class="card-title">Historique des actions</h3>
      <p class="card-sub mb-3">{{ items().length }} action(s) d’administration pour {{ tenant().name }}</p>
      <nx-activity-feed [items]="items()" [showTenant]="false" />
    </section>
  `,
})
export class NxTenantActivityTab {
  readonly tenant = input.required<Tenant>();
  private readonly platform = inject(PlatformService);
  protected readonly items = computed(() => this.platform.activity().filter((a) => a.tenantId === this.tenant().id));
}
