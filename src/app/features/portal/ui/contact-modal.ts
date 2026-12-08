import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { PortalService } from '../portal.service';

const SUBJECTS = ['Question sur mon dossier', 'Demande de document', 'Modification de livraison', 'Question sur une facture', 'Autre demande'];

/** Modale « Contacter mon gestionnaire » — pilotée par `PortalService.contactRequest`. */
@Component({
  selector: 'nx-portal-contact',
  imports: [ReactiveFormsModule, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [open]="!!portal.contactRequest()" (openChange)="!$event && portal.contactRequest.set(null)" title="Contacter mon gestionnaire" [subtitle]="subtitle()" [width]="520">
      <form id="portal-contact-form" [formGroup]="form" (ngSubmit)="send()" class="space-y-4">
        @if (portal.managerFor(shipment()); as m) {
          <div class="flex items-center gap-3 rounded-xl bg-surface-2 p-3">
            <nx-avatar [text]="m.firstName[0] + m.lastName[0]" [color]="m.avatarColor" [size]="40" />
            <div class="min-w-0 text-[13px]"><b class="block text-ink">{{ m.firstName }} {{ m.lastName }}</b><span class="text-muted">{{ m.jobTitle }} · {{ m.phone }}</span></div>
          </div>
        }
        <div>
          <label class="label" for="pc-subject">Objet</label>
          <select id="pc-subject" class="select" formControlName="subject">@for (s of subjects; track s) { <option [value]="s">{{ s }}</option> }</select>
        </div>
        <div>
          <label class="label" for="pc-message">Message</label>
          <textarea id="pc-message" class="textarea" rows="5" formControlName="message" placeholder="Décrivez votre demande…"></textarea>
          @if (form.controls.message.touched && form.controls.message.invalid) { <p class="error">Merci de saisir un message d'au moins 10 caractères.</p> }
        </div>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="portal.contactRequest.set(null)">Annuler</button>
        <button type="submit" form="portal-contact-form" class="btn btn-primary"><nx-icon name="send" [size]="16" />Envoyer</button>
      </div>
    </nx-modal>
  `,
})
export class PortalContactModal {
  protected readonly portal = inject(PortalService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly subjects = SUBJECTS;
  protected readonly form = this.fb.group({ subject: [SUBJECTS[0], Validators.required], message: ['', [Validators.required, Validators.minLength(10)]] });
  protected readonly shipment = computed(() => this.portal.shipment(this.portal.contactRequest()?.shipmentId));
  protected readonly subtitle = computed(() => (this.shipment() ? `Dossier ${this.shipment()!.reference}` : 'Votre message sera transmis à votre équipe dédiée'));

  constructor() {
    effect(() => { if (this.portal.contactRequest()) untracked(() => this.form.reset({ subject: SUBJECTS[0], message: '' })); });
  }

  protected send(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const { subject, message } = this.form.getRawValue();
    this.portal.contactManager({ subject, message, shipmentId: this.portal.contactRequest()?.shipmentId });
    this.portal.contactRequest.set(null);
    this.toast.success('Message envoyé', 'Votre gestionnaire vous répondra sous 24 h ouvrées.');
  }
}
