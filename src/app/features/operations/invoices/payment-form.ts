import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Invoice } from '../../../core/models/operations.model';
import { OperationsService } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI, formatXof } from '../../../shared/ui';

/** Enregistrement d'un paiement (total ou partiel) sur une facture. */
@Component({
  selector: 'nx-payment-form',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" title="Enregistrer un paiement" [subtitle]="invoice() ? invoice()!.number + ' — ' + clientName() : ''" [width]="480">
      @if (invoice()) {
        <div class="mb-4 grid grid-cols-3 gap-3 text-center">
          <div class="rounded-xl bg-surface-2 p-3"><p class="eyebrow">Montant</p><p class="mono mt-1 text-[13px] font-bold">{{ invoice()!.amountXof | xof: 'compact' }}</p></div>
          <div class="rounded-xl bg-surface-2 p-3"><p class="eyebrow">Déjà réglé</p><p class="mono mt-1 text-[13px] font-bold text-success">{{ invoice()!.paidXof | xof: 'compact' }}</p></div>
          <div class="rounded-xl bg-surface-2 p-3"><p class="eyebrow">Reste dû</p><p class="mono mt-1 text-[13px] font-bold text-danger">{{ rest() | xof: 'compact' }}</p></div>
        </div>
      }
      <form [formGroup]="form" (ngSubmit)="save()">
        <label class="label" for="pay-amount">Montant encaissé (FCFA) *</label>
        <input id="pay-amount" class="input mono" type="number" min="1" [max]="rest()" formControlName="amountXof" />
        @if (form.controls.amountXof.touched && form.controls.amountXof.invalid) { <p class="error">Saisissez un montant compris entre 1 et {{ rest() | xof }}.</p> }
        <button type="button" class="btn btn-ghost btn-sm mt-2 !px-2 text-brand" (click)="form.controls.amountXof.setValue(rest())">Solder la facture ({{ rest() | xof }})</button>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="button" class="btn btn-primary" (click)="save()"><nx-icon name="check" [size]="16" />Enregistrer le paiement</button>
      </div>
    </nx-modal>
  `,
})
export class PaymentForm {
  private readonly ops = inject(OperationsService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly open = model(false);
  readonly invoice = input<Invoice | null>(null);

  protected readonly rest = computed(() => (this.invoice() ? this.invoice()!.amountXof - this.invoice()!.paidXof : 0));
  protected readonly clientName = computed(() => this.ops.clientName(this.invoice()?.clientId));
  protected readonly form = this.fb.group({ amountXof: this.fb.control(0, [Validators.required, Validators.min(1)]) });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.form.reset({ amountXof: this.rest() });
    });
  }

  protected save(): void {
    const inv = this.invoice();
    const amount = Number(this.form.controls.amountXof.value);
    if (!inv || this.form.invalid || amount > this.rest()) { this.form.markAllAsTouched(); this.form.controls.amountXof.setErrors({ max: true }); return; }
    this.ops.recordPayment(inv.id, amount);
    this.toast.success('Paiement enregistré', `${formatXof(amount)} sur ${inv.number}${amount >= this.rest() ? ' — facture soldée' : ''}.`);
    this.open.set(false);
  }
}
