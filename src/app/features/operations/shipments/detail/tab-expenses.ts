import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Expense, Shipment } from '../../../../core/models/operations.model';
import { AuthService } from '../../../../core/services/auth.service';
import { EXPENSE_VALIDATION_THRESHOLD_XOF, OperationsService } from '../../../../core/services/operations.service';
import { ConfirmService, ToastService } from '../../../../core/services/ui.service';
import { Column, NX_UI } from '../../../../shared/ui';

/** Onglet « Dépenses » : débours du dossier, total engagé et dépenses en attente de validation. */
@Component({
  selector: 'nx-tab-expenses',
  imports: [...NX_UI, DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-4">
      <div class="grid gap-4 sm:grid-cols-3">
        <nx-stat label="Total engagé" [value]="(total() | xof: 'compact')" icon="receipt" tone="info" [hint]="engaged().length + ' dépense(s) retenue(s)'" />
        <nx-stat label="À valider" [value]="(pendingTotal() | xof: 'compact')" icon="shield-check" tone="warning" [hint]="pending().length + ' en attente de validation'" />
        <nx-stat label="Marge de manœuvre" [value]="(margin() | xof: 'compact')" icon="piggy-bank" tone="success" hint="Valeur déclarée − dépenses engagées" />
      </div>

      <nx-table [columns]="columns" [rows]="rows()" searchPlaceholder="Rechercher une dépense…" emptyIcon="receipt" emptyTitle="Aucune dépense" emptyText="Enregistrez les débours engagés sur ce dossier (douane, port, transport…).">
        <div toolbar class="ml-auto flex items-center gap-3">
          <span class="hidden text-xs text-muted md:inline">Validation requise dès {{ threshold | xof: 'compact' }}</span>
          @if (canWrite()) { <button type="button" class="btn btn-primary btn-sm" (click)="add.emit()"><nx-icon name="plus" [size]="15" />Ajouter une dépense</button> }
        </div>
        <ng-template nxCell="date" let-e><span class="text-ink">{{ e.date | date: 'dd MMM y' }}</span></ng-template>
        <ng-template nxCell="label" let-e><p class="font-medium text-ink">{{ e.label }}</p><p class="text-xs text-muted">{{ e.supplier }}</p></ng-template>
        <ng-template nxCell="category" let-e><span class="badge badge-plain capitalize">{{ e.category }}</span></ng-template>
        <ng-template nxCell="amount" let-e><span class="mono font-semibold text-ink">{{ e.amountXof | xof }}</span></ng-template>
        <ng-template nxCell="status" let-e>
          <div class="flex flex-wrap items-center gap-2">
            <nx-status kind="expense" [value]="e.status" />
            @if (e.status === 'pending_approval') { <a class="text-xs font-semibold text-brand hover:underline" routerLink="/app/compliance/validations">Voir la validation</a> }
          </div>
        </ng-template>
        <ng-template nxCell="actions" let-e>
          @if (e.status === 'approved' && canPay()) { <button type="button" class="btn btn-ghost btn-sm" (click)="markPaid(e)"><nx-icon name="circle-check" [size]="15" />Marquer payée</button> }
        </ng-template>
      </nx-table>
    </div>
  `,
})
export class TabExpenses {
  private readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  readonly shipment = input.required<Shipment>();
  readonly add = output<void>();

  protected readonly threshold = EXPENSE_VALIDATION_THRESHOLD_XOF;
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));
  protected readonly canPay = computed(() => this.auth.can('finance:write'));
  protected readonly rows = computed(() => this.ops.expensesFor(this.shipment().id).sort((a, b) => b.date.localeCompare(a.date)));
  protected readonly engaged = computed(() => this.rows().filter((e) => e.status !== 'rejected' && e.status !== 'draft'));
  protected readonly pending = computed(() => this.rows().filter((e) => e.status === 'pending_approval'));
  protected readonly total = computed(() => this.engaged().reduce((n, e) => n + e.amountXof, 0));
  protected readonly pendingTotal = computed(() => this.pending().reduce((n, e) => n + e.amountXof, 0));
  protected readonly margin = computed(() => this.shipment().valueXof - this.total());

  protected readonly columns: Column<Expense>[] = [
    { key: 'date', label: 'Date', value: (e) => e.date, sortable: true, width: '120px' },
    { key: 'label', label: 'Libellé', value: (e) => e.label + ' ' + e.supplier, sortable: true },
    { key: 'category', label: 'Catégorie', value: (e) => e.category, sortable: true, hideBelow: 'md' },
    { key: 'amount', label: 'Montant', value: (e) => e.amountXof, sortable: true, align: 'right' },
    { key: 'status', label: 'Statut', value: (e) => e.status, sortable: true },
    { key: 'actions', label: '', align: 'right' },
  ];

  protected async markPaid(e: Expense): Promise<void> {
    const ok = await this.confirm.ask({ title: 'Marquer comme payée ?', message: `${e.label} — ${e.amountXof.toLocaleString('fr-FR')} FCFA`, confirmLabel: 'Confirmer le paiement' });
    if (!ok) return;
    this.ops.setExpenseStatus(e.id, 'paid');
    this.toast.success('Dépense payée', e.label);
  }
}
