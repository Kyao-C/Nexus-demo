import { Injectable, inject } from '@angular/core';
import { Observable, delay, of } from 'rxjs';
import { NexusTokenClaims, Session, User } from '../models/auth.model';
import { PlatformActivity, Tenant } from '../models/tenant.model';
import { AuthProvider, PlatformRepository, Row, TenantDataRepository, TenantStats } from '../repositories/repositories';
import { DemoStore } from './demo-store';
import { TenantCollectionKey, TenantDataset } from './seed';

const LATENCY_MS = 140;
const SESSION_KEY = 'nexus.session';

@Injectable()
export class MockTenantDataRepository extends TenantDataRepository {
  private readonly store = inject(DemoStore);

  override list<K extends TenantCollectionKey>(tenantId: string, key: K): Observable<Row<K>[]> {
    const items = this.store.hasTenant(tenantId) ? ([...(this.store.collection(tenantId, key) as unknown[])] as Row<K>[]) : [];
    return of(items).pipe(delay(LATENCY_MS));
  }

  override upsert<K extends TenantCollectionKey>(tenantId: string, key: K, item: Row<K>): Observable<Row<K>> {
    const list = [...(this.store.collection(tenantId, key) as { id: string }[])];
    const index = list.findIndex((x) => x.id === (item as { id: string }).id);
    if (index >= 0) list[index] = item as { id: string }; else list.unshift(item as { id: string });
    this.store.setCollection(tenantId, key, list as TenantDataset[K]);
    return of(item);
  }

  override remove(tenantId: string, key: TenantCollectionKey, id: string): Observable<void> {
    const list = (this.store.collection(tenantId, key) as { id: string }[]).filter((x) => x.id !== id);
    this.store.setCollection(tenantId, key, list as never);
    return of(void 0);
  }
}

@Injectable()
export class MockPlatformRepository extends PlatformRepository {
  private readonly store = inject(DemoStore);

  override tenants(): Observable<Tenant[]> { return of([...this.store.platform.tenants]).pipe(delay(LATENCY_MS)); }

  override saveTenant(tenant: Tenant): Observable<Tenant> {
    const list = this.store.platform.tenants;
    const i = list.findIndex((t) => t.id === tenant.id);
    if (i >= 0) list[i] = tenant; else list.unshift(tenant);
    this.store.commitPlatform();
    return of(tenant);
  }

  override createTenant(tenant: Tenant, admin: User): Observable<Tenant> {
    this.store.platform.tenants.unshift(tenant);
    this.store.addTenantDataset(tenant.id, emptyDataset([{ ...admin, tenantId: tenant.id }]));
    return of(tenant);
  }

  override activity(): Observable<PlatformActivity[]> { return of([...this.store.platform.activity]).pipe(delay(LATENCY_MS)); }

  override logActivity(entry: PlatformActivity): Observable<void> {
    this.store.platform.activity.unshift(entry);
    this.store.commitPlatform();
    return of(void 0);
  }

  override stats(): Observable<TenantStats[]> {
    const stats = this.store.tenantIds.map<TenantStats>((tenantId) => {
      const d = this.store.tenantData(tenantId);
      const open = d.shipments.filter((s) => !['closed', 'cancelled', 'delivered', 'draft'].includes(s.status) && !s.archived).length;
      const receivables = d.invoices.filter((i) => i.status !== 'paid' && i.status !== 'cancelled' && i.status !== 'draft').reduce((sum, i) => sum + (i.amountXof - i.paidXof), 0);
      const revenue = d.invoices.filter((i) => i.status !== 'cancelled' && i.status !== 'draft').reduce((sum, i) => sum + i.amountXof, 0);
      return { tenantId, users: d.users.length, shipments: d.shipments.length, openShipments: open, receivablesXof: receivables, revenueXof: revenue };
    });
    return of(stats);
  }

  override resetDemoData(): Observable<void> {
    this.store.reset();
    return of(void 0);
  }
}

@Injectable()
export class MockAuthProvider extends AuthProvider {
  private readonly store = inject(DemoStore);

  override allUsers(): User[] {
    return [...this.store.platform.users, ...this.store.tenantIds.flatMap((id) => this.store.tenantData(id).users)];
  }

  override findUser(userId: string): User | undefined { return this.allUsers().find((u) => u.id === userId); }

  override restore(): Session | null {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const session = JSON.parse(raw) as Session;
      return this.findUser(session.userId) ? session : null;
    } catch { return null; }
  }

  override login(userId: string, tenantId: string | null = null): Observable<Session> {
    const user = this.findUser(userId);
    if (!user) throw new Error('Utilisateur introuvable');
    const claims: NexusTokenClaims = {
      sub: user.id, email: user.email, name: `${user.firstName} ${user.lastName}`, tenant_id: user.tenantId ?? tenantId,
      client_id: user.clientId, realm_access: { roles: [user.roleKey] }, exp: Math.floor(Date.now() / 1000) + 8 * 3600,
    };
    const session: Session = { userId: user.id, tenantId: user.tenantId ?? tenantId, startedAt: new Date().toISOString(), claims };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return of(session).pipe(delay(250));
  }

  override logout(): Observable<void> {
    localStorage.removeItem(SESSION_KEY);
    return of(void 0);
  }

  override persist(session: Session | null): void {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session)); else localStorage.removeItem(SESSION_KEY);
  }
}

export function emptyDataset(users: User[]): TenantDataset {
  return {
    users, clients: [], partners: [], shipments: [], timeline: [], comments: [], documents: [], expenses: [], invoices: [], incidents: [],
    quotes: [], claims: [], notifications: [], interventions: [], procedures: [], validations: [], nonConformities: [], controls: [],
    actionPlans: [], habilitations: [], audit: [], agentRuns: [],
  };
}
