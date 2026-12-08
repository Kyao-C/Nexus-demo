import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ModuleKey, Permission } from '../models/auth.model';
import { AuthService } from '../services/auth.service';
import { AuditService } from '../services/audit-notification-identity.service';
import { PlatformService } from '../services/platform.service';
import { TenantContextService } from '../services/tenant-context.service';

/**
 * Guards de navigation — SIMULATION FRONTEND UNIQUEMENT.
 * Ils orientent l'expérience de démonstration mais n'apportent aucune garantie de sécurité : toute
 * autorisation doit être revérifiée côté serveur (Spring Security + claims Keycloak).
 */

export type Space = 'platform' | 'app' | 'portal';

export function homeFor(auth: AuthService): string {
  const role = auth.role();
  if (!role) return '/auth/login';
  if (role.scope === 'platform' && auth.tenantId()) return '/app/dashboard';
  return role.homeRoute;
}

export const spaceGuard = (space: Space): CanActivateFn => async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const platform = inject(PlatformService);
  const ctx = inject(TenantContextService);
  await platform.whenReady;

  if (!auth.isAuthenticated()) return router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
  const scope = auth.role()!.scope;

  if (space === 'platform') return scope === 'platform' ? true : router.parseUrl(homeFor(auth));
  if (space === 'portal') return scope === 'portal' ? true : router.parseUrl(homeFor(auth));

  if (scope === 'portal') return router.parseUrl('/portal/dashboard');
  if (!auth.tenantId()) return router.parseUrl(scope === 'platform' ? '/auth/select-tenant' : '/auth/login');
  const tenant = ctx.tenant();
  if (tenant?.status === 'suspended' && scope !== 'platform') return router.parseUrl('/auth/suspended');
  return true;
};

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isAuthenticated() ? true : router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
};

export const permissionGuard = (permission: Permission): CanActivateFn => (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.can(permission)) return true;
  inject(AuditService).log({ action: 'Accès refusé', resourceType: 'route', resourceId: state.url, resourceLabel: state.url, result: 'denied', context: `Permission ${permission} manquante` });
  return router.createUrlTree(['/app/forbidden'], { queryParams: { need: permission } });
};

export const moduleGuard = (module: ModuleKey, permission?: Permission): CanActivateFn => async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const ctx = inject(TenantContextService);
  const audit = inject(AuditService);
  await inject(PlatformService).whenReady;
  if (!ctx.moduleEnabled(module)) return router.createUrlTree(['/app/module-unavailable'], { queryParams: { module } });
  const ok = ctx.canUseModule(module) && (!permission || auth.can(permission));
  if (ok) return true;
  audit.log({ action: 'Accès refusé', resourceType: 'module', resourceId: module, resourceLabel: state.url, result: 'denied', context: `Module ${module}` });
  return router.createUrlTree(['/app/forbidden'], { queryParams: { need: permission ?? module } });
};
