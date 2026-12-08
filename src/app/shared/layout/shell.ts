import { Component, DestroyRef, HostListener, computed, effect, inject, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet, ActivatedRoute, ActivatedRouteSnapshot } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { PERMISSION_LABEL, ROLE_BY_KEY } from '../../core/data/seed-catalog';
import { I18nService } from '../../core/i18n/i18n.service';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/audit-notification-identity.service';
import { NavChild, NavItem, NavService, PageMetaService } from '../../core/services/nav.service';
import { PlatformService } from '../../core/services/platform.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { ConfirmService, ThemeService, ToastService } from '../../core/services/ui.service';
import { NX_UI } from '../ui';
import { GlobalSearch } from './global-search';

interface Crumb { label: string; url: string }

@Component({
  selector: 'nx-shell',
  imports: [RouterOutlet, RouterLink, GlobalSearch, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.html',
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly ctx = inject(TenantContextService);
  protected readonly platform = inject(PlatformService);
  protected readonly notifications = inject(NotificationService);
  protected readonly i18n = inject(I18nService);
  protected readonly theme = inject(ThemeService);
  private readonly nav = inject(NavService);
  private readonly pageMeta = inject(PageMetaService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly space: 'platform' | 'app' = this.route.snapshot.data['space'] ?? 'app';
  protected readonly collapsed = signal(localStorage.getItem('nexus.sidebar') === '1');
  protected readonly mobileOpen = signal(false);
  protected readonly menu = signal<'notif' | 'lang' | 'user' | 'tenant' | null>(null);
  protected readonly helpOpen = signal(false);
  protected readonly profileOpen = signal(false);
  protected readonly expanded = signal<Set<string>>(new Set());

  protected readonly path = toSignal(
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url.split('?')[0]), startWith(this.router.url.split('?')[0])),
    { initialValue: this.router.url.split('?')[0] },
  );

  protected readonly sections = computed(() => (this.space === 'platform' ? this.nav.platformSections() : this.nav.appSections()));
  protected readonly crumbs = computed<Crumb[]>(() => {
    this.path();
    const list: Crumb[] = [];
    let url = '';
    let snap: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    while (snap) {
      url += snap.url.map((s) => '/' + s.path).join('');
      const label = snap.data['breadcrumb'] as string | undefined;
      if (label) {
        const prev = list[list.length - 1];
        // Les routes enfants à chemin vide héritent du breadcrumb du parent : on évite le doublon.
        if (prev?.url === url) list[list.length - 1] = { label, url }; else list.push({ label, url });
      }
      snap = snap.firstChild;
    }
    const override = this.pageMeta.lastCrumb();
    if (override && list.length) list[list.length - 1] = { ...list[list.length - 1], label: override };
    return list;
  });

  protected readonly actingTenant = computed(() => this.auth.isPlatformAdmin() && this.space === 'app' ? this.ctx.tenant() : null);
  protected readonly permissionList = computed(() => (this.auth.role()?.permissions ?? []).map((p) => PERMISSION_LABEL[p]));
  protected readonly roleLabel = computed(() => this.auth.role()?.label ?? '');
  protected readonly maxWidth = computed(() => (this.collapsed() ? 76 : 268));

  constructor() {
    // `expanded` est lu sans suivi : sinon l'effet se réécrit lui-même en boucle infinie.
    effect(() => {
      const p = this.path();
      const sections = this.sections();
      untracked(() => {
        const open = new Set(this.expanded());
        for (const s of sections) for (const i of s.items) if (i.children?.some((c) => this.isChildActive(c, p))) open.add(i.id);
        if (open.size !== this.expanded().size) this.expanded.set(open);
      });
    });
    effect(() => { this.path(); untracked(() => { this.mobileOpen.set(false); this.menu.set(null); this.pageMeta.set(null); }); });
  }

  @HostListener('document:keydown.escape') onEsc(): void { this.menu.set(null); }

  protected toggleCollapsed(): void {
    this.collapsed.update((v) => !v);
    localStorage.setItem('nexus.sidebar', this.collapsed() ? '1' : '0');
  }

  protected toggleMenu(name: 'notif' | 'lang' | 'user' | 'tenant'): void { this.menu.update((m) => (m === name ? null : name)); }

  protected isChildActive(c: NavChild, path = this.path()): boolean {
    return c.exact ? path === c.route : path === c.route || path.startsWith(c.route + '/');
  }
  protected isItemActive(i: NavItem): boolean {
    const p = this.path();
    if (i.children) return i.children.some((c) => this.isChildActive(c, p));
    return !!i.route && (i.exact ? p === i.route : p === i.route || p.startsWith(i.route + '/'));
  }
  protected isOpen(i: NavItem): boolean { return this.expanded().has(i.id); }
  protected toggleItem(i: NavItem): void {
    if (this.collapsed()) { this.collapsed.set(false); }
    this.expanded.update((s) => { const n = new Set(s); if (n.has(i.id)) n.delete(i.id); else n.add(i.id); return n; });
  }

  protected actAs(tenantId: string | null): void {
    this.auth.actAsTenant(tenantId);
    this.menu.set(null);
    void this.router.navigateByUrl(tenantId ? '/app/dashboard' : '/platform/dashboard');
  }

  protected setLang(l: 'fr' | 'en'): void { this.i18n.set(l); this.menu.set(null); }

  protected openNotification(link: string | undefined, id: string): void {
    this.notifications.markRead(id);
    this.menu.set(null);
    if (link) void this.router.navigateByUrl(link);
  }

  protected async switchProfile(): Promise<void> {
    this.menu.set(null);
    await this.auth.signOut();
    await this.router.navigate(['/auth/login']);
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
    this.toast.info('Vous êtes déconnecté');
    await this.router.navigate(['/auth/login']);
  }

  protected async resetDemo(): Promise<void> {
    this.menu.set(null);
    const ok = await this.confirm.ask({
      title: 'Réinitialiser les données de démonstration ?', tone: 'danger', confirmLabel: 'Réinitialiser',
      message: 'Toutes les données (dossiers, factures, utilisateurs, journal d’audit…) de tous les tenants seront régénérées. Vous serez reconnecté.',
    });
    if (!ok) return;
    this.platform.resetDemo();
    await this.auth.signOut();
    this.toast.success('Données de démonstration réinitialisées');
    await this.router.navigate(['/auth/login']);
  }

  protected levelIcon(level: string): string {
    return level === 'danger' ? 'triangle-alert' : level === 'warning' ? 'clock' : level === 'success' ? 'circle-check' : 'info';
  }
  protected levelClass(level: string): string {
    return level === 'danger' ? 'bg-danger/10 text-danger' : level === 'warning' ? 'bg-warning/10 text-warning' : level === 'success' ? 'bg-success/10 text-success' : 'bg-brand/10 text-brand';
  }
  protected roleOf(key: string): string { return ROLE_BY_KEY[key as keyof typeof ROLE_BY_KEY]?.label ?? key; }
}
