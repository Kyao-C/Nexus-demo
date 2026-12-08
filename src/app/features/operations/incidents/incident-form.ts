import { ChangeDetectionStrategy, Component, computed, effect, inject, model } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Incident, Severity } from '../../../core/models/operations.model';
import { OperationsService } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';

export const INCIDENT_CATEGORIES: Incident['category'][] = ['retard', 'avarie', 'document', 'douane', 'sécurité', 'litige'];
export const SEVERITIES: { key: Severity; label: string }[] = [
  { key: 'low', label: 'Faible' }, { key: 'medium', label: 'Moyenne' }, { key: 'high', label: 'Élevée' }, { key: 'critical', label: 'Critique' },
];

@Component({
  selector: 'nx-incident-form',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" title="Signaler un incident" subtitle="L’équipe concernée sera notifiée et l’événement ajouté à la timeline du dossier." [width]="600">
      <form [formGroup]="form" class="grid gap-4 sm:grid-cols-2" (ngSubmit)="save()">
        <div class="sm:col-span-2">
          <label class="label" for="in-title">Titre *</label>
          <input id="in-title" class="input" formControlName="title" placeholder="Ex. Conteneur endommagé à l’arrivée" />
          @if (invalid('title')) { <p class="error">Le titre est obligatoire (5 caractères minimum).</p> }
        </div>
        <div>
          <label class="label" for="in-sev">Gravité</label>
          <select id="in-sev" class="select" formControlName="severity">@for (s of severities; track s.key) { <option [value]="s.key">{{ s.label }}</option> }</select>
        </div>
        <div>
          <label class="label" for="in-cat">Catégorie</label>
          <select id="in-cat" class="select" formControlName="category">@for (c of categories; track c) { <option [value]="c">{{ c }}</option> }</select>
        </div>
        <div class="sm:col-span-2">
          <label class="label" for="in-ship">Dossier concerné</label>
          <select id="in-ship" class="select" formControlName="shipmentId">
            <option value="">Aucun dossier (incident général)</option>
            @for (s of shipments(); track s.id) { <option [value]="s.id">{{ s.reference }} — {{ ops.clientName(s.clientId) }}</option> }
          </select>
        </div>
        <div class="sm:col-span-2">
          <label class="label" for="in-desc">Description *</label>
          <textarea id="in-desc" class="textarea" formControlName="description" placeholder="Que s’est-il passé ? Quelles conséquences ?"></textarea>
          @if (invalid('description')) { <p class="error">Décrivez l’incident (10 caractères minimum).</p> }
        </div>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="button" class="btn btn-primary" (click)="save()"><nx-icon name="siren" [size]="16" />Signaler l’incident</button>
      </div>
    </nx-modal>
  `,
})
export class IncidentForm {
  protected readonly ops = inject(OperationsService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly open = model(false);
  readonly presetShipmentId = model('');

  protected readonly categories = INCIDENT_CATEGORIES;
  protected readonly severities = SEVERITIES;
  protected readonly shipments = computed(() => this.ops.liveShipments().slice().sort((a, b) => b.openedAt.localeCompare(a.openedAt)));
  protected readonly form = this.fb.group({
    title: this.fb.control('', [Validators.required, Validators.minLength(5)]),
    severity: this.fb.control<Severity>('medium'),
    category: this.fb.control<Incident['category']>('retard'),
    shipmentId: this.fb.control(''),
    description: this.fb.control('', [Validators.required, Validators.minLength(10)]),
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.form.reset({ title: '', severity: 'medium', category: 'retard', shipmentId: this.presetShipmentId(), description: '' });
    });
  }

  protected invalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && c.touched;
  }

  protected save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const i = this.ops.createIncident({ title: v.title.trim(), description: v.description.trim(), severity: v.severity, category: v.category, shipmentId: v.shipmentId || undefined });
    this.toast.success('Incident signalé', i.title);
    this.open.set(false);
  }
}
