import { Injectable, computed, inject } from '@angular/core';
import { AuditEvent, AuditResult } from '../models/compliance.model';
import { AppNotification, Client } from '../models/operations.model';
import { User } from '../models/auth.model';
import { ROLE_BY_KEY } from '../data/seed-catalog';
import { AuthService } from './auth.service';
import { PlatformService } from './platform.service';
import { TenantStoreFactory } from './tenant-store';

export interface AuditInput {
  action: string;
  resourceType: string;
  resourceId: string;
  resourceLabel: string;
  result?: AuditResult;
  context?: string;
}

/** Journal d'audit : alimenté par toutes les interactions simulées du POC. */
@Injectable({ providedIn: 'root' })
export class AuditService {
  private readonly stores = inject(TenantStoreFactory);
  private readonly auth = inject(AuthService);
  private readonly platform = inject(PlatformService);

  readonly store = this.stores.create('audit');
  readonly events = computed(() => [...this.store.items()].sort((a, b) => b.at.localeCompare(a.at)));
  readonly loading = this.store.loading;

  log(input: AuditInput): void {
    const user = this.auth.user();
    const tenantId = this.auth.tenantId();
    if (!user) return;
    if (!tenantId) {
      this.platform.logPlatformAction(`${input.action} — ${input.resourceLabel}`, input.result === 'denied' ? 'danger' : 'info');
      return;
    }
    const event: AuditEvent = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, tenantId, at: new Date().toISOString(), userId: user.id,
      userName: `${user.firstName} ${user.lastName}`, roleLabel: ROLE_BY_KEY[user.roleKey].label, action: input.action, resourceType: input.resourceType,
      resourceId: input.resourceId, resourceLabel: input.resourceLabel, result: input.result ?? 'success', context: input.context ?? '', ip: '41.207.18.' + (user.id.length * 7 % 250),
    };
    this.store.upsert(event);
  }
}

export interface NotifyInput {
  title: string;
  body: string;
  level?: AppNotification['level'];
  link?: string;
  userId?: string;
  clientId?: string;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly stores = inject(TenantStoreFactory);
  private readonly auth = inject(AuthService);
  readonly store = this.stores.create('notifications');

  /** Notifications internes de l'utilisateur courant. */
  readonly internal = computed(() => {
    const me = this.auth.user()?.id;
    return this.store.items().filter((n) => !n.clientId && (!n.userId || n.userId === me)).sort((a, b) => b.at.localeCompare(a.at));
  });
  readonly unread = computed(() => this.internal().filter((n) => !n.read).length);

  /** Notifications du portail pour le client connecté. */
  readonly forClient = computed(() => {
    const clientId = this.auth.user()?.clientId;
    return this.store.items().filter((n) => n.clientId && n.clientId === clientId).sort((a, b) => b.at.localeCompare(a.at));
  });
  readonly clientUnread = computed(() => this.forClient().filter((n) => !n.read).length);

  notify(input: NotifyInput): void {
    const tenantId = this.auth.tenantId();
    if (!tenantId) return;
    this.store.upsert({
      id: `nt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, tenantId, title: input.title, body: input.body, at: new Date().toISOString(),
      read: false, level: input.level ?? 'info', link: input.link, userId: input.userId, clientId: input.clientId,
    });
  }

  markRead(id: string): void { this.store.patch(id, { read: true }); }
  markAllRead(): void {
    const ids = (this.auth.isClient() ? this.forClient() : this.internal()).filter((n) => !n.read);
    ids.forEach((n) => this.store.patch(n.id, { read: true }));
  }
}

@Injectable({ providedIn: 'root' })
export class IdentityService {
  private readonly stores = inject(TenantStoreFactory);
  readonly store = this.stores.create('users');
  readonly users = this.store.items;
  readonly staff = computed(() => this.users().filter((u) => u.roleKey !== 'external_client'));
  readonly loading = this.store.loading;

  byId(id: string | null | undefined): User | undefined { return this.store.byId(id); }
  fullName(id: string | null | undefined): string {
    const u = this.byId(id);
    return u ? `${u.firstName} ${u.lastName}` : '—';
  }
  initials(id: string | null | undefined): string {
    const u = this.byId(id);
    return u ? (u.firstName[0] + u.lastName[0]).toUpperCase() : '?';
  }
  clientContact(client: Client | undefined): string { return client?.contactName ?? '—'; }
  upsert(user: User): User { return this.store.upsert(user); }
}
