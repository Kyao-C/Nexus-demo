import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Client } from '../../../../core/models/operations.model';
import { OperationsService, todayIso, uid } from '../../../../core/services/operations.service';
import { ToastService } from '../../../../core/services/ui.service';
import { NX_UI } from '../../../../shared/ui';
import { WizardState } from './wizard-state';

/** Étape 2 — Client (existant avec aperçu, ou création rapide) et interlocuteurs du dossier. */
@Component({
  selector: 'nx-step-client',
  imports: [...NX_UI, ReactiveFormsModule, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
      <div class="space-y-6">
        <section [formGroup]="g">
          <div class="mb-2 flex items-center justify-between gap-3">
            <label class="label !mb-0" for="c-client">Client *</label>
            <button type="button" class="btn btn-ghost btn-sm" (click)="quick.set(!quick())"><nx-icon [name]="quick() ? 'x' : 'user-plus'" [size]="15" />{{ quick() ? 'Annuler la création' : 'Nouveau client' }}</button>
          </div>
          <select id="c-client" class="select" formControlName="clientId">
            <option value="">Sélectionner un client…</option>
            @for (c of clients(); track c.id) { <option [value]="c.id">{{ c.name }} — {{ c.city }}</option> }
          </select>
          @if (w.showError(g.controls.clientId)) { <p class="error">Sélectionnez un client existant ou créez-en un.</p> }
        </section>

        @if (quick()) {
          <section class="animate-rise rounded-xl border border-dashed border-brand/40 bg-brand-soft/40 p-4" [formGroup]="qf">
            <p class="mb-3 text-[13px] font-semibold text-ink">Création rapide d’un client</p>
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="sm:col-span-2"><label class="label" for="q-name">Raison sociale *</label><input id="q-name" class="input" formControlName="name" />@if (qInvalid('name')) { <p class="error">Raison sociale requise.</p> }</div>
              <div><label class="label" for="q-contact">Contact principal *</label><input id="q-contact" class="input" formControlName="contactName" />@if (qInvalid('contactName')) { <p class="error">Contact requis.</p> }</div>
              <div><label class="label" for="q-sector">Secteur</label><input id="q-sector" class="input" formControlName="sector" placeholder="Ex. Agro-industrie" /></div>
              <div><label class="label" for="q-mail">E-mail *</label><input id="q-mail" class="input" type="email" formControlName="email" />@if (qInvalid('email')) { <p class="error">E-mail valide requis.</p> }</div>
              <div><label class="label" for="q-phone">Téléphone</label><input id="q-phone" class="input" formControlName="phone" /></div>
              <div><label class="label" for="q-city">Ville *</label><input id="q-city" class="input" formControlName="city" />@if (qInvalid('city')) { <p class="error">Ville requise.</p> }</div>
              <div><label class="label" for="q-country">Pays</label><input id="q-country" class="input" formControlName="country" /></div>
            </div>
            <div class="mt-4 flex justify-end"><button type="button" class="btn btn-primary btn-sm" (click)="createClient()"><nx-icon name="check" [size]="15" />Créer et sélectionner</button></div>
          </section>
        }

        <section [formGroup]="g">
          <h3 class="mb-1 text-sm font-semibold text-ink">Interlocuteur pour ce dossier</h3>
          <p class="mb-3 text-xs text-muted">Personne à contacter pour les formalités (enregistrée dans les notes du dossier).</p>
          <div class="grid gap-4 sm:grid-cols-2">
            <div><label class="label" for="c-name">Nom</label><input id="c-name" class="input" formControlName="contactName" [placeholder]="client()?.contactName ?? 'Nom de l’interlocuteur'" /></div>
            <div><label class="label" for="c-phone">Téléphone</label><input id="c-phone" class="input" formControlName="contactPhone" [placeholder]="client()?.phone ?? ''" /></div>
            <div class="sm:col-span-2">
              <label class="label" for="c-mail">E-mail</label>
              <input id="c-mail" class="input" type="email" formControlName="contactEmail" [placeholder]="client()?.email ?? ''" />
              @if (w.showError(g.controls.contactEmail)) { <p class="error">Adresse e-mail invalide.</p> }
            </div>
          </div>
          @if (client(); as c) {
            <button type="button" class="btn btn-soft btn-sm mt-3" (click)="useClientContact(c)"><nx-icon name="contact" [size]="15" />Reprendre le contact de {{ c.name }}</button>
          }
        </section>
      </div>

      <aside>
        @if (client(); as c) {
          <article class="card card-pad space-y-4">
            <div class="flex items-start gap-3">
              <nx-avatar [text]="initials(c.name)" [size]="42" />
              <div class="min-w-0"><h3 class="truncate text-[15px] font-semibold text-ink">{{ c.name }}</h3><p class="truncate text-xs text-muted">{{ c.sector }} · {{ c.city }}, {{ c.country }}</p></div>
              <span class="ml-auto"><nx-status kind="client" [value]="c.status" /></span>
            </div>
            <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
              <div><dt class="text-xs text-muted">Contact</dt><dd class="font-medium text-ink">{{ c.contactName }}</dd></div>
              <div><dt class="text-xs text-muted">Client depuis</dt><dd class="font-medium text-ink">{{ c.since | date: 'MMM y' }}</dd></div>
              <div class="col-span-2"><dt class="text-xs text-muted">E-mail · Téléphone</dt><dd class="truncate font-medium text-ink">{{ c.email }} · {{ c.phone || '—' }}</dd></div>
              <div><dt class="text-xs text-muted">Paiement</dt><dd class="font-medium text-ink">{{ c.paymentTermsDays === 0 ? 'Comptant' : c.paymentTermsDays + ' jours' }}</dd></div>
              <div><dt class="text-xs text-muted">Dossiers existants</dt><dd class="font-medium text-ink">{{ shipmentCount() }}</dd></div>
            </dl>
            <div>
              <div class="mb-1.5 flex justify-between text-xs"><span class="text-muted">Encours / plafond de crédit</span><span class="mono font-semibold text-ink">{{ dueXof() | xof: 'compact' }} / {{ c.creditLimitXof | xof: 'compact' }}</span></div>
              <nx-progress [value]="creditUse()" [color]="creditUse() > 90 ? 'var(--danger)' : creditUse() > 70 ? 'var(--warning)' : 'var(--success)'" />
            </div>
            @if (creditUse() > 90) {
              <p class="flex gap-2 rounded-lg bg-danger/10 p-2.5 text-xs text-ink"><nx-icon name="triangle-alert" [size]="15" class="mt-0.5 shrink-0 text-danger" />Plafond de crédit presque atteint : prévenez le responsable financier avant d’engager des frais.</p>
            } @else if (c.status !== 'active') {
              <p class="flex gap-2 rounded-lg bg-warning/10 p-2.5 text-xs text-ink"><nx-icon name="info" [size]="15" class="mt-0.5 shrink-0 text-warning" />Ce client n’est pas actif : vérifiez sa situation commerciale.</p>
            }
          </article>
        } @else {
          <div class="card"><nx-empty icon="building2" title="Aperçu du client" text="Sélectionnez un client pour consulter ses conditions, son encours et ses dossiers." /></div>
        }
      </aside>
    </div>
  `,
})
export class StepClient {
  protected readonly w = inject(WizardState);
  private readonly ops = inject(OperationsService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly g = this.w.form.controls.client;
  protected readonly quick = signal(false);
  protected readonly clients = computed(() => this.ops.clients().filter((c) => c.status !== 'inactive' || c.id === this.w.value().client.clientId).sort((a, b) => a.name.localeCompare(b.name, 'fr')));
  protected readonly client = this.w.client;
  protected readonly shipmentCount = computed(() => this.ops.shipments().filter((s) => s.clientId === this.client()?.id).length);
  protected readonly dueXof = computed(() => this.ops.receivablesByClient().find((r) => r.clientId === this.client()?.id)?.dueXof ?? 0);
  protected readonly creditUse = computed(() => { const c = this.client(); return c && c.creditLimitXof > 0 ? Math.round((this.dueXof() / c.creditLimitXof) * 100) : 0; });

  protected readonly qf = this.fb.group({
    name: this.fb.control('', Validators.required),
    contactName: this.fb.control('', Validators.required),
    sector: this.fb.control(''),
    email: this.fb.control('', [Validators.required, Validators.email]),
    phone: this.fb.control(''),
    city: this.fb.control('', Validators.required),
    country: this.fb.control("Côte d'Ivoire"),
  });

  protected initials(name: string): string { return name.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase(); }
  protected qInvalid(name: string): boolean { const c = this.qf.get(name); return !!c && c.invalid && c.touched; }

  protected useClientContact(c: Client): void {
    this.g.patchValue({ contactName: c.contactName, contactEmail: c.email, contactPhone: c.phone });
    this.g.markAsDirty();
  }

  protected createClient(): void {
    if (this.qf.invalid) { this.qf.markAllAsTouched(); return; }
    const v = this.qf.getRawValue();
    const client: Client = {
      id: uid('cl'), tenantId: this.w.auth.tenantId()!, name: v.name.trim(), sector: v.sector.trim() || 'Non renseigné', contactName: v.contactName.trim(), email: v.email.trim(),
      phone: v.phone.trim(), city: v.city.trim(), country: v.country.trim() || "Côte d'Ivoire", paymentTermsDays: 30, creditLimitXof: 20_000_000,
      accountManagerId: this.w.auth.user()?.id ?? '', status: 'active', since: todayIso(),
    };
    this.ops.upsertClient(client);
    this.g.patchValue({ clientId: client.id });
    this.g.markAsDirty();
    this.qf.reset({ country: "Côte d'Ivoire" });
    this.quick.set(false);
    this.toast.success('Client créé', `${client.name} est sélectionné pour ce dossier.`);
  }
}
