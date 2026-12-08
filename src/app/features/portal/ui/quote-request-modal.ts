import { ChangeDetectionStrategy, Component, effect, inject, model, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MODE_LABEL, TransportMode } from '../../../core/models/operations.model';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { CustomerService } from '../../customers/customers.service';
import { PortalService } from '../portal.service';

/** Formulaire de demande de devis du portail → crée un `Quote` + notification interne. */
@Component({
  selector: 'nx-quote-request-modal',
  imports: [ReactiveFormsModule, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" title="Demander un devis" subtitle="Décrivez votre expédition, votre équipe commerciale vous répond rapidement." [width]="640">
      <form id="quote-request-form" [formGroup]="form" (ngSubmit)="submit()" class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label" for="qr-origin">Origine</label>
          <input id="qr-origin" class="input" formControlName="originLabel" placeholder="Ex. Shanghai (Chine)" />
          @if (invalid('originLabel')) { <p class="error">Indiquez le lieu de départ.</p> }
        </div>
        <div>
          <label class="label" for="qr-dest">Destination</label>
          <input id="qr-dest" class="input" formControlName="destinationLabel" placeholder="Ex. Abidjan (Côte d'Ivoire)" />
          @if (invalid('destinationLabel')) { <p class="error">Indiquez le lieu d'arrivée.</p> }
        </div>
        <div>
          <label class="label" for="qr-mode">Mode de transport</label>
          <select id="qr-mode" class="select" formControlName="mode">@for (m of modes; track m.key) { <option [value]="m.key">{{ m.label }}</option> }</select>
        </div>
        <div>
          <label class="label" for="qr-date">Date souhaitée</label>
          <input id="qr-date" type="date" class="input" formControlName="desiredDate" [min]="today" />
          @if (invalid('desiredDate')) { <p class="error">Choisissez une date d'expédition.</p> }
        </div>
        <div class="sm:col-span-2">
          <label class="label" for="qr-goods">Marchandise</label>
          <input id="qr-goods" class="input" formControlName="goods" placeholder="Ex. Pièces détachées automobiles — 2 × 40'" />
          @if (invalid('goods')) { <p class="error">Décrivez la marchandise (3 caractères minimum).</p> }
        </div>
        <div>
          <label class="label" for="qr-weight">Poids estimé (kg)</label>
          <input id="qr-weight" type="number" min="1" class="input" formControlName="weightKg" />
          @if (invalid('weightKg')) { <p class="error">Poids requis (supérieur à 0).</p> }
        </div>
        <div>
          <label class="label" for="qr-volume">Volume estimé (m³)</label>
          <input id="qr-volume" type="number" min="0" step="0.1" class="input" formControlName="volumeM3" />
        </div>
        <div class="sm:col-span-2">
          <label class="label" for="qr-notes">Précisions (facultatif)</label>
          <textarea id="qr-notes" class="textarea" rows="3" formControlName="notes" placeholder="Incoterm, contraintes de livraison, produits sensibles…"></textarea>
        </div>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="submit" form="quote-request-form" class="btn btn-primary"><nx-icon name="send" [size]="16" />Envoyer la demande</button>
      </div>
    </nx-modal>
  `,
})
export class QuoteRequestModal {
  readonly open = model(false);

  private readonly portal = inject(PortalService);
  private readonly customers = inject(CustomerService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly modes = (Object.keys(MODE_LABEL) as TransportMode[]).map((key) => ({ key, label: MODE_LABEL[key] }));
  protected readonly form = this.fb.group({
    originLabel: ['', [Validators.required, Validators.minLength(2)]],
    destinationLabel: ['', [Validators.required, Validators.minLength(2)]],
    mode: ['sea' as TransportMode, Validators.required],
    desiredDate: ['', Validators.required],
    goods: ['', [Validators.required, Validators.minLength(3)]],
    weightKg: [0, [Validators.required, Validators.min(1)]],
    volumeM3: [0, Validators.min(0)],
    notes: [''],
  });

  constructor() {
    effect(() => { if (this.open()) untracked(() => this.form.reset()); });
  }

  protected invalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.touched && c.invalid;
  }

  protected submit(): void {
    const clientId = this.portal.clientId();
    if (this.form.invalid || !clientId) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const quote = this.customers.createQuote({ ...v, notes: v.notes.trim() || undefined, clientId, source: 'portal' });
    this.open.set(false);
    this.toast.success('Demande envoyée', `Devis ${quote.reference} — vous serez notifié dès qu'il sera chiffré.`);
  }
}
