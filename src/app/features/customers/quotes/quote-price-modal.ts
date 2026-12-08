import { ChangeDetectionStrategy, Component, effect, inject, input, model, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Quote } from '../../../core/models/operations.model';
import { OperationsService } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI, formatXof } from '../../../shared/ui';
import { CustomerService } from '../customers.service';

/** Chiffrage d'un devis : enregistrement ou envoi au client (notification portail). */
@Component({
  selector: 'nx-quote-price-modal',
  imports: [ReactiveFormsModule, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" [title]="'Chiffrer le devis ' + (quote()?.reference ?? '')" [subtitle]="subtitle()" [width]="520">
      @if (quote(); as q) {
        <div class="mb-4 rounded-xl bg-surface-2 p-3.5 text-[13px] text-muted">
          <b class="text-ink">{{ q.originLabel }} → {{ q.destinationLabel }}</b><br />{{ q.goods ?? q.subject }}@if (q.weightKg) { · {{ q.weightKg }} kg }@if (q.volumeM3) { · {{ q.volumeM3 }} m³ }
          @if (q.notes) { <br /><span class="italic">« {{ q.notes }} »</span> }
        </div>
      }
      <form id="quote-price-form" [formGroup]="form" class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label" for="qp-amount">Montant (FCFA)</label>
          <input id="qp-amount" type="number" min="0" step="1000" class="input" formControlName="amountXof" />
          @if (form.controls.amountXof.touched && form.controls.amountXof.invalid) { <p class="error">Saisissez un montant supérieur à 0.</p> }
        </div>
        <div>
          <label class="label" for="qp-valid">Valable jusqu'au</label>
          <input id="qp-valid" type="date" class="input" formControlName="validUntil" />
          @if (form.controls.validUntil.touched && form.controls.validUntil.invalid) { <p class="error">Date de validité requise.</p> }
        </div>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="button" class="btn btn-secondary" (click)="save(false)">Enregistrer</button>
        <button type="button" class="btn btn-primary" (click)="save(true)"><nx-icon name="send" [size]="16" />Enregistrer et envoyer</button>
      </div>
    </nx-modal>
  `,
})
export class QuotePriceModal {
  readonly open = model(false);
  readonly quote = input<Quote | null>(null);

  private readonly customers = inject(CustomerService);
  private readonly ops = inject(OperationsService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly form = this.fb.group({ amountXof: [0, [Validators.required, Validators.min(1)]], validUntil: ['', Validators.required] });

  constructor() {
    effect(() => {
      const q = this.quote();
      if (this.open() && q) untracked(() => this.form.reset({ amountXof: q.amountXof, validUntil: q.validUntil }));
    });
  }

  protected subtitle(): string { return this.ops.clientName(this.quote()?.clientId); }

  protected save(send: boolean): void {
    const q = this.quote();
    if (!q) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const { amountXof, validUntil } = this.form.getRawValue();
    this.customers.priceQuote(q.id, amountXof, validUntil, send);
    this.open.set(false);
    this.toast.success(send ? 'Devis envoyé au client' : 'Devis chiffré', `${q.reference} — ${formatXof(amountXof)}`);
  }
}
