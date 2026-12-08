import { Injectable, computed, effect, inject } from '@angular/core';
import { MODULE_PERMISSION } from '../data/seed-catalog';
import { ModuleKey } from '../models/auth.model';
import { Tenant } from '../models/tenant.model';
import { AuthService } from './auth.service';
import { PlatformService } from './platform.service';

const DEFAULT_PRIMARY = '#2563EB';
const DEFAULT_SECONDARY = '#0891B2';

/** Contexte du tenant actif : identité, modules souscrits, marque appliquée à toute l'interface. */
@Injectable({ providedIn: 'root' })
export class TenantContextService {
  private readonly auth = inject(AuthService);
  private readonly platform = inject(PlatformService);

  readonly tenantId = computed(() => this.auth.session()?.tenantId ?? null);
  readonly tenant = computed<Tenant | null>(() => this.platform.byId(this.tenantId()) ?? null);
  readonly modules = computed<ModuleKey[]>(() => this.tenant()?.modules ?? []);
  readonly isSuspended = computed(() => this.tenant()?.status === 'suspended');

  constructor() {
    effect(() => {
      const b = this.tenant()?.branding;
      const root = document.documentElement;
      const primary = b?.primaryColor ?? DEFAULT_PRIMARY;
      root.style.setProperty('--brand', primary);
      root.style.setProperty('--cyan', b?.secondaryColor ?? DEFAULT_SECONDARY);
      root.style.setProperty('--brand-ink', contrastInk(primary));
    });
  }

  moduleEnabled(module: ModuleKey): boolean { return this.modules().includes(module); }

  /** Module souscrit par le tenant ET autorisé pour le rôle courant. */
  canUseModule(module: ModuleKey): boolean {
    return this.moduleEnabled(module) && this.auth.can(MODULE_PERMISSION[module]);
  }
}

function contrastInk(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#ffffff';
  const n = parseInt(m[1], 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.68 ? '#0b1220' : '#ffffff';
}
