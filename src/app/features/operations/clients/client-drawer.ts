import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, model, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Client } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { OperationsService, effectiveInvoiceStatus } from '../../../core/services/operations.service';
import { NX_UI } from '../../../shared/ui';
import { DunningService } from '../common/dunning.service';
import { clientFinance } from './client-finance';

/** Fiche client détaillée : coordonnées, créances, dossiers et factures. */
@Component({
  selector: 'nx-client-drawer',
  imports: [...NX_UI, DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-drawer [(open)]="open" [title]="client()?.name ?? 'Client'" [subtitle]="client()?.sector" [width]="560">
      @if (client(); as c) {
        <div class="space-y-5">
          <div class="flex flex-wrap items-center gap-2">
            <nx-status kind="client" [value]="c.status" />
            <span class="badge badge-plain">Client depuis le {{ c.since | date: 'dd MMM y' }}</span>
          </div>

          <div class="grid gap-3 sm:grid-cols-3">
            <div class="rounded-xl border border-line p-3"><p class="eyebrow">Encours</p><p class="mono mt-1 text-[15px] font-bold text-ink">{{ fin().outstandingXof | xof: 'compact' }}</p></div>
            <div class="rounded-xl border border-line p-3"><p class="eyebrow">Impayés échus</p><p class="mono mt-1 text-[15px] font-bold" [class]="fin().overdueXof ? 'text-danger' : 'text-ink'">{{ fin().overdueXof | xof: 'compact' }}</p></div>
            <div class="rounded-xl border border-line p-3"><p class="eyebrow">Facturé (total)</p><p class="mono mt-1 text-[15px] font-bold text-ink">{{ fin().billedXof | xof: 'compact' }}</p></div>
          </div>

          <div>
            <div class="mb-1.5 flex justify-between text-xs"><span class="text-muted">Utilisation du plafond de crédit</span><b class="mono text-ink">{{ creditUse() }}% de {{ c.creditLimitXof | xof: 'compact' }}</b></div>
            <nx-progress [value]="creditUse()" [color]="creditUse() > 85 ? 'var(--danger)' : creditUse() > 60 ? 'var(--warning)' : 'var(--success)'" />
          </div>

          <dl class="grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
            <div><dt class="text-xs text-muted">Contact</dt><dd class="font-medium text-ink">{{ c.contactName }}</dd></div>
            <div><dt class="text-xs text-muted">Gestionnaire de compte</dt><dd class="font-medium text-ink">{{ manager() }}</dd></div>
            <div><dt class="text-xs text-muted">E-mail</dt><dd><a class="font-medium text-brand hover:underline" [href]="'mailto:' + c.email">{{ c.email }}</a></dd></div>
            <div><dt class="text-xs text-muted">Téléphone</dt><dd><a class="font-medium text-brand hover:underline" [href]="'tel:' + c.phone">{{ c.phone || '—' }}</a></dd></div>
            <div><dt class="text-xs text-muted">Localisation</dt><dd class="font-medium text-ink">{{ c.city }}, {{ c.country }}</dd></div>
            <div><dt class="text-xs text-muted">Conditions de paiement</dt><dd class="font-medium text-ink">{{ c.paymentTermsDays === 0 ? 'Comptant' : c.paymentTermsDays + ' jours' }}</dd></div>
          </dl>

          <nx-tabs [tabs]="tabs()" [(active)]="tab" />

          @if (tab() === 'shipments') {
            <ul class="divide-y divide-line rounded-xl border border-line">
              @for (s of shipments(); track s.id) {
                <li>
                  <a class="flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-surface-2" [routerLink]="['/app/operations/shipments', s.id]">
                    <div class="min-w-0 flex-1"><p class="mono truncate text-[13px] font-semibold text-ink">{{ s.reference }}</p><p class="truncate text-xs text-muted">{{ s.goods }} · {{ s.origin.code }} → {{ s.destination.code }}</p></div>
                    <nx-status kind="shipment" [value]="s.status" [late]="ops.isLate(s)" />
                  </a>
                </li>
              } @empty { <li><nx-empty icon="package" title="Aucun dossier" text="Ce client n’a pas encore de dossier." /></li> }
            </ul>
          } @else {
            <ul class="divide-y divide-line rounded-xl border border-line">
              @for (i of invoices(); track i.id) {
                <li class="flex items-center gap-3 px-3.5 py-2.5">
                  <div class="min-w-0 flex-1"><p class="mono truncate text-[13px] font-semibold text-ink">{{ i.number }}</p><p class="text-xs text-muted">Échéance {{ i.dueAt | date: 'dd MMM y' }} · reste {{ i.amountXof - i.paidXof | xof: 'compact' }}</p></div>
                  <span class="mono text-[13px] font-semibold text-ink">{{ i.amountXof | xof: 'compact' }}</span>
                  <nx-status kind="invoice" [value]="status(i)" />
                </li>
              } @empty { <li><nx-empty icon="receipt" title="Aucune facture" text="Aucune facture émise pour ce client." /></li> }
            </ul>
          }
        </div>
      }
      <div footer>
        @if (client() && fin().overdueXof > 0 && canFinance()) { <button type="button" class="btn btn-secondary" (click)="remind()"><nx-icon name="send" [size]="16" />Relancer</button> }
        @if (client() && canWrite()) { <button type="button" class="btn btn-primary" (click)="edit.emit(client()!)"><nx-icon name="pencil" [size]="16" />Modifier</button> }
        @if (!canWrite() && !canFinance()) { <button type="button" class="btn btn-secondary" (click)="open.set(false)">Fermer</button> }
      </div>
    </nx-drawer>
  `,
})
export class ClientDrawer {
  protected readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly identity = inject(IdentityService);
  private readonly dunning = inject(DunningService);

  readonly open = model(false);
  readonly client = input<Client | null>(null);
  readonly edit = output<Client>();

  protected readonly tab = signal('shipments');
  protected readonly canWrite = computed(() => this.auth.can('customers:write'));
  protected readonly canFinance = computed(() => this.auth.can('finance:write'));
  protected readonly status = effectiveInvoiceStatus;

  protected readonly shipments = computed(() => this.ops.shipments().filter((s) => s.clientId === this.client()?.id).sort((a, b) => b.openedAt.localeCompare(a.openedAt)));
  protected readonly invoices = computed(() => this.ops.invoices().filter((i) => i.clientId === this.client()?.id).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)));
  protected readonly fin = computed(() => clientFinance(this.ops.invoices(), this.client()?.id ?? ''));
  protected readonly manager = computed(() => this.identity.fullName(this.client()?.accountManagerId));
  protected readonly tabs = computed(() => [
    { key: 'shipments', label: 'Dossiers', icon: 'package', count: this.shipments().length },
    { key: 'invoices', label: 'Factures', icon: 'receipt', count: this.invoices().length },
  ]);
  protected readonly creditUse = computed(() => {
    const limit = this.client()?.creditLimitXof ?? 0;
    return limit > 0 ? Math.min(100, Math.round((this.fin().outstandingXof / limit) * 100)) : 0;
  });

  protected remind(): void {
    const c = this.client();
    if (c) void this.dunning.remind(c.id);
  }
}
