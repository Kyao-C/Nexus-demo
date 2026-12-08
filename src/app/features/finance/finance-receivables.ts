import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NX_UI } from '../../shared/ui';
import { DunningService } from '../operations/common/dunning.service';
import { FinanceService } from './finance.service';

/** Créances : vieillissement, encours par client avec relance et factures échues prioritaires. */
@Component({
  selector: 'nx-finance-receivables',
  imports: [...NX_UI, DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section class="card card-pad">
        <div class="mb-4 flex items-start justify-between gap-3">
          <div><h2 class="card-title">Vieillissement des créances</h2><p class="card-sub">Ancienneté depuis l’émission des factures ouvertes</p></div>
          <span class="mono text-sm font-semibold text-ink">{{ total() | xof: 'compact' }}</span>
        </div>
        <ul class="space-y-3.5">
          @for (b of fin.aging(); track b.key) {
            <li>
              <div class="mb-1.5 flex items-center justify-between text-[13px]">
                <span class="flex items-center gap-2 font-medium text-ink"><i class="size-2 rounded-full" [style.background]="b.color"></i>{{ b.label }}</span>
                <span class="text-muted"><span class="mono font-semibold text-ink">{{ b.amountXof | xof: 'compact' }}</span> · {{ b.count }} facture(s)</span>
              </div>
              <nx-progress [value]="total() ? (b.amountXof / total()) * 100 : 0" [color]="b.color" />
            </li>
          }
        </ul>
      </section>

      <section class="card overflow-hidden">
        <div class="flex items-start justify-between gap-3 p-5 pb-3">
          <div><h2 class="card-title">Créances par client</h2><p class="card-sub">Encours, échu et ancienneté — relance en un clic</p></div>
          <a class="btn btn-ghost btn-sm" routerLink="/app/operations/invoices">Facturation<nx-icon name="arrow-right" [size]="14" /></a>
        </div>
        @if (fin.receivablesByClient().length) {
          <div class="overflow-x-auto">
            <table class="table-x">
              <thead><tr><th>Client</th><th class="text-right">Encours</th><th class="hidden text-right sm:table-cell">Dont échu</th><th class="hidden text-right md:table-cell">Plus ancienne</th><th></th></tr></thead>
              <tbody>
                @for (r of fin.receivablesByClient().slice(0, 8); track r.clientId) {
                  <tr>
                    <td><p class="max-w-52 truncate font-semibold text-ink">{{ r.name }}</p><p class="text-xs text-muted">{{ r.invoices }} facture(s)</p></td>
                    <td class="mono text-right font-semibold text-ink">{{ r.dueXof | xof: 'compact' }}</td>
                    <td class="mono hidden text-right sm:table-cell" [class]="r.overdueXof ? 'font-semibold text-danger' : 'text-faint'">{{ r.overdueXof | xof: 'compact' }}</td>
                    <td class="hidden text-right text-muted md:table-cell">{{ r.oldestDays }} j</td>
                    <td class="text-right">
                      @if (r.overdueXof > 0 && canWrite()) { <button type="button" class="btn btn-soft btn-sm" (click)="remind(r.clientId)"><nx-icon name="send" [size]="14" />Relancer</button> }
                      @else if (r.overdueXof > 0) { <nx-badge tone="danger" [plain]="true">Échu</nx-badge> }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <nx-empty icon="circle-check" title="Aucune créance ouverte" text="Toutes les factures émises sont soldées." />
        }
      </section>
    </div>

    <section class="card mt-5 overflow-hidden">
      <div class="flex items-start justify-between gap-3 p-5 pb-3">
        <div><h2 class="card-title">Factures en retard prioritaires</h2><p class="card-sub">Classées par montant restant dû et jours de retard</p></div>
        <span class="badge badge-danger">{{ fin.priorityInvoices().length }} en retard</span>
      </div>
      @if (fin.priorityInvoices().length) {
        <div class="overflow-x-auto">
          <table class="table-x">
            <thead><tr><th>Facture</th><th>Client</th><th class="hidden sm:table-cell">Échéance</th><th class="text-right">Retard</th><th class="text-right">Reste dû</th><th></th></tr></thead>
            <tbody>
              @for (o of fin.priorityInvoices().slice(0, 6); track o.invoice.id) {
                <tr>
                  <td><span class="mono font-semibold text-ink">{{ o.invoice.number }}</span><p class="mono text-xs text-muted">{{ o.shipmentRef }}</p></td>
                  <td><span class="block max-w-56 truncate text-ink">{{ o.clientName }}</span></td>
                  <td class="hidden text-muted sm:table-cell">{{ o.invoice.dueAt | date: 'dd MMM y' }}</td>
                  <td class="text-right font-semibold text-danger">{{ o.daysOverdue }} j</td>
                  <td class="mono text-right font-semibold text-ink">{{ o.rest | xof: 'compact' }}</td>
                  <td class="text-right">
                    @if (canWrite()) { <button type="button" class="btn btn-soft btn-sm" (click)="remind(o.invoice.clientId, o.invoice.id)"><nx-icon name="send" [size]="14" />Relancer</button> }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <nx-empty icon="circle-check" title="Aucune facture en retard" text="Tous les encours sont dans les délais de paiement." />
      }
    </section>
  `,
})
export class FinanceReceivables {
  protected readonly fin = inject(FinanceService);
  private readonly dunning = inject(DunningService);

  readonly canWrite = input(false);
  protected readonly total = computed(() => this.fin.aging().reduce((s, b) => s + b.amountXof, 0));

  protected remind(clientId: string, invoiceId?: string): void { void this.dunning.remind(clientId, invoiceId); }
}
