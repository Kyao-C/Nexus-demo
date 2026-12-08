import { ChangeDetectionStrategy, Component, computed, effect, inject, model, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ExpenseCategory } from '../../../core/models/operations.model';
import { EXPENSE_VALIDATION_THRESHOLD_XOF, OperationsService, todayIso } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = ['douane', 'port', 'transport', 'manutention', 'assurance', 'stockage', 'frais bancaires', 'autre'];

/** Création d'une dépense ; au-delà du seuil, elle déclenche un workflow de validation Nexus Compliance. */
@Component({
  selector: 'nx-expense-form',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" title="Nouvelle dépense" subtitle="Débours et frais engagés sur un dossier" [width]="600">
      <form [formGroup]="form" class="grid gap-4 sm:grid-cols-2" (ngSubmit)="save()">
        <div class="sm:col-span-2">
          <label class="label" for="ex-ship">Dossier *</label>
          <select id="ex-ship" class="select" formControlName="shipmentId">
            <option value="">Sélectionner un dossier…</option>
            @for (s of shipments(); track s.id) { <option [value]="s.id">{{ s.reference }} — {{ ops.clientName(s.clientId) }}</option> }
          </select>
          @if (invalid('shipmentId')) { <p class="error">Sélectionnez le dossier concerné.</p> }
        </div>
        <div class="sm:col-span-2">
          <label class="label" for="ex-label">Libellé *</label>
          <input id="ex-label" class="input" formControlName="label" placeholder="Ex. Droits de douane — DAU 2026/0451" />
          @if (invalid('label')) { <p class="error">Le libellé est obligatoire.</p> }
        </div>
        <div>
          <label class="label" for="ex-cat">Catégorie</label>
          <select id="ex-cat" class="select" formControlName="category">@for (c of categories; track c) { <option [value]="c">{{ c }}</option> }</select>
        </div>
        <div>
          <label class="label" for="ex-amount">Montant (FCFA) *</label>
          <input id="ex-amount" class="input mono" type="number" min="1" step="1000" formControlName="amountXof" />
          @if (invalid('amountXof')) { <p class="error">Saisissez un montant supérieur à 0.</p> }
        </div>
        <div><label class="label" for="ex-supplier">Fournisseur *</label><input id="ex-supplier" class="input" formControlName="supplier" />@if (invalid('supplier')) { <p class="error">Fournisseur requis.</p> }</div>
        <div><label class="label" for="ex-date">Date</label><input id="ex-date" class="input" type="date" formControlName="date" /></div>
        @if (needsValidation()) {
          <div class="flex gap-3 rounded-xl border border-warning/30 bg-warning/10 p-3 text-[12.5px] text-ink sm:col-span-2">
            <nx-icon name="shield-check" [size]="18" class="mt-0.5 shrink-0 text-warning" />
            <p>Ce montant atteint le seuil de validation ({{ threshold | xof: 'compact' }}) : la dépense passera <b>« À valider »</b> et un workflow multi-niveaux sera créé dans Nexus Compliance.</p>
          </div>
        }
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="button" class="btn btn-primary" (click)="save()"><nx-icon name="plus" [size]="16" />Enregistrer la dépense</button>
      </div>
    </nx-modal>
  `,
})
export class ExpenseForm {
  protected readonly ops = inject(OperationsService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly open = model(false);
  /** Dossier présélectionné à l'ouverture. */
  readonly presetShipmentId = model('');

  protected readonly threshold = EXPENSE_VALIDATION_THRESHOLD_XOF;
  protected readonly categories = EXPENSE_CATEGORIES;
  protected readonly amount = signal(0);
  protected readonly needsValidation = computed(() => this.amount() >= this.threshold);
  protected readonly shipments = computed(() => this.ops.liveShipments().slice().sort((a, b) => b.openedAt.localeCompare(a.openedAt)));
  protected readonly form = this.fb.group({
    shipmentId: this.fb.control('', Validators.required),
    label: this.fb.control('', Validators.required),
    category: this.fb.control<ExpenseCategory>('douane'),
    amountXof: this.fb.control(0, [Validators.required, Validators.min(1)]),
    supplier: this.fb.control('', Validators.required),
    date: this.fb.control(todayIso()),
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.form.reset({ shipmentId: this.presetShipmentId(), label: '', category: 'douane', amountXof: 0, supplier: '', date: todayIso() });
      this.amount.set(0);
    });
    this.form.controls.amountXof.valueChanges.subscribe((v) => this.amount.set(Number(v) || 0));
  }

  protected invalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && c.touched;
  }

  protected save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const e = this.ops.addExpense({ shipmentId: v.shipmentId, label: v.label.trim(), category: v.category, amountXof: Number(v.amountXof), supplier: v.supplier.trim(), date: v.date || todayIso() });
    if (e.status === 'pending_approval') this.toast.warning('Dépense à valider', 'Un workflow de validation a été créé dans Nexus Compliance.');
    else this.toast.success('Dépense enregistrée', e.label);
    this.open.set(false);
  }
}
