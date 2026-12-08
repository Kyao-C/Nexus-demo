import { Injectable, signal } from '@angular/core';
import { buildDemoSnapshot, DemoSnapshot, PlatformDataset, SNAPSHOT_VERSION, TenantCollectionKey, TenantDataset } from './seed';

const STORAGE_KEY = 'nexus.demo';

/**
 * Magasin local des données de démonstration (simule la base de données).
 * Chaque tenant possède son propre jeu de données : aucune donnée n'est partagée entre tenants.
 * Persisté dans localStorage ; `reset()` régénère l'ensemble du jeu de démonstration.
 */
@Injectable({ providedIn: 'root' })
export class DemoStore {
  private snapshot: DemoSnapshot = this.load();
  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  /** Incrémenté à chaque réinitialisation afin que les magasins d'entités se rechargent. */
  readonly revision = signal(0);

  get platform(): PlatformDataset { return this.snapshot.platform; }
  get tenantIds(): string[] { return Object.keys(this.snapshot.tenants); }

  tenantData(tenantId: string): TenantDataset {
    const data = this.snapshot.tenants[tenantId];
    if (!data) throw new Error(`Tenant inconnu : ${tenantId}`);
    return data;
  }

  hasTenant(tenantId: string): boolean { return !!this.snapshot.tenants[tenantId]; }

  collection<K extends TenantCollectionKey>(tenantId: string, key: K): TenantDataset[K] {
    return this.tenantData(tenantId)[key];
  }

  setCollection<K extends TenantCollectionKey>(tenantId: string, key: K, items: TenantDataset[K]): void {
    this.tenantData(tenantId)[key] = items;
    this.persist();
  }

  addTenantDataset(tenantId: string, dataset: TenantDataset): void {
    this.snapshot.tenants[tenantId] = dataset;
    this.persist();
  }

  commitPlatform(): void { this.persist(); }

  reset(): void {
    this.snapshot = buildDemoSnapshot();
    this.persist(true);
    this.revision.update((v) => v + 1);
  }

  private load(): DemoSnapshot {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoSnapshot;
        if (parsed.version === SNAPSHOT_VERSION) return parsed;
      }
    } catch { /* données corrompues → régénération */ }
    return buildDemoSnapshot();
  }

  private persist(immediate = false): void {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    const write = () => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshot)); } catch { /* quota dépassé : on ignore en démo */ }
    };
    if (immediate) write(); else this.persistTimer = setTimeout(write, 350);
  }
}
