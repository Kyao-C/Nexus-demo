import { ChangeDetectionStrategy, Component, computed, effect, inject, model, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ComplianceService } from '../../../core/services/compliance.service';
import { OperationsService, ACTIVE_STATUSES } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { ComplianceRegistry } from '../shared/compliance-registry.service';

/** « Soumettre une demande » : crée une demande d'approbation d'opération multi-niveaux. */
@Component({
  selector: 'cp-validation-request-modal',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" title="Soumettre une demande d’approbation" subtitle="Approbation d’opération — circuit multi-niveaux" [width]="580">
      <form [formGroup]="form" class="grid gap-4" (ngSubmit)="submit()" id="validation-request-form">
        <div>
          <label class="label" for="vr-ship">Dossier concerné <span class="text-danger">*</span></label>
          <select id="vr-ship" class="select" formControlName="shipmentId" (change)="prefill()">
            <option value="">Sélectionner un dossier…</option>
            @for (s of shipments(); track s.id) { <option [value]="s.id">{{ s.reference }} — {{ s.goods }}</option> }
          </select>
          @if (f.shipmentId.invalid && f.shipmentId.touched) { <p class="error mt-1">Sélectionnez le dossier concerné.</p> }
        </div>
        <div>
          <label class="label" for="vr-title">Objet <span class="text-danger">*</span></label>
          <input id="vr-title" class="input" formControlName="title" placeholder="Approbation d’opération — …" />
          @if (f.title.invalid && f.title.touched) { <p class="error mt-1">L’objet est requis (5 caractères minimum).</p> }
        </div>
        <div>
          <label class="label" for="vr-desc">Justification <span class="text-danger">*</span></label>
          <textarea id="vr-desc" class="textarea" rows="3" formControlName="description" placeholder="Pourquoi cette opération nécessite-t-elle une approbation ?"></textarea>
          @if (f.description.invalid && f.description.touched) { <p class="error mt-1">Une justification de 10 caractères minimum est requise.</p> }
        </div>
        <div>
          <label class="label" for="vr-amount">Montant concerné (FCFA)</label>
          <input id="vr-amount" class="input mono" type="number" min="0" formControlName="amountXof" />
          <p class="hint mt-1">Au-delà de 25 M FCFA, le Directeur Général est ajouté au circuit.</p>
        </div>
        <ol class="flex flex-wrap items-center gap-2 rounded-xl bg-surface-2 p-3 text-xs text-muted">
          <li class="font-semibold text-ink">Circuit :</li>
          <li>Responsable transit</li><li>→ Directeur des opérations</li>
          @if (long()) { <li>→ Directeur Général</li> }
        </ol>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="submit" form="validation-request-form" class="btn btn-primary"><nx-icon name="send" [size]="15" />Soumettre</button>
      </div>
    </nx-modal>
  `,
})
export class ValidationRequestModal {
  private readonly ops = inject(OperationsService);
  private readonly core = inject(ComplianceService);
  private readonly registry = inject(ComplianceRegistry);
  private readonly toast = inject(ToastService);

  readonly open = model(false);

  protected readonly form = new FormGroup({
    shipmentId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(5)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(10)] }),
    amountXof: new FormControl<number | null>(null, { validators: [Validators.min(0)] }),
  });
  protected readonly f = this.form.controls;

  protected readonly shipments = computed(() => this.ops.liveShipments().filter((s) => ACTIVE_STATUSES.includes(s.status)));
  protected readonly long = computed(() => (this.form.controls.amountXof.value ?? 0) > 25_000_000);

  constructor() {
    effect(() => { if (this.open()) untracked(() => this.form.reset({ shipmentId: '', title: '', description: '', amountXof: null })); });
  }

  protected prefill(): void {
    const s = this.ops.shipmentById(this.f.shipmentId.value);
    if (!s) return;
    if (!this.f.title.value) this.f.title.setValue(`Approbation d’opération — ${s.reference}`);
    if (this.f.amountXof.value === null) this.f.amountXof.setValue(s.valueXof);
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.registry.submitOperation({ shipmentId: v.shipmentId, title: v.title.trim(), description: v.description.trim(), amountXof: v.amountXof ?? undefined });
    this.toast.success('Demande soumise', `${this.core.pendingValidations().length} validation(s) en attente.`);
    this.open.set(false);
  }
}
