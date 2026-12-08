import { ChangeDetectionStrategy, Component, computed, effect, inject, model, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MODE_LABEL, TransportMode } from '../../../core/models/operations.model';
import { OperationsService } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { CustomerService } from '../customers.service';

/** Création interne d'un devis (appel téléphonique, e-mail…) — peut être chiffré immédiatement. */
@Component({
  selector: 'nx-quote-create-modal',
  imports: [ReactiveFormsModule, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" title="Nouveau devis" subtitle="Saisissez la demande d'un client et chiffrez-la si vous le pouvez." [width]="680">
      <form id="quote-create-form" [formGroup]="form" (ngSubmit)="submit()" class="grid gap-4 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label class="label" for="qc-client">Client</label>
          <select id="qc-client" class="select" formControlName="clientId">
            <option value="">Sélectionner un client…</option>
            @for (c of clients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
          </select>
          @if (invalid('clientId')) { <p class="error">Sélectionnez un client.</p> }
        </div>
        <div><label class="label" for="qc-origin">Origine</label><input id="qc-origin" class="input" formControlName="originLabel" placeholder="Ex. Anvers (Belgique)" />@if (invalid('originLabel')) { <p class="error">Origine requise.</p> }</div>
        <div><label class="label" for="qc-dest">Destination</label><input id="qc-dest" class="input" formControlName="destinationLabel" placeholder="Ex. Abidjan (Côte d'Ivoire)" />@if (invalid('destinationLabel')) { <p class="error">Destination requise.</p> }</div>
        <div><label class="label" for="qc-mode">Mode</label><select id="qc-mode" class="select" formControlName="mode">@for (m of modes; track m.key) { <option [value]="m.key">{{ m.label }}</option> }</select></div>
        <div><label class="label" for="qc-date">Date souhaitée</label><input id="qc-date" type="date" class="input" formControlName="desiredDate" />@if (invalid('desiredDate')) { <p class="error">Date requise.</p> }</div>
        <div class="sm:col-span-2"><label class="label" for="qc-goods">Marchandise</label><input id="qc-goods" class="input" formControlName="goods" />@if (invalid('goods')) { <p class="error">Marchandise requise (3 caractères minimum).</p> }</div>
        <div><label class="label" for="qc-weight">Poids (kg)</label><input id="qc-weight" type="number" min="1" class="input" formControlName="weightKg" />@if (invalid('weightKg')) { <p class="error">Poids requis.</p> }</div>
        <div><label class="label" for="qc-volume">Volume (m³)</label><input id="qc-volume" type="number" min="0" step="0.1" class="input" formControlName="volumeM3" /></div>
        <div><label class="label" for="qc-amount">Montant chiffré (FCFA, facultatif)</label><input id="qc-amount" type="number" min="0" step="1000" class="input" formControlName="amountXof" /></div>
        <div><label class="label" for="qc-valid">Valable jusqu'au</label><input id="qc-valid" type="date" class="input" formControlName="validUntil" /></div>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="submit" form="quote-create-form" class="btn btn-primary"><nx-icon name="plus" [size]="16" />Créer le devis</button>
      </div>
    </nx-modal>
  `,
})
export class QuoteCreateModal {
  readonly open = model(false);

  private readonly customers = inject(CustomerService);
  private readonly ops = inject(OperationsService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly clients = computed(() => this.ops.clients().filter((c) => c.status !== 'inactive'));
  protected readonly modes = (Object.keys(MODE_LABEL) as TransportMode[]).map((key) => ({ key, label: MODE_LABEL[key] }));
  protected readonly form = this.fb.group({
    clientId: ['', Validators.required],
    originLabel: ['', [Validators.required, Validators.minLength(2)]],
    destinationLabel: ['', [Validators.required, Validators.minLength(2)]],
    mode: ['sea' as TransportMode, Validators.required],
    desiredDate: ['', Validators.required],
    goods: ['', [Validators.required, Validators.minLength(3)]],
    weightKg: [0, [Validators.required, Validators.min(1)]],
    volumeM3: [0, Validators.min(0)],
    amountXof: [0, Validators.min(0)],
    validUntil: [''],
  });

  constructor() {
    effect(() => { if (this.open()) untracked(() => this.form.reset()); });
  }

  protected invalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.touched && c.invalid;
  }

  protected submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const quote = this.customers.createQuote({ ...v, amountXof: v.amountXof || undefined, validUntil: v.validUntil || undefined, source: 'internal' });
    this.open.set(false);
    this.toast.success('Devis créé', quote.reference);
  }
}
