import { Injectable, computed, inject } from '@angular/core';
import { PLAN_BY_KEY } from '../../../core/data/seed-catalog';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { TenantContextService } from '../../../core/services/tenant-context.service';

/** Consommation des licences utilisateurs du tenant actif (comptes internes non suspendus). */
@Injectable({ providedIn: 'root' })
export class LicenseService {
  private readonly identity = inject(IdentityService);
  private readonly ctx = inject(TenantContextService);

  readonly limit = computed(() => this.ctx.tenant()?.usersLimit ?? 0);
  readonly used = computed(() => this.identity.staff().filter((u) => u.status !== 'suspended').length);
  readonly remaining = computed(() => Math.max(0, this.limit() - this.used()));
  readonly reached = computed(() => this.used() >= this.limit());
  readonly percent = computed(() => (this.limit() ? Math.min(100, Math.round((this.used() / this.limit()) * 100)) : 0));
  readonly planName = computed(() => {
    const t = this.ctx.tenant();
    return t ? PLAN_BY_KEY[t.plan].name : '';
  });
}
