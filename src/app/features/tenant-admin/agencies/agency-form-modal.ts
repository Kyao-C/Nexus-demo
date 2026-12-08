import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, output, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PLACES } from '../../../core/data/seed-catalog';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { Agency } from '../../../core/models/tenant.model';
import { NX_UI } from '../../../shared/ui';

export const AGENCY_TYPES: Agency['type'][] = ['siège', 'agence', 'site portuaire', 'entrepôt'];

/** Modale de création / modification d'une agence ou d'un site. */
@Component({
  selector: 'nx-agency-form-modal',
  imports: [ReactiveFormsModule, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" [title]="agency() ? 'Modifier l’agence' : 'Nouvelle agence ou site'" subtitle="La ville positionne l’implantation sur la carte." [width]="600">
      <form id="agency-form" [formGroup]="form" (ngSubmit)="submit()" class="grid gap-4 sm:grid-cols-2" novalidate>
        <div class="sm:col-span-2"><label class="label" for="ag-name">Nom *</label><input id="ag-name" class="input" formControlName="name" placeholder="Agence de San-Pédro" />
          @if (invalid('name')) { <p class="error">Le nom est requis.</p> }</div>
        <div><label class="label" for="ag-type">Type *</label>
          <select id="ag-type" class="select" formControlName="type">@for (t of types; track t) { <option [value]="t">{{ t }}</option> }</select></div>
        <div><label class="label" for="ag-city">Ville *</label>
          <select id="ag-city" class="select" formControlName="city"><option value="">Choisir…</option>@for (c of cities(); track c) { <option [value]="c">{{ c }}</option> }</select>
          @if (invalid('city')) { <p class="error">La ville est requise.</p> }</div>
        <div class="sm:col-span-2"><label class="label" for="ag-address">Adresse</label><input id="ag-address" class="input" formControlName="address" placeholder="Zone portuaire, Boulevard…" /></div>
        <div><label class="label" for="ag-phone">Téléphone</label><input id="ag-phone" class="input" formControlName="phone" placeholder="+225 27 21 00 00 00" />
          @if (invalid('phone')) { <p class="error">Numéro invalide.</p> }</div>
        <div><label class="label" for="ag-manager">Responsable</label>
          <select id="ag-manager" class="select" formControlName="managerId"><option value="">Non défini</option>@for (u of managers(); track u.id) { <option [value]="u.id">{{ u.firstName }} {{ u.lastName }}</option> }</select></div>
      </form>
      <div footer class="contents">
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="submit" form="agency-form" class="btn btn-primary"><nx-icon name="save" [size]="15" />{{ agency() ? 'Enregistrer' : 'Créer l’agence' }}</button>
      </div>
    </nx-modal>
  `,
})
export class NxAgencyFormModal {
  readonly open = model(false);
  readonly agency = input<Agency | null>(null);
  readonly saved = output<Agency>();

  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly identity = inject(IdentityService);

  protected readonly types = AGENCY_TYPES;
  private readonly allCities = Object.values(PLACES).map((p) => p.city).sort((a, b) => a.localeCompare(b, 'fr'));
  protected readonly cities = computed(() => { const c = this.agency()?.city; return c && !this.allCities.includes(c) ? [...this.allCities, c] : this.allCities; });
  protected readonly managers = computed(() => this.identity.staff().filter((u) => u.status !== 'suspended'));

  protected readonly form = this.fb.group({
    name: ['', Validators.required],
    type: ['agence' as Agency['type']],
    city: ['', Validators.required],
    address: [''],
    phone: ['', Validators.pattern(/^[+0-9 ().-]{6,}$|^$/)],
    managerId: [''],
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const a = this.agency();
      untracked(() => this.form.reset({ name: a?.name ?? '', type: a?.type ?? 'agence', city: a?.city ?? '', address: a?.address ?? '', phone: a?.phone ?? '', managerId: a?.managerId ?? '' }));
    });
  }

  protected invalid(name: 'name' | 'city' | 'phone'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  protected submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const base = this.agency();
    this.saved.emit({
      id: base?.id ?? `ag-${Date.now().toString(36)}`, name: v.name.trim(), type: v.type, city: v.city, address: v.address.trim(), phone: v.phone.trim(), managerId: v.managerId || undefined,
    });
    this.open.set(false);
  }
}
