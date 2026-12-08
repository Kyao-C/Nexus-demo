import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Permission, RoleDefinition, Session, User } from '../models/auth.model';
import { ROLE_BY_KEY } from '../data/seed-catalog';
import { AuthProvider } from '../repositories/repositories';

/**
 * Service d'authentification (simulation).
 *
 * ⚠️ Les contrôles d'accès réalisés ici (guards, `can()`) n'existent que pour la démonstration : ils sont
 * contournables côté navigateur. La sécurité réelle (Keycloak + Spring Security, isolation des tenants par
 * `tenant_id`) devra être appliquée par le backend.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly provider = inject(AuthProvider);

  readonly session = signal<Session | null>(this.provider.restore());
  private readonly userSignal = signal<User | null>(this.resolveUser(this.session()));

  readonly user = this.userSignal.asReadonly();
  readonly isAuthenticated = computed(() => !!this.session());
  readonly role = computed<RoleDefinition | null>(() => { const u = this.user(); return u ? ROLE_BY_KEY[u.roleKey] : null; });
  readonly isPlatformAdmin = computed(() => this.role()?.scope === 'platform');
  readonly isClient = computed(() => this.role()?.scope === 'portal');
  readonly tenantId = computed(() => this.session()?.tenantId ?? null);
  readonly fullName = computed(() => { const u = this.user(); return u ? `${u.firstName} ${u.lastName}` : ''; });
  readonly initials = computed(() => { const u = this.user(); return u ? (u.firstName[0] + u.lastName[0]).toUpperCase() : ''; });

  can(permission: Permission): boolean {
    return !!this.role()?.permissions.includes(permission);
  }

  canAny(...permissions: Permission[]): boolean { return permissions.some((p) => this.can(p)); }

  /** Comptes de démonstration disponibles sur l'écran de connexion. */
  demoUsers(): User[] { return this.provider.allUsers(); }

  async signIn(userId: string, tenantId: string | null = null): Promise<Session> {
    const session = await firstValueFrom(this.provider.login(userId, tenantId));
    this.session.set(session);
    this.userSignal.set(this.resolveUser(session));
    return session;
  }

  async signOut(): Promise<void> {
    await firstValueFrom(this.provider.logout());
    this.session.set(null);
    this.userSignal.set(null);
  }

  /** Permet à un super-administrateur Kyao d'« agir pour » un tenant (ou de revenir à la plateforme avec null). */
  actAsTenant(tenantId: string | null): void {
    const s = this.session();
    if (!s || !this.isPlatformAdmin()) return;
    const next: Session = { ...s, tenantId, claims: { ...s.claims, tenant_id: tenantId } };
    this.session.set(next);
    this.provider.persist(next);
  }

  /** À appeler après modification des données de l'utilisateur courant. */
  refreshUser(): void { this.userSignal.set(this.resolveUser(this.session())); }

  private resolveUser(session: Session | null): User | null {
    return session ? this.provider.findUser(session.userId) ?? null : null;
  }
}
