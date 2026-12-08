import { Injectable, computed, signal } from '@angular/core';
import { ROLES } from '../../../core/data/seed-catalog';
import { Permission, RoleKey } from '../../../core/models/auth.model';

const initial = (): Record<string, Permission[]> => Object.fromEntries(ROLES.map((r) => [r.key, [...r.permissions]]));

/**
 * Surcouche EN MÉMOIRE de la matrice rôles × permissions.
 * Elle n'altère ni `ROLES` ni `AuthService.can()` : démonstration de l'édition des droits uniquement.
 * En production, les rôles seraient portés par Keycloak (realm roles) et appliqués par Spring Security.
 */
@Injectable({ providedIn: 'root' })
export class RoleMatrixService {
  private readonly state = signal<Record<string, Permission[]>>(initial());

  readonly changes = computed(() => {
    const cur = this.state();
    return ROLES.reduce((n, r) => n + this.diff(r.key, cur[r.key]).length, 0);
  });

  has(role: RoleKey, permission: Permission): boolean { return this.state()[role]?.includes(permission) ?? false; }

  isModified(role: RoleKey, permission: Permission): boolean {
    const base = ROLES.find((r) => r.key === role)?.permissions.includes(permission) ?? false;
    return base !== this.has(role, permission);
  }

  toggle(role: RoleKey, permission: Permission): boolean {
    const next = !this.has(role, permission);
    this.state.update((s) => ({ ...s, [role]: next ? [...s[role], permission] : s[role].filter((p) => p !== permission) }));
    return next;
  }

  count(role: RoleKey): number { return this.state()[role]?.length ?? 0; }

  reset(): void { this.state.set(initial()); }

  private diff(role: RoleKey, perms: Permission[]): Permission[] {
    const base = ROLES.find((r) => r.key === role)?.permissions ?? [];
    return [...perms.filter((p) => !base.includes(p)), ...base.filter((p) => !perms.includes(p))];
  }
}
