import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { ModuleKey } from '../models/auth.model';
import { PlatformActivity, PlanKey, Tenant, TenantStatus } from '../models/tenant.model';
import { PLAN_BY_KEY } from '../data/seed-catalog';
import { PlatformRepository, TenantStats } from '../repositories/repositories';
import { User } from '../models/auth.model';
import { AuthService } from './auth.service';
import { RefreshService } from './tenant-store';

export interface NewTenantInput {
  name: string;
  legalName: string;
  country: string;
  city: string;
  email: string;
  phone: string;
  plan: PlanKey;
  adminFirstName: string;
  adminLastName: string;
  adminEmail: string;
}

/** Administration de la plateforme Kyao : entreprises clientes, plans, modules, activité. */
@Injectable({ providedIn: 'root' })
export class PlatformService {
  private readonly repo = inject(PlatformRepository);
  private readonly auth = inject(AuthService);
  private readonly refresh = inject(RefreshService);

  readonly tenants = signal<Tenant[]>([]);
  readonly activity = signal<PlatformActivity[]>([]);
  readonly stats = signal<TenantStats[]>([]);
  readonly loading = signal(true);
  private resolveReady: () => void = () => undefined;
  /** Résolue dès que la liste des tenants est chargée (utilisée par les guards). */
  readonly whenReady = new Promise<void>((resolve) => (this.resolveReady = resolve));

  readonly totals = computed(() => {
    const t = this.tenants();
    const s = this.stats();
    return {
      tenants: t.length,
      active: t.filter((x) => x.status === 'active').length,
      trial: t.filter((x) => x.status === 'trial').length,
      suspended: t.filter((x) => x.status === 'suspended').length,
      users: s.reduce((n, x) => n + x.users, 0),
      shipments: s.reduce((n, x) => n + x.shipments, 0),
      mrr: t.filter((x) => x.status !== 'suspended').reduce((n, x) => n + x.mrrXof, 0),
      receivables: s.reduce((n, x) => n + x.receivablesXof, 0),
    };
  });

  constructor() {
    effect(() => {
      this.refresh.token();
      untracked(() => this.load());
    });
  }

  byId(id: string | null | undefined): Tenant | undefined { return this.tenants().find((t) => t.id === id); }
  statsFor(id: string): TenantStats | undefined { return this.stats().find((s) => s.tenantId === id); }

  load(): void {
    this.loading.set(true);
    this.repo.tenants().subscribe((t) => { this.tenants.set(t); this.loading.set(false); this.resolveReady(); });
    this.repo.activity().subscribe((a) => this.activity.set(a));
    this.repo.stats().subscribe((s) => this.stats.set(s));
  }

  reloadStats(): void { this.repo.stats().subscribe((s) => this.stats.set(s)); }

  createTenant(input: NewTenantInput): Tenant {
    const plan = PLAN_BY_KEY[input.plan];
    const slug = input.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const initials = input.name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 3).toUpperCase();
    const id = `${slug.slice(0, 12)}-${Math.random().toString(36).slice(2, 6)}`;
    const tenant: Tenant = {
      id, slug, name: input.name, legalName: input.legalName || input.name, shortName: initials, plan: input.plan, status: 'trial', country: input.country, city: input.city,
      address: '', phone: input.phone, email: input.email, website: '', taxId: '', rccm: '', currency: 'XOF',
      branding: { monogram: initials.slice(0, 2), logoUrl: null, primaryColor: '#2563EB', secondaryColor: '#0891B2' }, modules: [...plan.modules], usersLimit: plan.usersLimit,
      notificationSettings: { emailOnDelay: true, emailOnInvoiceOverdue: true, pushOnStatusChange: true, dailyDigest: false, clientNotifications: true },
      agencies: [{ id: `${id}-ag-1`, name: 'Siège', type: 'siège', city: input.city, address: '', phone: input.phone }],
      createdAt: new Date().toISOString().slice(0, 10), mrrXof: plan.priceMonthlyXof,
    };
    const admin: User = {
      id: `usr-${id}-tenant_admin`, tenantId: id, roleKey: 'tenant_admin', firstName: input.adminFirstName, lastName: input.adminLastName, email: input.adminEmail, phone: input.phone,
      avatarColor: '#2563EB', status: 'invited', lastLoginAt: new Date().toISOString(), jobTitle: 'Administrateur',
    };
    this.tenants.update((l) => [tenant, ...l]);
    this.repo.createTenant(tenant, admin).subscribe(() => this.reloadStats());
    this.log(`a créé l’entreprise ${tenant.name}`, tenant, 'success');
    return tenant;
  }

  update(tenant: Tenant, logMessage?: string): void {
    this.tenants.update((l) => l.map((t) => (t.id === tenant.id ? tenant : t)));
    this.repo.saveTenant(tenant).subscribe();
    if (logMessage) this.log(logMessage, tenant, 'info');
  }

  setStatus(id: string, status: TenantStatus): void {
    const t = this.byId(id);
    if (!t) return;
    this.update({ ...t, status }, status === 'suspended' ? 'a suspendu l’entreprise' : 'a activé l’entreprise');
  }

  setModules(id: string, modules: ModuleKey[]): void {
    const t = this.byId(id);
    if (t) this.update({ ...t, modules }, `a modifié les modules souscrits (${modules.length} actifs)`);
  }

  changePlan(id: string, plan: PlanKey): void {
    const t = this.byId(id);
    if (!t) return;
    const p = PLAN_BY_KEY[plan];
    this.update({ ...t, plan, usersLimit: p.usersLimit, mrrXof: p.priceMonthlyXof, modules: Array.from(new Set([...t.modules.filter((m) => p.modules.includes(m)), ...p.modules])) }, `a modifié le plan en ${p.name}`);
  }

  resetDemo(): void {
    this.repo.resetDemoData().subscribe(() => this.refresh.bump());
  }

  private log(action: string, tenant: Tenant, level: PlatformActivity['level']): void {
    const entry: PlatformActivity = {
      id: `pact-${Date.now()}`, at: new Date().toISOString(), actor: this.auth.fullName() || 'Système', action, tenantId: tenant.id, tenantName: tenant.name, level,
    };
    this.activity.update((l) => [entry, ...l]);
    this.repo.logActivity(entry).subscribe();
  }

  logPlatformAction(action: string, level: PlatformActivity['level'] = 'info'): void {
    const entry: PlatformActivity = { id: `pact-${Date.now()}`, at: new Date().toISOString(), actor: this.auth.fullName() || 'Système', action, level };
    this.activity.update((l) => [entry, ...l]);
    this.repo.logActivity(entry).subscribe();
  }
}
