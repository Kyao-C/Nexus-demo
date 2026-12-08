import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { NX_UI } from '../../../../shared/ui';
import { WizardState } from './wizard-state';

/** Étape 4 — Désignation, classification douanière et valeur de la marchandise. */
@Component({
  selector: 'nx-step-goods',
  imports: [...NX_UI, ReactiveFormsModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="g" class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
      <div class="grid gap-4 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label class="label" for="m-goods">Désignation de la marchandise *</label>
          <input id="m-goods" class="input" formControlName="goods" placeholder="Ex. Machines industrielles — pièces détachées" />
          @if (w.showError(g.controls.goods)) { <p class="error">La désignation est obligatoire.</p> }
        </div>
        <div>
          <label class="label" for="m-hs">Code SH (système harmonisé)</label>
          <input id="m-hs" class="input mono" formControlName="hsCode" placeholder="8429.52" />
          @if (w.showError(g.controls.hsCode)) { <p class="error">Format attendu : 4 chiffres minimum (ex. 8429 ou 8429.52).</p> } @else { <p class="hint">Détermine les droits et taxes applicables.</p> }
        </div>
        <div>
          <label class="label" for="m-pkg">Nombre de colis *</label>
          <input id="m-pkg" class="input mono" type="number" min="1" step="1" formControlName="packages" />
          @if (w.showError(g.controls.packages)) { <p class="error">Au moins 1 colis.</p> }
        </div>
        <div>
          <label class="label" for="m-weight">Poids brut (kg) *</label>
          <input id="m-weight" class="input mono" type="number" min="1" step="10" formControlName="weightKg" />
          @if (w.showError(g.controls.weightKg)) { <p class="error">Saisissez un poids supérieur à 0.</p> }
        </div>
        <div>
          <label class="label" for="m-volume">Volume (m³) *</label>
          <input id="m-volume" class="input mono" type="number" min="0" step="0.5" formControlName="volumeM3" />
          @if (w.showError(g.controls.volumeM3)) { <p class="error">Le volume ne peut pas être négatif.</p> }
        </div>
        <div class="sm:col-span-2">
          <label class="label" for="m-value">Valeur déclarée (FCFA) *</label>
          <input id="m-value" class="input mono" type="number" min="1" step="100000" formControlName="valueXof" />
          @if (w.showError(g.controls.valueXof)) { <p class="error">Saisissez une valeur supérieure à 0.</p> } @else { <p class="hint">Valeur en douane, utilisée pour estimer les droits et la facturation.</p> }
        </div>
      </div>

      <aside class="card card-pad h-fit space-y-3">
        <h3 class="text-sm font-semibold text-ink">Synthèse de la cargaison</h3>
        <dl class="space-y-2.5 text-[13px]">
          <div class="flex justify-between"><dt class="text-muted">Poids</dt><dd class="mono font-semibold text-ink">{{ v().weightKg | number: '1.0-0' : 'fr' }} kg</dd></div>
          <div class="flex justify-between"><dt class="text-muted">Volume</dt><dd class="mono font-semibold text-ink">{{ v().volumeM3 | number: '1.0-1' : 'fr' }} m³</dd></div>
          <div class="flex justify-between"><dt class="text-muted">Poids / colis</dt><dd class="mono font-semibold text-ink">{{ perPackage() | number: '1.0-0' : 'fr' }} kg</dd></div>
          <div class="flex justify-between"><dt class="text-muted">Valeur</dt><dd class="mono font-semibold text-ink">{{ v().valueXof | xof: 'compact' }}</dd></div>
        </dl>
        @if (volumetric() > 0) {
          <p class="rounded-lg bg-surface-2 p-2.5 text-xs text-muted">Poids taxable estimé (aérien) : <b class="mono text-ink">{{ volumetric() | number: '1.0-0' : 'fr' }} kg</b> — base 167 kg/m³.</p>
        }
      </aside>
    </form>
  `,
})
export class StepGoods {
  protected readonly w = inject(WizardState);
  protected readonly g = this.w.form.controls.goods;
  protected readonly v = computed(() => this.w.value().goods);
  protected readonly perPackage = computed(() => (this.v().packages > 0 ? this.v().weightKg / this.v().packages : 0));
  protected readonly volumetric = computed(() => (this.w.value().transport.mode === 'air' ? Math.max(this.v().weightKg, this.v().volumeM3 * 167) : 0));
}
