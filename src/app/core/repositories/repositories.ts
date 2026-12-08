import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';
import { Session } from '../models/auth.model';
import { PlatformActivity, Tenant } from '../models/tenant.model';
import { TenantCollectionKey, TenantDataset } from '../data/seed';
import { User } from '../models/auth.model';

/**
 * Contrats d'accès aux données.
 *
 * Les composants et les services métier ne dépendent QUE de ces classes abstraites. Les implémentations
 * `Mock*` (core/data/mock-repositories.ts) lisent un jeu de données local ; pour passer à une API REST il suffit
 * de fournir des implémentations HTTP (ex. GET /api/tenants/{tenantId}/shipments) dans `app.config.ts`.
 */

export type Row<K extends TenantCollectionKey> = TenantDataset[K] extends (infer U)[] ? U : never;

export abstract class TenantDataRepository {
  /** GET /api/tenants/{tenantId}/{collection} */
  abstract list<K extends TenantCollectionKey>(tenantId: string, key: K): Observable<Row<K>[]>;
  /** PUT /api/tenants/{tenantId}/{collection}/{id} (upsert) */
  abstract upsert<K extends TenantCollectionKey>(tenantId: string, key: K, item: Row<K>): Observable<Row<K>>;
  /** DELETE /api/tenants/{tenantId}/{collection}/{id} */
  abstract remove(tenantId: string, key: TenantCollectionKey, id: string): Observable<void>;
}

export interface TenantStats {
  tenantId: string;
  users: number;
  shipments: number;
  openShipments: number;
  receivablesXof: number;
  revenueXof: number;
}

export abstract class PlatformRepository {
  abstract tenants(): Observable<Tenant[]>;
  abstract saveTenant(tenant: Tenant): Observable<Tenant>;
  /** Crée un tenant vide (jeu de données isolé) avec son administrateur. */
  abstract createTenant(tenant: Tenant, admin: User): Observable<Tenant>;
  abstract activity(): Observable<PlatformActivity[]>;
  abstract logActivity(entry: PlatformActivity): Observable<void>;
  abstract stats(): Observable<TenantStats[]>;
  /** Réinitialise toutes les données de démonstration. */
  abstract resetDemoData(): Observable<void>;
}

export abstract class AuthProvider {
  abstract restore(): Session | null;
  abstract login(userId: string, tenantId?: string | null): Observable<Session>;
  abstract logout(): Observable<void>;
  abstract findUser(userId: string): User | undefined;
  abstract allUsers(): User[];
  /** Persiste la session côté client (no-op avec un vrai fournisseur OIDC qui gère le jeton). */
  persist(_session: Session | null): void { /* no-op par défaut */ }
}

export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', { providedIn: 'root', factory: () => '/api' });
