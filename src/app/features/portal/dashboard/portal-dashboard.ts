import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MODE_LABEL, OPERATION_TYPE_LABEL } from '../../../core/models/operations.model';
import { NotificationService } from '../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../core/services/auth.service';
import { NX_UI } from '../../../shared/ui';
import { PortalService } from '../portal.service';
import { etaLabel, modeIcon } from '../tracking';
import { TrackingSteps } from '../ui/tracking-steps';

@Component({
  selector: 'nx-portal-dashboard',
  imports: [RouterLink, DatePipe, TrackingSteps, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="eyebrow mb-1.5 !text-brand">{{ portal.client()?.name }}</p>
          <h1 class="text-[28px] leading-tight font-bold tracking-tight text-ink">Bonjour, {{ auth.user()?.firstName }}</h1>
          <p class="mt-1 text-[13.5px] text-muted">
            @if (portal.inProgress().length) { {{ portal.inProgress().length }} dossier{{ portal.inProgress().length > 1 ? 's' : '' }} en cours de traitement. }
            @else { Aucun dossier en cours pour le moment. }
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <a routerLink="/portal/quotes" [queryParams]="{ new: 1 }" class="btn btn-primary"><nx-icon name="quote" [size]="16" />Demander un devis</a>
          <a routerLink="/portal/shipments" class="btn btn-secondary"><nx-icon name="package-search" [size]="16" />Suivre un dossier</a>
        </div>
      </header>

      @if (portal.loading()) {
        <nx-skeleton variant="cards" [count]="4" [height]="110" />
      } @else {
        <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Indicateurs">
          <nx-stat label="Dossiers en cours" [value]="portal.inProgress().length" icon="package" tone="info" [hint]="portal.shipments().length + ' dossiers au total'" />
          <nx-stat label="Livrés" [value]="portal.delivered().length" icon="package-check" tone="success" hint="Dossiers livrés ou clôturés" />
          <nx-stat label="Reste à payer" [value]="portal.amountDue() | xof: 'compact'" icon="wallet" [tone]="overdue() ? 'danger' : 'warning'" [hint]="portal.invoicesToPay().length + ' facture(s) ouverte(s)'" />
          <nx-stat label="Devis & réclamations" [value]="pendingQuotes() + openClaims()" icon="message-square" tone="cyan" [hint]="pendingQuotes() + ' devis · ' + openClaims() + ' réclamation(s)'" />
        </section>

        <div class="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div class="space-y-6">
            @if (portal.featured(); as s) {
              <article class="card card-pad">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="flex items-center gap-3">
                    <nx-tone-icon [icon]="icon(s.mode)" tone="info" [size]="44" />
                    <div>
                      <p class="eyebrow">Dossier à la une</p>
                      <h2 class="mono text-lg font-bold text-ink">{{ s.reference }}</h2>
                    </div>
                  </div>
                  <nx-status kind="shipment" [value]="s.status" />
                </div>
                <p class="mt-4 text-[15px] font-semibold text-ink">{{ s.origin.city }} <nx-icon name="arrow-right" [size]="14" class="mx-1 text-faint" /> {{ s.destination.city }}</p>
                <p class="mt-0.5 text-[13px] text-muted">{{ s.goods }} · {{ modeLabel[s.mode] }} · {{ typeLabel[s.type] }}</p>
                <div class="mt-6"><nx-tracking-steps [status]="s.status" /></div>
                <div class="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <div class="text-[13px]"><span class="text-muted">Arrivée estimée</span> <b class="ml-1 text-ink">{{ s.eta | date: 'dd MMM y' }}</b> <span class="ml-1 text-brand">· {{ eta(s) }}</span></div>
                  <a [routerLink]="['/portal/shipments', s.id]" class="btn btn-primary btn-sm">Voir le suivi détaillé<nx-icon name="arrow-right" [size]="15" /></a>
                </div>
              </article>
            } @else {
              <div class="card"><nx-empty icon="package" title="Aucun dossier pour le moment" text="Vos dossiers apparaîtront ici dès leur ouverture par votre transitaire."><a routerLink="/portal/quotes" [queryParams]="{ new: 1 }" class="btn btn-primary btn-sm">Demander un devis</a></nx-empty></div>
            }

            <section class="grid gap-4 sm:grid-cols-3" aria-label="Raccourcis">
              @for (a of shortcuts; track a.label) {
                <a [routerLink]="a.link" [queryParams]="a.params" class="card card-pad group flex items-center gap-3 transition-shadow hover:shadow-pop">
                  <nx-tone-icon [icon]="a.icon" [tone]="a.tone" [size]="40" />
                  <span class="min-w-0"><b class="block text-[13.5px] text-ink">{{ a.label }}</b><span class="block truncate text-xs text-muted">{{ a.hint }}</span></span>
                </a>
              }
              <button type="button" class="card card-pad flex items-center gap-3 text-left transition-shadow hover:shadow-pop" (click)="portal.openContact()">
                <nx-tone-icon icon="headset" tone="violet" [size]="40" />
                <span class="min-w-0"><b class="block text-[13.5px] text-ink">Contacter mon gestionnaire</b><span class="block truncate text-xs text-muted">Réponse sous 24 h ouvrées</span></span>
              </button>
            </section>
          </div>

          <aside class="space-y-6">
            @if (portal.manager(); as m) {
              <article class="card card-pad">
                <p class="eyebrow mb-3">Votre gestionnaire de compte</p>
                <div class="flex items-center gap-3">
                  <nx-avatar [text]="m.firstName[0] + m.lastName[0]" [color]="m.avatarColor" [size]="48" />
                  <div class="min-w-0"><b class="block text-ink">{{ m.firstName }} {{ m.lastName }}</b><span class="block truncate text-xs text-muted">{{ m.jobTitle }}</span></div>
                </div>
                <ul class="mt-4 space-y-1.5 text-[13px] text-muted">
                  <li class="flex items-center gap-2"><nx-icon name="phone" [size]="14" />{{ m.phone }}</li>
                  <li class="flex items-center gap-2"><nx-icon name="mail" [size]="14" /><span class="truncate">{{ m.email }}</span></li>
                </ul>
                <button type="button" class="btn btn-secondary mt-4 w-full" (click)="portal.openContact()"><nx-icon name="message-circle" [size]="16" />Envoyer un message</button>
              </article>
            }
            <article class="card">
              <header class="flex items-center justify-between border-b border-line px-5 py-3.5">
                <h2 class="card-title">Notifications</h2>
                @if (notifications.clientUnread() > 0) { <button type="button" class="text-xs font-semibold text-brand" (click)="notifications.markAllRead()">Tout marquer comme lu</button> }
              </header>
              <ul class="divide-y divide-line">
                @for (n of portal.notificationList().slice(0, 5); track n.id) {
                  <li>
                    <button type="button" class="flex w-full gap-3 px-5 py-3 text-left hover:bg-surface-2" (click)="open(n.id, n.link)">
                      <span class="mt-1.5 size-2 shrink-0 rounded-full" [class]="n.read ? 'bg-line' : 'bg-brand'"></span>
                      <span class="min-w-0"><b class="block text-[13px] text-ink">{{ n.title }}</b><span class="line-clamp-2 text-xs text-muted">{{ n.body }}</span><span class="mt-0.5 block text-[11px] text-faint">{{ n.at | ago }}</span></span>
                    </button>
                  </li>
                } @empty { <li><nx-empty icon="bell" title="Aucune notification" text="Vous serez alerté à chaque étape de vos expéditions." /></li> }
              </ul>
            </article>
          </aside>
        </div>
      }
    </div>
  `,
})
export class PortalDashboard {
  protected readonly portal = inject(PortalService);
  protected readonly auth = inject(AuthService);
  protected readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);

  protected readonly modeLabel = MODE_LABEL;
  protected readonly typeLabel = OPERATION_TYPE_LABEL;
  protected readonly icon = modeIcon;
  protected readonly eta = etaLabel;

  protected readonly overdue = computed(() => this.portal.invoices().some((i) => this.portal.invoiceStatus(i) === 'overdue'));
  protected readonly pendingQuotes = computed(() => this.portal.quotes().filter((q) => ['new', 'in_progress', 'sent'].includes(q.status)).length);
  protected readonly openClaims = computed(() => this.portal.claims().filter((c) => c.status === 'open' || c.status === 'in_review').length);

  protected readonly shortcuts = [
    { label: 'Demander un devis', hint: 'Nouvelle expédition', icon: 'quote', tone: 'info' as const, link: '/portal/quotes', params: { new: 1 } },
    { label: 'Créer une réclamation', hint: 'Un problème à signaler ?', icon: 'triangle-alert', tone: 'warning' as const, link: '/portal/claims', params: { new: 1 } },
  ];

  protected open(id: string, link?: string): void {
    this.notifications.markRead(id);
    if (link) void this.router.navigateByUrl(link);
  }
}
