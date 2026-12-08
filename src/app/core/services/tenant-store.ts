import { Injectable, Signal, computed, effect, inject, signal, untracked } from '@angular/core';
import { TenantCollectionKey } from '../data/seed';
import { Row, TenantDataRepository } from '../repositories/repositories';
import { AuthService } from './auth.service';

/** Jeton global de rechargement (incrémenté lors d'une réinitialisation des données de démo). */
@Injectable({ providedIn: 'root' })
export class RefreshService {
  readonly token = signal(0);
  bump(): void { this.token.update((v) => v + 1); }
}

/**
 * Magasin réactif d'une collection d'un tenant.
 * - Se (re)charge automatiquement quand le tenant actif change : AUCUNE donnée d'un autre tenant ne subsiste.
 * - Les mutations sont optimistes puis déléguées au repository (mock aujourd'hui, REST demain).
 * À instancier dans un contexte d'injection (champ de service) via `TenantStoreFactory.create()`.
 */
export class EntityStore<K extends TenantCollectionKey, T extends { id: string } = Row<K> & { id: string }> {
  readonly items = signal<T[]>([]);
  readonly loading = signal(true);
  readonly count = computed(() => this.items().length);
  private loadSeq = 0;

  constructor(
    private readonly repo: TenantDataRepository,
    readonly key: K,
    private readonly tenantId: Signal<string | null>,
    refresh: Signal<number>,
  ) {
    effect(() => {
      const tid = this.tenantId();
      refresh();
      untracked(() => this.load(tid));
    });
  }

  byId(id: string | null | undefined): T | undefined {
    return id ? this.items().find((x) => x.id === id) : undefined;
  }

  upsert(item: T): T {
    const tid = this.tenantId();
    if (!tid) return item;
    this.items.update((list) => {
      const i = list.findIndex((x) => x.id === item.id);
      if (i >= 0) { const copy = [...list]; copy[i] = item; return copy; }
      return [item, ...list];
    });
    this.repo.upsert(tid, this.key, item as unknown as Row<K>).subscribe();
    return item;
  }

  patch(id: string, changes: Partial<T>): T | undefined {
    const current = this.byId(id);
    return current ? this.upsert({ ...current, ...changes }) : undefined;
  }

  remove(id: string): void {
    const tid = this.tenantId();
    if (!tid) return;
    this.items.update((list) => list.filter((x) => x.id !== id));
    this.repo.remove(tid, this.key, id).subscribe();
  }

  private load(tid: string | null): void {
    const seq = ++this.loadSeq;
    this.items.set([]);
    if (!tid) { this.loading.set(false); return; }
    this.loading.set(true);
    this.repo.list(tid, this.key).subscribe((list) => {
      if (seq !== this.loadSeq) return;
      this.items.set(list as unknown as T[]);
      this.loading.set(false);
    });
  }
}

@Injectable({ providedIn: 'root' })
export class TenantStoreFactory {
  private readonly repo = inject(TenantDataRepository);
  private readonly auth = inject(AuthService);
  private readonly refresh = inject(RefreshService);

  /** Identifiant du tenant actif (null pour la plateforme sans contexte tenant). */
  readonly tenantId = computed(() => this.auth.session()?.tenantId ?? null);

  create<K extends TenantCollectionKey>(key: K): EntityStore<K> {
    return new EntityStore<K>(this.repo, key, this.tenantId, this.refresh.token);
  }
}
