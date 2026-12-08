import { ChangeDetectionStrategy, Component, effect, inject, input, model, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Priority } from '../../../core/models/operations.model';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { CustomerService } from '../../customers/customers.service';
import { PortalService } from '../portal.service';

const PRIORITIES: { key: Priority; label: string }[] = [
  { key: 'normal', label: 'Normale' }, { key: 'high', label: 'Haute' }, { key: 'urgent', label: 'Urgente' },
];

/** Formulaire de réclamation du portail → crée un `Claim` visible côté interne. */
@Component({
  selector: 'nx-claim-modal',
  imports: [ReactiveFormsModule, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" title="Créer une réclamation" subtitle="Signalez un problème : votre équipe l'analyse et vous répond dans le portail." [width]="600">
      <form id="claim-form" [formGroup]="form" (ngSubmit)="submit()" class="grid gap-4 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label class="label" for="cl-shipment">Dossier concerné (facultatif)</label>
          <select id="cl-shipment" class="select" formControlName="shipmentId">
            <option value="">Aucun dossier en particulier</option>
            @for (s of portal.shipments(); track s.id) { <option [value]="s.id">{{ s.reference }} — {{ s.origin.city }} → {{ s.destination.city }}</option> }
          </select>
        </div>
        <div class="sm:col-span-2">
          <label class="label" for="cl-subject">Objet</label>
          <input id="cl-subject" class="input" formControlName="subject" placeholder="Ex. Colis endommagé à la livraison" />
          @if (invalid('subject')) { <p class="error">Indiquez l'objet (5 caractères minimum).</p> }
        </div>
        <div class="sm:col-span-2">
          <label class="label" for="cl-desc">Description</label>
          <textarea id="cl-desc" class="textarea" rows="5" formControlName="description" placeholder="Décrivez précisément la situation…"></textarea>
          @if (invalid('description')) { <p class="error">Décrivez le problème (20 caractères minimum).</p> }
        </div>
        <div>
          <label class="label" for="cl-priority">Urgence</label>
          <select id="cl-priority" class="select" formControlName="priority">@for (p of priorities; track p.key) { <option [value]="p.key">{{ p.label }}</option> }</select>
        </div>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="submit" form="claim-form" class="btn btn-primary"><nx-icon name="send" [size]="16" />Envoyer la réclamation</button>
      </div>
    </nx-modal>
  `,
})
export class ClaimModal {
  readonly open = model(false);
  /** Dossier présélectionné à l'ouverture. */
  readonly shipmentId = input<string | null>(null);

  protected readonly portal = inject(PortalService);
  private readonly customers = inject(CustomerService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly priorities = PRIORITIES;
  protected readonly form = this.fb.group({
    shipmentId: [''],
    subject: ['', [Validators.required, Validators.minLength(5)]],
    description: ['', [Validators.required, Validators.minLength(20)]],
    priority: ['normal' as Priority, Validators.required],
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const id = this.shipmentId();
      untracked(() => this.form.reset({ shipmentId: id && this.portal.shipment(id) ? id : '' }));
    });
  }

  protected invalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.touched && c.invalid;
  }

  protected submit(): void {
    const clientId = this.portal.clientId();
    if (this.form.invalid || !clientId) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const claim = this.customers.createClaim({ clientId, shipmentId: v.shipmentId || undefined, subject: v.subject.trim(), description: v.description.trim(), priority: v.priority });
    this.open.set(false);
    this.toast.success('Réclamation enregistrée', `${claim.reference} — nous revenons vers vous rapidement.`);
  }
}
