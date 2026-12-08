import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { PLANS, PLAN_BY_KEY } from '../../../core/data/seed-catalog';
import { PlanKey, Tenant, TenantStatus } from '../../../core/models/tenant.model';
import { PlatformService } from '../../../core/services/platform.service';
import { Column, NX_UI } from '../../../shared/ui';
import { PlatformAnalyticsService } from '../shared/platform-analytics.service';
import { TenantActionsService } from '../shared/tenant-actions.service';
import { NxTenantCard } from './tenant-card';
import { NxTenantCreateModal } from './tenant-create-modal';

type SortKey = 'name' | 'createdAt' | 'mrr' | 'users';

@Component({
  selector: 'nx-tenants-page',
  imports: [...NX_UI, NxTenantCard, NxTenantCreateModal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page space-y-5">
      <nx-page-header eyebrow="Platform Administration" title="Entreprises clientes" subtitle="Créez, suivez et administrez les espaces isolés de chaque entreprise.">
        <button type="button" class="btn btn-primary" (click)="createOpen.set(true)"><nx-icon name="plus" [size]="16" />Nouvelle entreprise</button>
      </nx-page-header>

      <div class="card card-pad flex flex-wrap items-center gap-3">
        <label class="relative min-w-52 flex-1 sm:max-w-xs">
          <nx-icon name="search" [size]="16" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
          <input class="input input-sm !pl-9" type="search" placeholder="Nom, ville, email…" [value]="query()" (input)="query.set($any($event.target).value)" aria-label="Rechercher une entreprise" />
        </label>
        <div class="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par statut">
          @for (s of statusChips(); track s.key) {
            <button type="button" class="chip" [class.active]="status() === s.key" (click)="status.set(s.key)">{{ s.label }} <span class="mono opacity-70">{{ s.count }}</span></button>
          }
        </div>
        <select class="select select-sm !w-auto" [value]="plan()" (change)="plan.set($any($event.target).value)" aria-label="Filtrer par plan">
          <option value="all">Tous les plans</option>
          @for (p of plans; track p.key) { <option [value]="p.key">{{ p.name }}</option> }
        </select>
        <select class="select select-sm !w-auto" [value]="sort()" (change)="sort.set($any($event.target).value)" aria-label="Trier">
          <option value="name">Tri : nom</option><option value="createdAt">Tri : plus récentes</option><option value="mrr">Tri : MRR</option><option value="users">Tri : utilisateurs</option>
        </select>
        <div class="ml-auto flex gap-1" role="group" aria-label="Mode d’affichage">
          <button type="button" class="btn btn-icon btn-sm" [class]="view() === 'grid' ? 'btn-soft' : 'btn-ghost'" (click)="view.set('grid')" aria-label="Grille" title="Grille"><nx-icon name="layout-grid" [size]="16" /></button>
          <button type="button" class="btn btn-icon btn-sm" [class]="view() === 'list' ? 'btn-soft' : 'btn-ghost'" (click)="view.set('list')" aria-label="Liste" title="Liste"><nx-icon name="list" [size]="16" /></button>
        </div>
      </div>

      @if (platform.loading()) {
        <nx-skeleton variant="cards" [count]="3" />
      } @else if (filtered().length === 0) {
        <div class="card"><nx-empty icon="building2" title="Aucune entreprise" text="Aucune entreprise ne correspond à ces critères.">
          <button type="button" class="btn btn-secondary btn-sm" (click)="clearFilters()">Réinitialiser les filtres</button></nx-empty></div>
      } @else if (view() === 'grid') {
        <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          @for (t of filtered(); track t.id) { <nx-tenant-card [tenant]="t" (actAs)="actions.actAs($event)" (toggle)="toggle($event)" /> }
        </div>
      } @else {
        <nx-table [columns]="columns" [rows]="filtered()" [searchable]="false" [clickable]="true" (rowClick)="open($event)">
          <ng-template nxCell="name" let-t>
            <span class="flex items-center gap-3"><nx-tenant-logo [monogram]="t.branding.monogram" [color]="t.branding.primaryColor" [logoUrl]="t.branding.logoUrl" [size]="30" />
              <span class="min-w-0"><b class="block truncate text-ink">{{ t.name }}</b><span class="block truncate text-xs text-muted">{{ t.email }}</span></span></span>
          </ng-template>
          <ng-template nxCell="status" let-t><nx-status kind="tenant" [value]="t.status" /></ng-template>
          <ng-template nxCell="plan" let-t><nx-badge tone="info">{{ planName(t.plan) }}</nx-badge></ng-template>
          <ng-template nxCell="users" let-t><span class="mono text-[13px]"><b>{{ usersOf(t.id) }}</b><span class="text-muted"> / {{ t.usersLimit }}</span></span></ng-template>
          <ng-template nxCell="mrr" let-t><span class="mono text-[13px]">{{ t.mrrXof | xof:'compact' }}</span></ng-template>
          <ng-template nxCell="actions" let-t>
            <span class="flex justify-end gap-1">
              <button type="button" class="btn btn-soft btn-sm" (click)="$event.stopPropagation(); actions.actAs(t)">Agir</button>
              <button type="button" class="btn btn-ghost btn-icon btn-sm" [attr.aria-label]="t.status === 'suspended' ? 'Activer' : 'Suspendre'" (click)="$event.stopPropagation(); toggle(t)"><nx-icon [name]="t.status === 'suspended' ? 'play' : 'pause'" [size]="15" /></button>
            </span>
          </ng-template>
        </nx-table>
      }
    </div>
    <nx-tenant-create-modal [(open)]="createOpen" (created)="onCreated($event)" />
  `,
})
export class TenantsPage {
  protected readonly platform = inject(PlatformService);
  protected readonly actions = inject(TenantActionsService);
  private readonly router = inject(Router);
  private readonly analytics = inject(PlatformAnalyticsService);

  /** Paramètre d'URL `?create=1` : ouvre directement l'assistant de création. */
  readonly create = input<string>();

  protected readonly plans = PLANS;
  protected readonly query = signal('');
  protected readonly status = signal<'all' | TenantStatus>('all');
  protected readonly plan = signal<'all' | PlanKey>('all');
  protected readonly sort = signal<SortKey>('name');
  protected readonly view = signal<'grid' | 'list'>('grid');
  protected readonly createOpen = signal(false);

  protected readonly statusChips = computed(() => {
    const t = this.platform.tenants();
    const n = (s: TenantStatus) => t.filter((x) => x.status === s).length;
    return [
      { key: 'all' as const, label: 'Toutes', count: t.length }, { key: 'active' as const, label: 'Actives', count: n('active') },
      { key: 'trial' as const, label: 'En essai', count: n('trial') }, { key: 'suspended' as const, label: 'Suspendues', count: n('suspended') },
    ];
  });

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const list = this.platform.tenants().filter((t) =>
      (this.status() === 'all' || t.status === this.status()) && (this.plan() === 'all' || t.plan === this.plan())
      && (!q || `${t.name} ${t.legalName} ${t.city} ${t.country} ${t.email}`.toLowerCase().includes(q)));
    const by: Record<SortKey, (a: Tenant, b: Tenant) => number> = {
      name: (a, b) => a.name.localeCompare(b.name, 'fr'),
      createdAt: (a, b) => b.createdAt.localeCompare(a.createdAt),
      mrr: (a, b) => b.mrrXof - a.mrrXof,
      users: (a, b) => this.usersOf(b.id) - this.usersOf(a.id),
    };
    return [...list].sort(by[this.sort()]);
  });

  protected readonly columns: Column<Tenant>[] = [
    { key: 'name', label: 'Entreprise', value: (t) => t.name, sortable: true },
    { key: 'status', label: 'Statut', value: (t) => t.status, sortable: true, hideBelow: 'sm' },
    { key: 'plan', label: 'Plan', value: (t) => t.plan, sortable: true, hideBelow: 'md' },
    { key: 'users', label: 'Utilisateurs', value: (t) => this.usersOf(t.id), sortable: true, hideBelow: 'md' },
    { key: 'mrr', label: 'MRR', value: (t) => t.mrrXof, sortable: true, align: 'right', hideBelow: 'lg' },
    { key: 'actions', label: '', align: 'right' },
  ];

  constructor() {
    this.platform.reloadStats();
    effect(() => { if (this.create()) untracked(() => this.createOpen.set(true)); });
  }

  protected planName(k: PlanKey): string { return PLAN_BY_KEY[k].name; }
  protected usersOf(id: string): number { return this.analytics.staffCount(id); }
  protected open(t: Tenant): void { void this.router.navigate(['/platform/tenants', t.id]); }
  protected clearFilters(): void { this.query.set(''); this.status.set('all'); this.plan.set('all'); }
  protected toggle(t: Tenant): void { void this.actions.setStatus(t, t.status === 'suspended' ? 'active' : 'suspended'); }
  protected onCreated(t: Tenant): void { void this.router.navigate(['/platform/tenants', t.id]); }
}
