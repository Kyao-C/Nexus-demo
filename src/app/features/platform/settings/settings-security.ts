import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NX_UI } from '../../../shared/ui';
import { NxSettingToggle } from './setting-toggle';
import { PlatformSettingsService } from './platform-settings.service';

/** Paramètres de sécurité : simulés dans ce POC, appliqués ultérieurement par Keycloak et Spring Security. */
@Component({
  selector: 'nx-settings-security',
  imports: [ReactiveFormsModule, NxSettingToggle, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="card card-pad space-y-5" [formGroup]="form" (ngSubmit)="save()" novalidate>
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div><h2 class="card-title">Sécurité & accès</h2><p class="card-sub">Politique d’authentification de la plateforme.</p></div>
        <nx-badge tone="warning">Simulé</nx-badge>
      </div>
      <div class="flex items-start gap-3 rounded-xl bg-surface-2 p-3.5 text-[13px] text-muted">
        <nx-icon name="shield-alert" [size]="17" class="mt-0.5 shrink-0 text-brand" />
        <p>Ces paramètres n’ont <b class="text-ink">aucun effet de sécurité réel</b> : l’authentification et l’isolation des tenants seront assurées côté serveur par <b class="text-ink">Keycloak</b> (identité, MFA, politique de mots de passe) et <b class="text-ink">Spring Security</b> (autorisation, contrôle du claim <span class="mono">tenant_id</span>).</p>
      </div>
      <div class="divide-y divide-line">
        <nx-setting-toggle label="Authentification multifacteur obligatoire" description="Exiger un second facteur pour tous les administrateurs Kyao et d’entreprise." [checked]="form.controls.mfaRequired.value" (toggled)="flip('mfaRequired', $event)" />
        <nx-setting-toggle label="Liste d’adresses IP autorisées" description="Restreindre l’accès à l’administration de la plateforme à des plages d’adresses." [checked]="form.controls.ipAllowlist.value" (toggled)="flip('ipAllowlist', $event)" />
      </div>
      <div class="grid gap-4 md:grid-cols-3">
        <div><label class="label" for="ss-timeout">Expiration de session</label>
          <select id="ss-timeout" class="select" formControlName="sessionTimeoutMin"><option [ngValue]="15">15 minutes</option><option [ngValue]="30">30 minutes</option><option [ngValue]="60">1 heure</option><option [ngValue]="480">8 heures</option></select></div>
        <div><label class="label" for="ss-pwd">Longueur minimale du mot de passe</label><input id="ss-pwd" type="number" class="input" formControlName="passwordMinLength" min="8" max="64" />
          @if (form.controls.passwordMinLength.invalid && form.controls.passwordMinLength.touched) { <p class="error">Entre 8 et 64 caractères.</p> }</div>
        <div><label class="label" for="ss-ret">Rétention du journal d’audit</label>
          <select id="ss-ret" class="select" formControlName="auditRetentionDays"><option [ngValue]="90">90 jours</option><option [ngValue]="365">1 an</option><option [ngValue]="1825">5 ans</option></select></div>
      </div>
      <div class="flex flex-wrap items-center justify-end gap-2">
        @if (form.dirty) { <span class="mr-auto text-[13px] text-warning">Modifications non enregistrées</span> }
        <button type="button" class="btn btn-secondary" [disabled]="!form.dirty" (click)="reset()"><nx-icon name="rotate-ccw" [size]="15" />Annuler</button>
        <button type="submit" class="btn btn-primary" [disabled]="!form.dirty"><nx-icon name="save" [size]="15" />Enregistrer</button>
      </div>
    </form>
  `,
})
export class NxSettingsSecurity {
  private readonly store = inject(PlatformSettingsService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly form = this.fb.group({
    mfaRequired: [true],
    ipAllowlist: [false],
    sessionTimeoutMin: [30],
    passwordMinLength: [12, [Validators.required, Validators.min(8), Validators.max(64)]],
    auditRetentionDays: [365],
  });

  constructor() {
    effect(() => { const s = this.store.settings().security; untracked(() => this.form.reset(s)); });
  }

  protected flip(name: 'mfaRequired' | 'ipAllowlist', value: boolean): void {
    this.form.controls[name].setValue(value);
    this.form.markAsDirty();
  }
  protected reset(): void { this.form.reset(this.store.settings().security); }
  protected save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.store.saveSecurity(this.form.getRawValue());
  }
}
