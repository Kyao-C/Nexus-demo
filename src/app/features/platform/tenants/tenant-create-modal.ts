import { ChangeDetectionStrategy, Component, computed, effect, inject, model, output, signal, untracked } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { PLANS, PLAN_BY_KEY } from '../../../core/data/seed-catalog';
import { PlanKey, Tenant } from '../../../core/models/tenant.model';
import { PlatformService } from '../../../core/services/platform.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';

const STEPS = [
  { key: 'identity', label: 'Identité' },
  { key: 'plan', label: 'Plan' },
  { key: 'admin', label: 'Administrateur' },
  { key: 'recap', label: 'Récapitulatif' },
];

/** Assistant de création d'une entreprise cliente (3 étapes + récapitulatif). */
@Component({
  selector: 'nx-tenant-create-modal',
  imports: [ReactiveFormsModule, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" title="Nouvelle entreprise cliente" subtitle="Un espace isolé est provisionné avec son administrateur." [width]="680">
      <nx-stepper [steps]="steps" [current]="step()" (stepClick)="goTo($event)" />
      <form [formGroup]="form" class="mt-6" (ngSubmit)="next()" novalidate>
        @switch (step()) {
          @case (0) {
            <div formGroupName="identity" class="grid gap-4 md:grid-cols-2">
              <div class="md:col-span-2"><label class="label" for="tc-name">Nom commercial *</label><input id="tc-name" class="input" formControlName="name" placeholder="Ex. Savane Transit Services" />
                @if (err('identity.name')) { <p class="error">{{ form.get('identity.name')?.hasError('duplicate') ? 'Une entreprise porte déjà ce nom.' : 'Nom requis (2 caractères minimum).' }}</p> }</div>
              <div class="md:col-span-2"><label class="label" for="tc-legal">Raison sociale</label><input id="tc-legal" class="input" formControlName="legalName" placeholder="Par défaut : le nom commercial" /></div>
              <div><label class="label" for="tc-city">Ville *</label><input id="tc-city" class="input" formControlName="city" />@if (err('identity.city')) { <p class="error">Ville requise.</p> }</div>
              <div><label class="label" for="tc-country">Pays *</label><input id="tc-country" class="input" formControlName="country" />@if (err('identity.country')) { <p class="error">Pays requis.</p> }</div>
              <div><label class="label" for="tc-email">Email de contact *</label><input id="tc-email" type="email" class="input" formControlName="email" />@if (err('identity.email')) { <p class="error">Email invalide.</p> }</div>
              <div><label class="label" for="tc-phone">Téléphone</label><input id="tc-phone" class="input" formControlName="phone" placeholder="+225 …" /></div>
            </div>
          }
          @case (1) {
            <div class="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Plan d’abonnement">
              @for (p of plans; track p.key) {
                <button type="button" role="radio" [attr.aria-checked]="plan() === p.key" class="card card-pad text-left transition-all hover:border-brand/50" [class.!border-brand]="plan() === p.key" [class.bg-brand-soft]="plan() === p.key" (click)="form.controls.plan.setValue(p.key)">
                  <span class="flex items-center justify-between"><b class="text-[15px]">{{ p.name }}</b>@if (plan() === p.key) { <nx-icon name="circle-check" [size]="18" class="text-brand" /> }</span>
                  <span class="mono mt-2 block text-lg font-bold">{{ p.priceMonthlyXof | xof:'compact' }}<span class="text-xs font-medium text-muted"> / mois</span></span>
                  <span class="mt-2 block text-xs text-muted">{{ p.usersLimit }} utilisateurs · {{ p.modules.length }} modules</span>
                </button>
              }
            </div>
            <p class="hint mt-3">L’entreprise démarre en période d’essai ; les modules du plan sont activés automatiquement.</p>
          }
          @case (2) {
            <div formGroupName="admin" class="grid gap-4 md:grid-cols-2">
              <div><label class="label" for="tc-fn">Prénom *</label><input id="tc-fn" class="input" formControlName="firstName" />@if (err('admin.firstName')) { <p class="error">Prénom requis.</p> }</div>
              <div><label class="label" for="tc-ln">Nom *</label><input id="tc-ln" class="input" formControlName="lastName" />@if (err('admin.lastName')) { <p class="error">Nom requis.</p> }</div>
              <div class="md:col-span-2"><label class="label" for="tc-ae">Email de l’administrateur *</label><input id="tc-ae" type="email" class="input" formControlName="email" />
                @if (err('admin.email')) { <p class="error">Email invalide.</p> } @else { <p class="hint">Une invitation (simulée) lui sera adressée.</p> }</div>
            </div>
          }
          @default {
            <dl class="grid gap-x-6 gap-y-3 rounded-xl bg-surface-2 p-4 text-[13px] sm:grid-cols-2">
              <div><dt class="text-muted">Entreprise</dt><dd class="font-semibold text-ink">{{ form.controls.identity.value.name }}</dd></div>
              <div><dt class="text-muted">Localisation</dt><dd class="font-semibold text-ink">{{ form.controls.identity.value.city }}, {{ form.controls.identity.value.country }}</dd></div>
              <div><dt class="text-muted">Contact</dt><dd class="font-semibold text-ink">{{ form.controls.identity.value.email }}</dd></div>
              <div><dt class="text-muted">Plan</dt><dd class="font-semibold text-ink">{{ planDef().name }} — {{ planDef().priceMonthlyXof | xof }} / mois</dd></div>
              <div><dt class="text-muted">Administrateur</dt><dd class="font-semibold text-ink">{{ form.controls.admin.value.firstName }} {{ form.controls.admin.value.lastName }}</dd></div>
              <div><dt class="text-muted">Email admin</dt><dd class="font-semibold text-ink">{{ form.controls.admin.value.email }}</dd></div>
            </dl>
          }
        }
        <button type="submit" class="sr-only" tabindex="-1">Continuer</button>
      </form>
      <div footer class="flex w-full items-center justify-between gap-2">
        <button type="button" class="btn btn-ghost" (click)="step() === 0 ? open.set(false) : back()">{{ step() === 0 ? 'Annuler' : 'Retour' }}</button>
        @if (step() < 3) { <button type="button" class="btn btn-primary" (click)="next()">Continuer<nx-icon name="arrow-right" [size]="15" /></button> }
        @else { <button type="button" class="btn btn-primary" (click)="create()"><nx-icon name="check" [size]="15" />Créer l’entreprise</button> }
      </div>
    </nx-modal>
  `,
})
export class NxTenantCreateModal {
  readonly open = model(false);
  readonly created = output<Tenant>();

  private readonly platform = inject(PlatformService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly steps = STEPS;
  protected readonly plans = PLANS;
  protected readonly step = signal(0);

  protected readonly form = this.fb.group({
    identity: this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2), (c: AbstractControl): ValidationErrors | null => this.duplicateName(c)]],
      legalName: [''],
      city: ['', Validators.required],
      country: ["Côte d'Ivoire", Validators.required],
      email: ['', [Validators.required, Validators.email]],
      phone: [''],
    }),
    plan: this.fb.control<PlanKey>('business'),
    admin: this.fb.group({
      firstName: ['', Validators.required],
      lastName: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
    }),
  });
  protected readonly plan = signal<PlanKey>('business');
  protected readonly planDef = computed(() => PLAN_BY_KEY[this.plan()]);

  constructor() {
    this.form.controls.plan.valueChanges.subscribe((p) => this.plan.set(p));
    effect(() => {
      if (this.open()) untracked(() => { this.form.reset(); this.form.controls.identity.controls.country.setValue("Côte d'Ivoire"); this.form.controls.plan.setValue('business'); this.step.set(0); });
    });
  }

  protected err(path: string): boolean {
    const c = this.form.get(path);
    return !!c && c.invalid && c.touched;
  }

  protected goTo(i: number): void { if (i < this.step()) this.step.set(i); }
  protected back(): void { this.step.update((s) => Math.max(0, s - 1)); }

  protected next(): void {
    const group = this.step() === 0 ? this.form.controls.identity : this.step() === 2 ? this.form.controls.admin : null;
    if (group && group.invalid) { group.markAllAsTouched(); return; }
    if (this.step() < 3) this.step.update((s) => s + 1);
  }

  protected create(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); this.toast.error('Formulaire incomplet'); return; }
    const { identity, plan, admin } = this.form.getRawValue();
    const tenant = this.platform.createTenant({
      name: identity.name.trim(), legalName: identity.legalName.trim(), country: identity.country, city: identity.city, email: identity.email, phone: identity.phone,
      plan, adminFirstName: admin.firstName.trim(), adminLastName: admin.lastName.trim(), adminEmail: admin.email,
    });
    this.toast.success('Entreprise créée', `${tenant.name} — espace isolé provisionné, invitation envoyée à ${admin.email}.`);
    this.open.set(false);
    this.created.emit(tenant);
  }

  private duplicateName(c: AbstractControl): ValidationErrors | null {
    const v = String(c.value ?? '').trim().toLowerCase();
    return v && this.platform.tenants().some((t) => t.name.toLowerCase() === v) ? { duplicate: true } : null;
  }
}
