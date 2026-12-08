import { ChangeDetectionStrategy, Component, effect, inject, input, model, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Partner, PartnerCategory } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { OperationsService, uid } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';

export const PARTNER_CATEGORIES: PartnerCategory[] = ['transporteur', 'compagnie maritime', 'compagnie aérienne', 'douane', 'agent', 'assureur', 'entrepôt', 'banque'];

@Component({
  selector: 'nx-partner-form',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" [title]="partner() ? 'Modifier le partenaire' : 'Nouveau partenaire'" subtitle="Transporteurs, compagnies, administrations et prestataires" [width]="640">
      <form [formGroup]="form" class="grid gap-4 sm:grid-cols-2" (ngSubmit)="save()">
        <div class="sm:col-span-2">
          <label class="label" for="pt-name">Nom du partenaire *</label>
          <input id="pt-name" class="input" formControlName="name" />
          @if (invalid('name')) { <p class="error">Le nom est obligatoire.</p> }
        </div>
        <div>
          <label class="label" for="pt-cat">Catégorie</label>
          <select id="pt-cat" class="select" formControlName="category">@for (c of categories; track c) { <option [value]="c">{{ c }}</option> }</select>
        </div>
        <div><label class="label" for="pt-country">Pays *</label><input id="pt-country" class="input" formControlName="country" />@if (invalid('country')) { <p class="error">Pays requis.</p> }</div>
        <div><label class="label" for="pt-contact">Contact *</label><input id="pt-contact" class="input" formControlName="contactName" />@if (invalid('contactName')) { <p class="error">Contact requis.</p> }</div>
        <div><label class="label" for="pt-phone">Téléphone</label><input id="pt-phone" class="input" formControlName="phone" /></div>
        <div class="sm:col-span-2"><label class="label" for="pt-mail">E-mail *</label><input id="pt-mail" class="input" type="email" formControlName="email" />@if (invalid('email')) { <p class="error">Adresse e-mail valide requise.</p> }</div>
        <div>
          <label class="label" for="pt-rating">Note de performance</label>
          <select id="pt-rating" class="select" formControlName="rating">@for (r of ratings; track r) { <option [ngValue]="r">{{ r }} / 5</option> }</select>
        </div>
        <div>
          <label class="label" for="pt-status">Statut</label>
          <select id="pt-status" class="select" formControlName="status"><option value="active">Actif</option><option value="inactive">Inactif</option></select>
        </div>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="button" class="btn btn-primary" (click)="save()"><nx-icon name="save" [size]="16" />{{ partner() ? 'Enregistrer' : 'Créer le partenaire' }}</button>
      </div>
    </nx-modal>
  `,
})
export class PartnerForm {
  private readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly open = model(false);
  readonly partner = input<Partner | null>(null);
  readonly saved = output<Partner>();

  protected readonly categories = PARTNER_CATEGORIES;
  protected readonly ratings = [5, 4.5, 4, 3.5, 3, 2.5, 2, 1];
  protected readonly form = this.fb.group({
    name: this.fb.control('', Validators.required),
    category: this.fb.control<PartnerCategory>('transporteur'),
    contactName: this.fb.control('', Validators.required),
    email: this.fb.control('', [Validators.required, Validators.email]),
    phone: this.fb.control(''),
    country: this.fb.control("Côte d'Ivoire", Validators.required),
    rating: this.fb.control(4),
    status: this.fb.control<Partner['status']>('active'),
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const p = this.partner();
      this.form.reset(p
        ? { name: p.name, category: p.category, contactName: p.contactName, email: p.email, phone: p.phone, country: p.country, rating: p.rating, status: p.status }
        : { name: '', category: 'transporteur', contactName: '', email: '', phone: '', country: "Côte d'Ivoire", rating: 4, status: 'active' });
    });
  }

  protected invalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && c.touched;
  }

  protected save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const base = this.partner();
    const partner: Partner = {
      id: base?.id ?? uid('pt'), tenantId: base?.tenantId ?? this.auth.tenantId()!, name: v.name.trim(), category: v.category, contactName: v.contactName.trim(),
      email: v.email.trim(), phone: v.phone.trim(), country: v.country.trim(), rating: Number(v.rating), status: v.status,
    };
    this.ops.upsertPartner(partner);
    this.toast.success(base ? 'Partenaire mis à jour' : 'Partenaire créé', partner.name);
    this.saved.emit(partner);
    this.open.set(false);
  }
}
