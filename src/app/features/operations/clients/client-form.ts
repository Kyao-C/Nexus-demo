import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Client } from '../../../core/models/operations.model';
import { AuthService } from '../../../core/services/auth.service';
import { IdentityService } from '../../../core/services/audit-notification-identity.service';
import { OperationsService, todayIso, uid } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';

/** Création / modification d'un client (formulaire réactif en modale). */
@Component({
  selector: 'nx-client-form',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" [title]="client() ? 'Modifier le client' : 'Nouveau client'" subtitle="Informations commerciales et conditions de règlement" [width]="680">
      <form [formGroup]="form" class="grid gap-4 sm:grid-cols-2" (ngSubmit)="save()">
        <div class="sm:col-span-2">
          <label class="label" for="cl-name">Raison sociale *</label>
          <input id="cl-name" class="input" formControlName="name" />
          @if (invalid('name')) { <p class="error">La raison sociale est obligatoire.</p> }
        </div>
        <div><label class="label" for="cl-sector">Secteur d’activité *</label><input id="cl-sector" class="input" formControlName="sector" placeholder="Ex. Agro-industrie" />@if (invalid('sector')) { <p class="error">Secteur requis.</p> }</div>
        <div><label class="label" for="cl-contact">Contact principal *</label><input id="cl-contact" class="input" formControlName="contactName" />@if (invalid('contactName')) { <p class="error">Contact requis.</p> }</div>
        <div><label class="label" for="cl-mail">E-mail *</label><input id="cl-mail" class="input" type="email" formControlName="email" />@if (invalid('email')) { <p class="error">Adresse e-mail valide requise.</p> }</div>
        <div><label class="label" for="cl-phone">Téléphone</label><input id="cl-phone" class="input" formControlName="phone" placeholder="+225 07 00 00 00 00" /></div>
        <div><label class="label" for="cl-city">Ville *</label><input id="cl-city" class="input" formControlName="city" />@if (invalid('city')) { <p class="error">Ville requise.</p> }</div>
        <div><label class="label" for="cl-country">Pays *</label><input id="cl-country" class="input" formControlName="country" />@if (invalid('country')) { <p class="error">Pays requis.</p> }</div>
        <div>
          <label class="label" for="cl-terms">Conditions de paiement</label>
          <select id="cl-terms" class="select" formControlName="paymentTermsDays">@for (d of terms; track d) { <option [ngValue]="d">{{ d === 0 ? 'Comptant' : d + ' jours' }}</option> }</select>
        </div>
        <div><label class="label" for="cl-credit">Plafond de crédit (FCFA)</label><input id="cl-credit" class="input mono" type="number" min="0" step="1000000" formControlName="creditLimitXof" />@if (invalid('creditLimitXof')) { <p class="error">Montant positif requis.</p> }</div>
        <div>
          <label class="label" for="cl-am">Gestionnaire de compte</label>
          <select id="cl-am" class="select" formControlName="accountManagerId">@for (u of staff(); track u.id) { <option [value]="u.id">{{ u.firstName }} {{ u.lastName }}</option> }</select>
        </div>
        <div>
          <label class="label" for="cl-status">Statut</label>
          <select id="cl-status" class="select" formControlName="status"><option value="active">Actif</option><option value="prospect">Prospect</option><option value="inactive">Inactif</option></select>
        </div>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="button" class="btn btn-primary" (click)="save()"><nx-icon name="save" [size]="16" />{{ client() ? 'Enregistrer' : 'Créer le client' }}</button>
      </div>
    </nx-modal>
  `,
})
export class ClientForm {
  private readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  private readonly identity = inject(IdentityService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly open = model(false);
  readonly client = input<Client | null>(null);
  readonly saved = output<Client>();

  protected readonly staff = this.identity.staff;
  protected readonly terms = [0, 15, 30, 45, 60, 90];
  protected readonly form = this.fb.group({
    name: this.fb.control('', Validators.required),
    sector: this.fb.control('', Validators.required),
    contactName: this.fb.control('', Validators.required),
    email: this.fb.control('', [Validators.required, Validators.email]),
    phone: this.fb.control(''),
    city: this.fb.control('', Validators.required),
    country: this.fb.control("Côte d'Ivoire", Validators.required),
    paymentTermsDays: this.fb.control(30),
    creditLimitXof: this.fb.control(50_000_000, [Validators.required, Validators.min(0)]),
    accountManagerId: this.fb.control(''),
    status: this.fb.control<Client['status']>('active'),
  });

  private readonly defaultManager = computed(() => this.auth.user()?.id ?? this.staff()[0]?.id ?? '');

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const c = this.client();
      this.form.reset(c
        ? { name: c.name, sector: c.sector, contactName: c.contactName, email: c.email, phone: c.phone, city: c.city, country: c.country, paymentTermsDays: c.paymentTermsDays, creditLimitXof: c.creditLimitXof, accountManagerId: c.accountManagerId, status: c.status }
        : { name: '', sector: '', contactName: '', email: '', phone: '', city: '', country: "Côte d'Ivoire", paymentTermsDays: 30, creditLimitXof: 50_000_000, accountManagerId: this.defaultManager(), status: 'active' });
    });
  }

  protected invalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && c.touched;
  }

  protected save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const base = this.client();
    const client: Client = {
      id: base?.id ?? uid('cl'), tenantId: base?.tenantId ?? this.auth.tenantId()!, since: base?.since ?? todayIso(),
      name: v.name.trim(), sector: v.sector.trim(), contactName: v.contactName.trim(), email: v.email.trim(), phone: v.phone.trim(), city: v.city.trim(), country: v.country.trim(),
      paymentTermsDays: Number(v.paymentTermsDays), creditLimitXof: Number(v.creditLimitXof), accountManagerId: v.accountManagerId || this.defaultManager(), status: v.status,
    };
    this.ops.upsertClient(client);
    this.toast.success(base ? 'Client mis à jour' : 'Client créé', client.name);
    this.saved.emit(client);
    this.open.set(false);
  }
}
