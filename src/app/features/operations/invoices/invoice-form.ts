import { ChangeDetectionStrategy, Component, computed, effect, inject, model, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { OperationsService, todayIso } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { isoDaysFromNow } from '../common/ops-utils';

/** Émission d'une facture à partir d'un dossier (montant suggéré = dépenses engagées + marge). */
@Component({
  selector: 'nx-invoice-form',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" title="Nouvelle facture" subtitle="Émission depuis un dossier de transit" [width]="580">
      <form [formGroup]="form" class="space-y-4" (ngSubmit)="save()">
        <div>
          <label class="label" for="iv-ship">Dossier *</label>
          <select id="iv-ship" class="select" formControlName="shipmentId" (change)="onShipment()">
            <option value="">Sélectionner un dossier…</option>
            @for (s of shipments(); track s.id) { <option [value]="s.id">{{ s.reference }} — {{ ops.clientName(s.clientId) }}</option> }
          </select>
          @if (form.controls.shipmentId.touched && form.controls.shipmentId.invalid) { <p class="error">Sélectionnez le dossier à facturer.</p> }
        </div>
        @if (client(); as c) {
          <div class="flex items-center gap-3 rounded-xl bg-surface-2 p-3 text-[12.5px]">
            <nx-tone-icon icon="users" tone="info" [size]="34" />
            <div class="min-w-0"><p class="truncate font-semibold text-ink">{{ c.name }}</p><p class="text-muted">Paiement à {{ c.paymentTermsDays }} jours · plafond {{ c.creditLimitXof | xof: 'compact' }}</p></div>
          </div>
        }
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label" for="iv-amount">Montant TTC (FCFA) *</label>
            <input id="iv-amount" class="input mono" type="number" min="1" step="1000" formControlName="amountXof" />
            @if (form.controls.amountXof.touched && form.controls.amountXof.invalid) { <p class="error">Saisissez un montant supérieur à 0.</p> }
            @if (suggested() > 0) { <button type="button" class="btn btn-ghost btn-sm mt-1.5 !px-2 text-brand" (click)="form.controls.amountXof.setValue(suggested())">Montant suggéré : {{ suggested() | xof }}</button> }
          </div>
          <div><label class="label" for="iv-due">Échéance *</label><input id="iv-due" class="input" type="date" formControlName="dueAt" />@if (form.controls.dueAt.touched && form.controls.dueAt.invalid) { <p class="error">Date requise.</p> }</div>
        </div>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="button" class="btn btn-primary" (click)="save()"><nx-icon name="receipt" [size]="16" />Émettre la facture</button>
      </div>
    </nx-modal>
  `,
})
export class InvoiceForm {
  protected readonly ops = inject(OperationsService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly open = model(false);
  /** Dossier présélectionné à l'ouverture. */
  readonly presetShipmentId = model('');

  private readonly shipmentId = signal('');
  protected readonly shipments = computed(() => this.ops.liveShipments().filter((s) => s.status !== 'draft' && s.status !== 'cancelled').sort((a, b) => b.openedAt.localeCompare(a.openedAt)));
  protected readonly client = computed(() => this.ops.clientById(this.ops.shipmentById(this.shipmentId())?.clientId));
  protected readonly suggested = computed(() => (this.shipmentId() ? this.ops.suggestedInvoiceAmount(this.shipmentId()) : 0));
  protected readonly form = this.fb.group({
    shipmentId: this.fb.control('', Validators.required),
    amountXof: this.fb.control(0, [Validators.required, Validators.min(1)]),
    dueAt: this.fb.control(todayIso(), Validators.required),
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.form.reset({ shipmentId: '', amountXof: 0, dueAt: isoDaysFromNow(30) });
      this.shipmentId.set('');
      const preset = this.presetShipmentId();
      if (preset) { this.form.controls.shipmentId.setValue(preset); this.onShipment(); }
    });
  }

  protected onShipment(): void {
    const id = this.form.controls.shipmentId.value;
    this.shipmentId.set(id);
    const s = this.ops.shipmentById(id);
    const client = this.ops.clientById(s?.clientId);
    if (!s || !client) return;
    this.form.patchValue({ amountXof: this.ops.suggestedInvoiceAmount(id), dueAt: isoDaysFromNow(client.paymentTermsDays) });
  }

  protected save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const inv = this.ops.createInvoice({ shipmentId: v.shipmentId, amountXof: Number(v.amountXof), dueAt: v.dueAt });
    if (!inv) { this.toast.error('Émission impossible', 'Le dossier ou son client est introuvable.'); return; }
    this.toast.success('Facture émise', `${inv.number} — le client a été notifié.`);
    this.open.set(false);
  }
}
