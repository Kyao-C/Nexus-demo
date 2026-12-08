/**
 * Contrats d'identité et d'autorisation.
 *
 * IMPORTANT — simulation frontend : ces rôles et permissions pilotent uniquement l'expérience de
 * démonstration (navigation, boutons). Ils n'offrent AUCUNE sécurité réelle. En production,
 * l'authentification (Keycloak / OIDC) et l'autorisation + l'isolation des tenants doivent être
 * imposées côté serveur (Spring Security, claims `tenant_id` et `realm_access.roles`).
 */

export type RoleKey =
  | 'platform_admin'
  | 'tenant_admin'
  | 'general_manager'
  | 'operations_director'
  | 'transit_manager'
  | 'transit_agent'
  | 'finance_manager'
  | 'sales_manager'
  | 'compliance_officer'
  | 'field_agent'
  | 'external_client';

export type RoleScope = 'platform' | 'tenant' | 'portal';

export type Permission =
  | 'platform:manage'
  | 'tenant:admin'
  | 'operations:read'
  | 'operations:write'
  | 'operations:close'
  | 'finance:read'
  | 'finance:write'
  | 'customers:read'
  | 'customers:write'
  | 'intelligence:use'
  | 'compliance:read'
  | 'compliance:validate'
  | 'audit:read'
  | 'performance:read'
  | 'mobility:use'
  | 'portal:access';

export type ModuleKey = 'operations' | 'customer' | 'intelligence' | 'compliance' | 'performance' | 'mobility';

export interface RoleDefinition {
  key: RoleKey;
  label: string;
  description: string;
  scope: RoleScope;
  permissions: Permission[];
  /** Niveau hiérarchique utilisé pour les workflows de validation (plus élevé = plus de pouvoir). */
  level: number;
  homeRoute: string;
}

export type UserStatus = 'active' | 'invited' | 'suspended';

export interface User {
  id: string;
  /** null pour les utilisateurs de la plateforme Kyao. */
  tenantId: string | null;
  roleKey: RoleKey;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  agencyId?: string;
  /** Renseigné uniquement pour le rôle `external_client`. */
  clientId?: string;
  avatarColor: string;
  status: UserStatus;
  lastLoginAt: string;
  jobTitle: string;
}

/** Revendications attendues du jeton JWT émis par Keycloak (contrat pour le futur backend). */
export interface NexusTokenClaims {
  sub: string;
  email: string;
  name: string;
  tenant_id: string | null;
  client_id?: string;
  realm_access: { roles: RoleKey[] };
  exp: number;
}

export interface Session {
  userId: string;
  /** Tenant actif (un super-admin Kyao peut « agir pour » un tenant). */
  tenantId: string | null;
  startedAt: string;
  claims: NexusTokenClaims;
}

export interface LoginRequest {
  userId: string;
}
