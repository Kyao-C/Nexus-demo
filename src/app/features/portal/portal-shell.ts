import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/audit-notification-identity.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { ThemeService, ToastService } from '../../core/services/ui.service';
import { NX_UI } from '../../shared/ui';
import { PortalContactModal } from './ui/contact-modal';

/** Enveloppe du portail client (Nexus Customer) : barre sombre, navigation en pilules, contenu arrondi. */
@Component({
  selector: 'nx-portal-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PortalContactModal, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-dvh bg-navy-deep">
      <header class="no-print mx-auto flex h-[72px] max-w-[1480px] items-center gap-4 px-4 text-white sm:px-8">
        <a routerLink="/portal/dashboard" class="flex items-center gap-3">
          @if (ctx.tenant(); as t) { <nx-tenant-logo [monogram]="t.branding.monogram" [color]="t.branding.primaryColor" [logoUrl]="t.branding.logoUrl" [size]="36" /><span class="hidden leading-tight sm:block"><b class="block text-[15px]">{{ t.name }}</b><span class="text-[11px] text-white/50">Portail client · Nexus Customer</span></span> }
        </a>

        <nav class="mx-auto hidden items-center gap-1 rounded-full bg-white/[0.07] p-1 lg:flex" aria-label="Navigation du portail">
          @for (l of links; track l.url) {
            <a [routerLink]="l.url" routerLinkActive="!bg-white !text-navy-deep shadow-sm" class="flex h-9 items-center gap-2 rounded-full px-4 text-[13px] font-semibold text-white/70 transition-colors hover:text-white"><nx-icon [name]="l.icon" [size]="16" />{{ l.label }}</a>
          }
        </nav>
        <div class="flex-1 lg:hidden"></div>

        <div class="flex items-center gap-1">
          <div class="relative" nxClickOutside (nxClickOutside)="menu.set(null)">
            <button type="button" class="relative grid size-10 place-items-center rounded-full text-white/80 hover:bg-white/10" (click)="toggle('notif')" aria-label="Notifications">
              <nx-icon name="bell" [size]="19" />@if (notifications.clientUnread() > 0) { <span class="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] leading-4 font-bold">{{ notifications.clientUnread() }}</span> }
            </button>
            @if (menu() === 'notif') {
              <div class="absolute right-0 z-50 mt-2 w-[min(360px,calc(100vw-1.5rem))] animate-rise overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-pop">
                <div class="flex items-center justify-between border-b border-line px-4 py-3"><h3 class="text-sm font-semibold">Notifications</h3><button type="button" class="text-xs font-semibold text-brand" (click)="notifications.markAllRead()">Tout marquer comme lu</button></div>
                <ul class="max-h-[340px] divide-y divide-line overflow-y-auto">
                  @for (n of notifications.forClient().slice(0, 10); track n.id) {
                    <li><button type="button" class="flex w-full gap-3 px-4 py-3 text-left hover:bg-surface-2" (click)="open(n.id, n.link)"><span class="mt-0.5 size-2 shrink-0 rounded-full" [class]="n.read ? 'bg-line' : 'bg-brand'"></span><span><b class="block text-[13px]">{{ n.title }}</b><span class="block text-xs text-muted">{{ n.body }}</span><span class="mt-1 block text-[11px] text-faint">{{ n.at | ago }}</span></span></button></li>
                  } @empty { <li><nx-empty icon="bell" title="Aucune notification" /></li> }
                </ul>
              </div>
            }
          </div>
          <div class="relative" nxClickOutside (nxClickOutside)="menu() === 'user' && menu.set(null)">
            <button type="button" class="flex items-center gap-2.5 rounded-full py-1 pr-3 pl-1 hover:bg-white/10" (click)="toggle('user')">
              @if (auth.user(); as u) { <nx-avatar [text]="auth.initials()" [color]="u.avatarColor" [size]="34" /> }
              <span class="hidden text-left leading-tight sm:block"><b class="block text-[13px]">{{ auth.fullName() }}</b><span class="text-[11px] text-white/50">{{ auth.user()?.jobTitle }}</span></span>
            </button>
            @if (menu() === 'user') {
              <div class="absolute right-0 z-50 mt-2 w-64 animate-rise rounded-2xl border border-line bg-surface p-1.5 text-[13px] text-ink shadow-pop">
                <button type="button" class="flex w-full items-center gap-3 rounded-lg px-3 py-2 hover:bg-surface-2" (click)="theme.toggle()"><nx-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" [size]="16" />{{ theme.theme() === 'dark' ? 'Thème clair' : 'Thème sombre' }}</button>
                <button type="button" class="flex w-full items-center gap-3 rounded-lg px-3 py-2 hover:bg-surface-2" (click)="switchProfile()"><nx-icon name="users-round" [size]="16" />Changer de profil démo</button>
                <div class="my-1 h-px bg-line"></div>
                <button type="button" class="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-danger hover:bg-danger/10" (click)="signOut()"><nx-icon name="log-out" [size]="16" />Se déconnecter</button>
              </div>
            }
          </div>
        </div>
      </header>

      <div class="mx-auto max-w-[1480px] px-2 pb-24 sm:px-4 lg:pb-4">
        <main class="min-h-[calc(100dvh-88px)] rounded-[28px] bg-bg"><router-outlet /></main>
      </div>

      <!-- Navigation mobile -->
      <nav class="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-white/10 bg-navy-deep/95 px-2 py-1.5 backdrop-blur lg:hidden" aria-label="Navigation du portail">
        @for (l of links; track l.url) {
          <a [routerLink]="l.url" routerLinkActive="!text-white" class="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10.5px] font-semibold text-white/50"><nx-icon [name]="l.icon" [size]="20" />{{ l.short }}</a>
        }
      </nav>
      <nx-portal-contact />
    </div>
  `,
})
export class PortalShell {
  protected readonly auth = inject(AuthService);
  protected readonly ctx = inject(TenantContextService);
  protected readonly notifications = inject(NotificationService);
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly menu = signal<'notif' | 'user' | null>(null);
  protected readonly links = [
    { url: '/portal/dashboard', label: 'Tableau de bord', short: 'Accueil', icon: 'layout-dashboard' },
    { url: '/portal/shipments', label: 'Mes dossiers', short: 'Dossiers', icon: 'package' },
    { url: '/portal/documents', label: 'Documents', short: 'Documents', icon: 'file-text' },
    { url: '/portal/invoices', label: 'Factures', short: 'Factures', icon: 'receipt' },
    { url: '/portal/quotes', label: 'Devis', short: 'Devis', icon: 'quote' },
    { url: '/portal/claims', label: 'Réclamations', short: 'Support', icon: 'headset' },
  ];

  protected toggle(m: 'notif' | 'user'): void { this.menu.update((c) => (c === m ? null : m)); }
  protected open(id: string, link?: string): void { this.notifications.markRead(id); this.menu.set(null); if (link) void this.router.navigateByUrl(link); }
  @HostListener('document:keydown.escape') onEsc(): void { this.menu.set(null); }
  protected async signOut(): Promise<void> { await this.auth.signOut(); this.toast.info('Vous êtes déconnecté'); await this.router.navigate(['/auth/login']); }
  protected async switchProfile(): Promise<void> { await this.auth.signOut(); await this.router.navigate(['/auth/login']); }
}
