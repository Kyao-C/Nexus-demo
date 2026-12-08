import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NX_UI } from '../../shared/ui';
import { MobilityService } from './mobility.service';
import { MobHeader } from './mob-header';
import { MobPhotoPicker } from './mob-photo-picker';

/** Onglet Photo : prise de vue (input capture) rattachée à un dossier, enregistrée dans une intervention. */
@Component({
  selector: 'mob-photo-tab',
  imports: [...NX_UI, DatePipe, ReactiveFormsModule, MobHeader, MobPhotoPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mob-screen">
      <mob-header title="Photos" subtitle="Constats, colis, scellés, documents" />
      <form class="space-y-4 px-4 pb-6" [formGroup]="form" (ngSubmit)="submit()">
        <div>
          <label class="mob-label" for="mob-photo-ship">Dossier *</label>
          <select id="mob-photo-ship" class="mob-field" formControlName="shipmentId">
            <option value="">Choisir un dossier…</option>
            @for (s of mob.missions(); track s.id) { <option [value]="s.id">{{ s.reference }} — {{ s.destination.city }}</option> }
          </select>
          @if (form.controls.shipmentId.touched && form.controls.shipmentId.invalid) { <p class="mob-error">Sélectionnez le dossier concerné.</p> }
        </div>

        <div>
          <span class="mob-label">Photos *</span>
          <mob-photo-picker [(photos)]="photos" [max]="6" />
          @if (submitted() && !photos().length) { <p class="mob-error">Ajoutez au moins une photo.</p> }
        </div>

        <div>
          <label class="mob-label" for="mob-photo-note">Commentaire</label>
          <textarea id="mob-photo-note" class="mob-field" formControlName="note" placeholder="Ex. : état des palettes à l’arrivée"></textarea>
        </div>

        <button type="submit" class="mob-btn mob-btn-primary"><nx-icon name="upload" [size]="18" />Enregistrer {{ photos().length ? photos().length + ' photo(s)' : 'les photos' }}</button>
      </form>

      <section class="px-4 pb-6">
        <h2 class="mb-3 text-[15px] font-bold text-ink">Photos récentes</h2>
        @if (mob.gallery().length) {
          <div class="grid grid-cols-3 gap-2.5">
            @for (g of mob.gallery(); track $index) {
              <figure class="relative aspect-square overflow-hidden rounded-2xl border border-line bg-surface-2">
                <img [src]="g.src" [alt]="'Photo du dossier ' + mob.reference(g.shipmentId)" class="size-full object-cover" loading="lazy" />
                <figcaption class="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1.5 py-1 text-[10px] font-semibold text-white">{{ mob.reference(g.shipmentId) }} · {{ g.at | date: 'dd/MM' }}</figcaption>
              </figure>
            }
          </div>
        } @else {
          <nx-empty icon="image" title="Aucune photo" text="Les photos que vous ajouterez apparaîtront ici." />
        }
      </section>
    </div>
  `,
})
export class MobPhotoTab {
  protected readonly mob = inject(MobilityService);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    shipmentId: [this.mob.selectedId() ?? '', Validators.required],
    note: [''],
  });
  protected readonly photos = signal<string[]>([]);
  protected readonly submitted = signal(false);

  protected submit(): void {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    const { shipmentId, note } = this.form.getRawValue();
    if (this.form.invalid || !this.photos().length) return;
    this.mob.addPhotos(shipmentId, this.photos(), note);
    this.photos.set([]);
    this.submitted.set(false);
    this.form.controls.note.reset('');
  }
}
