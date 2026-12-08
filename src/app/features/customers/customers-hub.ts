import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { NX_UI, TabItem } from '../../shared/ui';
import { ClaimsPanel } from './claims/claims-panel';
import { CustomerService } from './customers.service';
import { PortalAccess } from './access/portal-access';
import { Portfolio } from './portfolio/portfolio';
import { QuotesBoard } from './quotes/quotes-board';

type HubTab = 'quotes' | 'claims' | 'portal' | 'portfolio';
const TABS: HubTab[] = ['quotes', 'claims', 'portal', 'portfolio'];

/** Hub clients interne : devis, réclamations, accès portail et portefeuille. L'onglet actif est porté par `?tab=`. */
@Component({
  selector: 'nx-customers-hub',
  imports: [QuotesBoard, ClaimsPanel, PortalAccess, Portfolio, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Customer" title="Clients & devis" subtitle="Pilotez la relation client : pipeline commercial, réclamations, accès au portail et portefeuille." />
      @if (!canWrite()) {
        <p class="mb-4 flex items-center gap-2 rounded-xl bg-brand-soft px-4 py-2.5 text-[13px] text-brand"><nx-icon name="eye" [size]="15" />Consultation seule : votre rôle ne permet pas de modifier les devis et réclamations (simulation de droits).</p>
      }
      <nx-tabs [tabs]="tabs()" [active]="tab()" (activeChange)="setTab($event)" />
      <div class="pt-5">
        @switch (tab()) {
          @case ('quotes') { <nx-quotes-board [canWrite]="canWrite()" [canConvert]="canConvert()" /> }
          @case ('claims') { <nx-claims-panel [canWrite]="canWrite()" /> }
          @case ('portal') { <nx-portal-access [canWrite]="canWrite()" /> }
          @case ('portfolio') { <nx-portfolio /> }
        }
      </div>
    </div>
  `,
})
export class CustomersHub {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly customers = inject(CustomerService);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);

  protected readonly canWrite = computed(() => this.auth.can('customers:write'));
  protected readonly canConvert = computed(() => this.auth.can('operations:write'));

  protected readonly tab = computed<HubTab>(() => {
    const t = this.params()?.get('tab') as HubTab | null;
    return t && TABS.includes(t) ? t : 'quotes';
  });

  protected readonly tabs = computed<TabItem[]>(() => [
    { key: 'quotes', label: 'Devis', icon: 'quote', count: this.customers.pipeline().openCount },
    { key: 'claims', label: 'Réclamations', icon: 'headset', count: this.customers.claims().filter((c) => c.status === 'open' || c.status === 'in_review').length },
    { key: 'portal', label: 'Accès portail', icon: 'key', count: null },
    { key: 'portfolio', label: 'Portefeuille', icon: 'briefcase', count: null },
  ]);

  protected setTab(key: string): void {
    void this.router.navigate([], { queryParams: { tab: key }, replaceUrl: true });
  }
}
