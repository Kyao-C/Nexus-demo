import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmService } from '../../core/services/ui.service';
import { NX_UI } from '../../shared/ui';
import { GeoPoint, MobilityService } from './mobility.service';
import { MobHeader } from './mob-header';
import { MobPhotoPicker } from './mob-photo-picker';
import { MobSignaturePad } from './mob-signature-pad';
import { formatCoord } from './mobility-utils';

/** Preuve de livraison : réceptionnaire, signature tactile, photo, horodatage et position GPS simulée. */
@Component({
  selector: 'mob-delivery-proof',
  imports: [...NX_UI, DatePipe, ReactiveFormsModule, MobHeader, MobPhotoPicker, MobSignaturePad],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (s(); as s) {
      <div class="mob-screen">
        <mob-header title="Preuve de livraison" [subtitle]="s.reference + ' · ' + s.destination.city" [backable]="true" (back)="mob.back()" />
        <form class="space-y-4 px-4 pb-6" [formGroup]="form" (ngSubmit)="submit()">
          <div class="mob-card flex items-center gap-3 p-3.5">
            <span class="grid size-11 flex-none place-items-center rounded-2xl bg-brand-soft text-brand"><nx-icon name="map-pin" [size]="21" /></span>
            <div class="min-w-0 flex-1">
              <p class="text-[13.5px] font-semibold text-ink">Position GPS (simulée)</p>
              <p class="mono truncate text-[12px] text-muted">{{ coords() }} · ±{{ position().accuracyM }} m</p>
            </div>
            <button type="button" class="grid size-11 flex-none place-items-center rounded-full border border-line bg-surface text-muted active:scale-95" aria-label="Actualiser la position" (click)="refreshPosition()"><nx-icon name="locate" [size]="18" /></button>
          </div>
          <div class="mob-card flex items-center gap-3 p-3.5">
            <span class="grid size-11 flex-none place-items-center rounded-2xl bg-surface-2 text-muted"><nx-icon name="clock" [size]="21" /></span>
            <div><p class="text-[13.5px] font-semibold text-ink">Horodatage</p><p class="text-[12px] text-muted">{{ now() | date: 'EEEE dd MMMM y, HH:mm' }}</p></div>
          </div>

          <div>
            <label class="mob-label" for="mob-receiver">Réceptionnaire *</label>
            <input id="mob-receiver" class="mob-field" formControlName="receiver" placeholder="Nom et prénom de la personne" autocomplete="off" />
            @if (form.controls.receiver.touched && form.controls.receiver.invalid) { <p class="mob-error">Saisissez le nom du réceptionnaire (2 caractères min.).</p> }
          </div>

          <div>
            <span class="mob-label">Signature du réceptionnaire *</span>
            <mob-signature-pad (signature)="signature.set($event)" />
            @if (submitted() && !signature()) { <p class="mob-error">La signature est requise pour valider la livraison.</p> }
          </div>

          <div>
            <span class="mob-label">Photos de la livraison</span>
            <mob-photo-picker [(photos)]="photos" [max]="4" />
          </div>

          <div>
            <label class="mob-label" for="mob-proof-note">Remarques (facultatif)</label>
            <textarea id="mob-proof-note" class="mob-field" formControlName="note" placeholder="Ex. : 2 palettes déposées à l’entrepôt B"></textarea>
          </div>

          <button type="submit" class="mob-btn mob-btn-primary"><nx-icon name="package-check" [size]="19" />Confirmer la livraison</button>
        </form>
      </div>
    }
  `,
})
export class MobDeliveryProof {
  protected readonly mob = inject(MobilityService);
  private readonly confirm = inject(ConfirmService);
  protected readonly s = this.mob.selected;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    receiver: ['', [Validators.required, Validators.minLength(2)]],
    note: [''],
  });
  protected readonly photos = signal<string[]>([]);
  protected readonly signature = signal<string | null>(null);
  protected readonly submitted = signal(false);
  protected readonly now = signal(new Date());
  protected readonly position = signal<GeoPoint>(this.initialPosition());
  protected readonly coords = computed(() => `${formatCoord(this.position().lat, 'N', 'S')}, ${formatCoord(this.position().lng, 'E', 'O')}`);

  protected refreshPosition(): void {
    const s = this.s();
    if (s) this.position.set(this.mob.simulatePosition(s.destination));
    this.now.set(new Date());
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    const s = this.s();
    const signature = this.signature();
    if (!s || this.form.invalid || !signature) return;
    const { receiver, note } = this.form.getRawValue();
    const ok = await this.confirm.ask({
      title: 'Confirmer la livraison ?',
      message: `Le dossier ${s.reference} passera au statut « Livré » et le client en sera notifié. Cette action est tracée dans le journal d’audit.`,
      confirmLabel: 'Confirmer la livraison',
    });
    if (!ok) return;
    this.mob.submitDeliveryProof(s.id, { receiver: receiver.trim(), signature, photos: this.photos(), position: this.position(), note });
  }

  private initialPosition(): GeoPoint {
    const s = this.mob.selected();
    return s ? this.mob.simulatePosition(s.destination) : { lat: 0, lng: 0, accuracyM: 10 };
  }
}
