import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { forkJoin, of } from 'rxjs';
import { TenantCollectionKey } from '../../../core/data/seed';
import { User } from '../../../core/models/auth.model';
import { AuditEvent } from '../../../core/models/compliance.model';
import { Shipment } from '../../../core/models/operations.model';
import { PlatformService } from '../../../core/services/platform.service';
import { RefreshService } from '../../../core/services/tenant-store';
import { PlatformRepository, TenantDataRepository } from '../../../core/repositories/repositories';

export const TENANT_COLORS = ['#2563EB', '#0891B2', '#D97706', '#7C3AED', '#16A34A', '#DC2626', '#0F766E', '#BE185D'];

const EXPORT_KEYS: TenantCollectionKey[] = [
  'users', 'clients', 'partners', 'shipments', 'timeline', 'comments', 'documents', 'expenses', 'invoices', 'incidents', 'quotes', 'claims',
  'notifications', 'interventions', 'procedures', 'validations', 'nonConformities', 'controls', 'actionPlans', 'habilitations', 'audit', 'agentRuns',
];

export interface TenantGrowth {
  tenantId: string;
  name: string;
  color: string;
  monthly: number[];
  cumulative: number[];
}

/**
 * Analyse transverse de la plateforme. Lit, via les repositories (donc remplaçable par une API REST),
 * les dossiers/utilisateurs/audit de chaque tenant pour le seul usage de l'administration Kyao.
 */
@Injectable({ providedIn: 'root' })
export class PlatformAnalyticsService {
  private readonly data = inject(TenantDataRepository);
  private readonly platformRepo = inject(PlatformRepository);
  private readonly platform = inject(PlatformService);
  private readonly refresh = inject(RefreshService);

  readonly shipments = signal<Record<string, Shipment[]>>({});
  readonly users = signal<Record<string, User[]>>({});
  readonly audit = signal<Record<string, AuditEvent[]>>({});
  readonly loading = signal(true);

  private readonly tenantKey = computed(() => this.platform.tenants().map((t) => t.id).join('|'));

  /** Libellés des 12 derniers mois (ex. « déc. »). */
  readonly months = computed(() => buildMonths(12));

  readonly growth = computed<TenantGrowth[]>(() => {
    const months = this.months();
    const ships = this.shipments();
    return this.platform.tenants().map((t, i) => {
      const list = ships[t.id] ?? [];
      const monthly = months.map((m) => list.filter((s) => s.openedAt.slice(0, 7) === m.key).length);
      const before = list.filter((s) => s.openedAt.slice(0, 7) < months[0].key).length;
      let acc = before;
      const cumulative = monthly.map((n) => (acc += n));
      return { tenantId: t.id, name: t.name, color: TENANT_COLORS[i % TENANT_COLORS.length], monthly, cumulative };
    });
  });

  /** Licences consommées : comptes internes (hors clients externes du portail). */
  staffCount(tenantId: string): number {
    return (this.users()[tenantId] ?? []).filter((u) => u.roleKey !== 'external_client').length;
  }

  constructor() {
    effect(() => {
      this.tenantKey();
      this.refresh.token();
      untracked(() => this.reload());
    });
  }

  /** Recharge les jeux de données (à appeler à l'ouverture d'un écran d'analyse). */
  reload(): void {
    const ids = this.platform.tenants().map((t) => t.id);
    if (!ids.length) { this.loading.set(false); return; }
    this.loading.set(true);
    forkJoin(ids.map((id) => forkJoin({
      shipments: this.data.list(id, 'shipments'), users: this.data.list(id, 'users'), audit: this.data.list(id, 'audit'),
    }))).subscribe((all) => {
      const ships: Record<string, Shipment[]> = {};
      const users: Record<string, User[]> = {};
      const audit: Record<string, AuditEvent[]> = {};
      ids.forEach((id, i) => { ships[id] = all[i].shipments; users[id] = all[i].users; audit[id] = all[i].audit; });
      this.shipments.set(ships);
      this.users.set(users);
      this.audit.set(audit);
      this.loading.set(false);
    });
  }

  /** Export JSON du jeu de données de démonstration complet (plateforme + tous les tenants). */
  exportDataset(): Promise<object> {
    const tenants = this.platform.tenants();
    return new Promise((resolve) => {
      forkJoin({
        platform: forkJoin({ tenants: this.platformRepo.tenants(), activity: this.platformRepo.activity(), stats: this.platformRepo.stats() }),
        tenants: tenants.length
          ? forkJoin(tenants.map((t) => forkJoin(EXPORT_KEYS.map((k) => this.data.list(t.id, k))))) : of([]),
      }).subscribe(({ platform, tenants: all }) => {
        const byTenant: Record<string, Record<string, unknown[]>> = {};
        tenants.forEach((t, i) => { byTenant[t.id] = Object.fromEntries(EXPORT_KEYS.map((k, j) => [k, all[i][j]])); });
        resolve({ exportedAt: new Date().toISOString(), generator: 'Kyao Nexus — jeu de démonstration (données fictives)', platform, tenants: byTenant });
      });
    });
  }
}

function buildMonths(n: number): { key: string; label: string }[] {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { key, label: d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '') };
  });
}
