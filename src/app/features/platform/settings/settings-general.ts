import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NX_UI } from '../../../shared/ui';
import { PlatformSettingsService } from './platform-settings.service';

/** Paramètres généraux de la plateforme (Reactive Form). */
@Component({
  selector: 'nx-settings-general',
  imports: [ReactiveFormsModule, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="card card-pad space-y-5" [formGroup]="form" (ngSubmit)="save()" novalidate>
      <div><h2 class="card-title">Paramètres généraux</h2><p class="card-sub">Identité de la plateforme et valeurs par défaut des nouvelles entreprises.</p></div>
      <div class="grid gap-4 md:grid-cols-2">
        <div><label class="label" for="sg-name">Nom de la plateforme *</label><input id="sg-name" class="input" formControlName="platformName" />
          @if (invalid('platformName')) { <p class="error">Nom requis.</p> }</div>
        <div><label class="label" for="sg-mail">Email du support *</label><input id="sg-mail" type="email" class="input" formControlName="supportEmail" />
          @if (invalid('supportEmail')) { <p class="error">Adresse email invalide.</p> }</div>
        <div><label class="label" for="sg-lang">Langue par défaut</label>
          <select id="sg-lang" class="select" formControlName="defaultLanguage"><option value="fr">Français</option><option value="en">English</option></select></div>
        <div><label class="label" for="sg-trial">Durée de la période d’essai (jours)</label><input id="sg-trial" type="number" class="input" formControlName="trialDays" min="7" max="90" />
          @if (invalid('trialDays')) { <p class="error">Entre 7 et 90 jours.</p> }</div>
        <div><label class="label" for="sg-cur">Devise</label><input id="sg-cur" class="input" value="Franc CFA (XOF)" disabled /><p class="hint">Devise unique pour ce POC.</p></div>
      </div>
      <div class="flex flex-wrap items-center justify-end gap-2">
        @if (form.dirty) { <span class="mr-auto text-[13px] text-warning">Modifications non enregistrées</span> }
        <button type="button" class="btn btn-secondary" [disabled]="!form.dirty" (click)="reset()"><nx-icon name="rotate-ccw" [size]="15" />Annuler</button>
        <button type="submit" class="btn btn-primary" [disabled]="!form.dirty"><nx-icon name="save" [size]="15" />Enregistrer</button>
      </div>
    </form>
  `,
})
export class NxSettingsGeneral {
  private readonly store = inject(PlatformSettingsService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly form = this.fb.group({
    platformName: ['', Validators.required],
    supportEmail: ['', [Validators.required, Validators.email]],
    defaultLanguage: this.fb.control<'fr' | 'en'>('fr'),
    trialDays: [30, [Validators.required, Validators.min(7), Validators.max(90)]],
  });

  constructor() {
    effect(() => { const g = this.store.settings().general; untracked(() => this.form.reset(g)); });
  }

  protected invalid(name: string): boolean { const c = this.form.get(name); return !!c && c.invalid && (c.touched || c.dirty); }
  protected reset(): void { this.form.reset(this.store.settings().general); }
  protected save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.store.saveGeneral(this.form.getRawValue());
  }
}
