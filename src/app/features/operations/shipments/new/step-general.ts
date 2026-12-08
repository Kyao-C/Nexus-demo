import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { OPERATION_TYPE_LABEL, OperationType } from '../../../../core/models/operations.model';
import { NX_UI } from '../../../../shared/ui';
import { CUSTOMS_REGIMES, INCOTERMS, PRIORITY_OPTIONS, TYPE_ICON } from '../../shared/shipment-meta';
import { WizardState } from './wizard-state';

const TYPE_HINT: Record<OperationType, string> = {
  import: 'Marchandise entrant sur le territoire',
  export: 'Marchandise sortant vers l’étranger',
  transit: 'Marchandise en transit vers un pays tiers',
  transport: 'Transport / livraison sans formalité douanière',
};

/** Étape 1 — Informations générales du dossier. */
@Component({
  selector: 'nx-step-general',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="g" class="space-y-6">
      <section>
        <p class="label">Type d’opération *</p>
        <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          @for (t of types; track t) {
            <button type="button" class="flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors" [class]="type() === t ? 'border-brand bg-brand-soft' : 'border-line hover:bg-surface-2'" (click)="g.controls.type.setValue(t); g.markAsDirty()">
              <nx-tone-icon [icon]="icons[t]" [tone]="type() === t ? 'info' : 'neutral'" [size]="36" />
              <span class="min-w-0"><span class="block text-[13.5px] font-semibold text-ink">{{ labels[t] }}</span><span class="block text-xs text-muted">{{ hints[t] }}</span></span>
            </button>
          }
        </div>
      </section>

      <section class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div>
          <label class="label" for="g-priority">Priorité</label>
          <select id="g-priority" class="select" formControlName="priority">@for (p of priorities; track p.value) { <option [value]="p.value">{{ p.label }}</option> }</select>
        </div>
        <div>
          <label class="label" for="g-incoterm">Incoterm *</label>
          <select id="g-incoterm" class="select" formControlName="incoterm">@for (i of incoterms; track i) { <option [value]="i">{{ i }}</option> }</select>
        </div>
        <div>
          <label class="label" for="g-regime">Régime douanier *</label>
          <select id="g-regime" class="select" formControlName="customsRegime">@for (r of regimes(); track r) { <option [value]="r">{{ r }}</option> }</select>
        </div>
        <div>
          <label class="label" for="g-eta">ETA — arrivée estimée *</label>
          <input id="g-eta" class="input" type="date" formControlName="eta" />
          @if (w.showError(g.controls.eta)) { <p class="error">La date d’arrivée estimée est obligatoire.</p> }
        </div>
        <div>
          <label class="label" for="g-due">Échéance du dossier *</label>
          <input id="g-due" class="input" type="date" formControlName="dueAt" [min]="today" />
          @if (w.showError(g.controls.dueAt)) { <p class="error">{{ g.controls.dueAt.hasError('past') ? 'L’échéance ne peut pas être dans le passé.' : 'L’échéance est obligatoire.' }}</p> }
        </div>
        <div class="flex items-end">
          <label class="flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors" [class]="g.controls.sensitive.value ? 'border-warning/50 bg-warning/10' : 'border-line hover:bg-surface-2'">
            <input type="checkbox" class="mt-0.5 size-4 accent-[var(--brand)]" formControlName="sensitive" />
            <span><span class="block text-[13px] font-semibold text-ink">Dossier sensible</span><span class="block text-xs text-muted">Déclenche une validation Nexus Compliance</span></span>
          </label>
        </div>
      </section>

      <section>
        <label class="label" for="g-notes">Instructions / note interne</label>
        <textarea id="g-notes" class="textarea" rows="3" formControlName="notes" placeholder="Consignes particulières, contraintes du client, remarques pour l’équipe…"></textarea>
        <p class="hint">Enregistrée comme premier commentaire du dossier.</p>
      </section>
    </form>
  `,
})
export class StepGeneral {
  protected readonly w = inject(WizardState);
  protected readonly g = this.w.form.controls.general;
  protected readonly types = Object.keys(OPERATION_TYPE_LABEL) as OperationType[];
  protected readonly labels = OPERATION_TYPE_LABEL;
  protected readonly icons = TYPE_ICON;
  protected readonly hints = TYPE_HINT;
  protected readonly priorities = PRIORITY_OPTIONS;
  protected readonly incoterms = INCOTERMS;
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly type = computed(() => this.w.value().general.type);
  protected readonly regimes = computed(() => CUSTOMS_REGIMES[this.type()]);
}
