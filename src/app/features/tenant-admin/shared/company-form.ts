import { ChangeDetectionStrategy, Component, effect, inject, input, output, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Tenant } from '../../../core/models/tenant.model';
import { AuditService } from '../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../core/services/auth.service';
import { PlatformService } from '../../../core/services/platform.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';

/** Formulaire d'identité et d'informations administratives d'une entreprise (Reactive Forms). */
@Component({
  selector: 'nx-company-form',
  imports: [ReactiveFormsModule, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-5" novalidate>
      <div class="grid gap-4 md:grid-cols-2">
        <div><label class="label" for="cf-name">Nom commercial *</label><input id="cf-name" class="input" formControlName="name" />
          @if (invalid('name')) { <p class="error">Le nom est requis (2 caractères minimum).</p> }</div>
        <div><label class="label" for="cf-legal">Raison sociale *</label><input id="cf-legal" class="input" formControlName="legalName" />
          @if (invalid('legalName')) { <p class="error">La raison sociale est requise.</p> }</div>
        <div class="md:col-span-2"><label class="label" for="cf-address">Adresse</label><input id="cf-address" class="input" formControlName="address" placeholder="Zone portuaire, Boulevard…" /></div>
        <div><label class="label" for="cf-city">Ville *</label><input id="cf-city" class="input" formControlName="city" />
          @if (invalid('city')) { <p class="error">La ville est requise.</p> }</div>
        <div><label class="label" for="cf-country">Pays *</label><input id="cf-country" class="input" formControlName="country" />
          @if (invalid('country')) { <p class="error">Le pays est requis.</p> }</div>
        <div><label class="label" for="cf-phone">Téléphone</label><input id="cf-phone" class="input" formControlName="phone" placeholder="+225 27 21 00 00 00" />
          @if (invalid('phone')) { <p class="error">Numéro invalide.</p> }</div>
        <div><label class="label" for="cf-email">Email *</label><input id="cf-email" type="email" class="input" formControlName="email" />
          @if (invalid('email')) { <p class="error">Adresse email invalide.</p> }</div>
        <div class="md:col-span-2"><label class="label" for="cf-web">Site web</label><input id="cf-web" class="input" formControlName="website" placeholder="https://www.exemple.ci" />
          @if (invalid('website')) { <p class="error">URL invalide (https://…).</p> }</div>
        <div><label class="label" for="cf-nif">NIF / Identifiant fiscal</label><input id="cf-nif" class="input mono" formControlName="taxId" /></div>
        <div><label class="label" for="cf-rccm">RCCM</label><input id="cf-rccm" class="input mono" formControlName="rccm" /></div>
      </div>
      <div class="flex flex-wrap items-center justify-end gap-2">
        @if (form.dirty) { <span class="mr-auto text-[13px] text-warning">Modifications non enregistrées</span> }
        <button type="button" class="btn btn-secondary" [disabled]="!form.dirty" (click)="reset()"><nx-icon name="rotate-ccw" [size]="15" />Annuler</button>
        <button type="submit" class="btn btn-primary" [disabled]="!form.dirty"><nx-icon name="save" [size]="15" />Enregistrer</button>
      </div>
    </form>
  `,
})
export class NxCompanyForm {
  readonly tenant = input.required<Tenant>();
  readonly saved = output<Tenant>();

  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly platform = inject(PlatformService);
  private readonly toast = inject(ToastService);
  private readonly audit = inject(AuditService);
  private readonly auth = inject(AuthService);

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    legalName: ['', Validators.required],
    address: [''],
    city: ['', Validators.required],
    country: ['', Validators.required],
    phone: ['', Validators.pattern(/^[+0-9 ().-]{6,}$|^$/)],
    email: ['', [Validators.required, Validators.email]],
    website: ['', Validators.pattern(/^https?:\/\/\S+\.\S+$|^$/)],
    taxId: [''],
    rccm: [''],
  });

  constructor() {
    effect(() => { const t = this.tenant(); untracked(() => this.fill(t)); });
  }

  protected invalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  protected reset(): void { this.fill(this.tenant()); }

  protected submit(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); this.toast.error('Formulaire incomplet', 'Corrigez les champs signalés.'); return; }
    const t = this.tenant();
    const v = this.form.getRawValue();
    const next: Tenant = { ...t, ...v, name: v.name.trim(), legalName: v.legalName.trim() };
    this.platform.update(next, 'a mis à jour les informations de l’entreprise');
    if (this.auth.tenantId() === t.id) {
      this.audit.log({ action: 'Informations entreprise modifiées', resourceType: 'tenant', resourceId: t.id, resourceLabel: next.name, context: 'Paramétrage de l’entreprise' });
    }
    this.form.markAsPristine();
    this.toast.success('Informations enregistrées', next.name);
    this.saved.emit(next);
  }

  private fill(t: Tenant): void {
    this.form.reset({
      name: t.name, legalName: t.legalName, address: t.address, city: t.city, country: t.country, phone: t.phone,
      email: t.email, website: t.website, taxId: t.taxId, rccm: t.rccm,
    });
  }
}
