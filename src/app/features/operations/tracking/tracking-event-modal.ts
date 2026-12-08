import { ChangeDetectionStrategy, Component, effect, inject, input, model } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Shipment, TimelineKind } from '../../../core/models/operations.model';
import { OperationsService } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';

const KINDS: { key: TimelineKind; label: string }[] = [
  { key: 'note', label: 'Note opérationnelle' },
  { key: 'shipped', label: 'Départ / expédition' },
  { key: 'arrived', label: 'Arrivée' },
  { key: 'customs', label: 'Formalités douanières' },
  { key: 'unloading', label: 'Déchargement' },
  { key: 'delivery', label: 'Livraison' },
  { key: 'document', label: 'Document' },
  { key: 'incident', label: 'Incident' },
];

/** Modale d'ajout d'un événement à la timeline d'un dossier. */
@Component({
  selector: 'nx-tracking-event-modal',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" title="Ajouter un événement" [subtitle]="shipment() ? shipment()!.reference + ' — ' + shipment()!.goods : ''" [width]="520">
      <form [formGroup]="form" class="space-y-4" (ngSubmit)="save()">
        <div>
          <label class="label" for="ev-kind">Type d’événement</label>
          <select id="ev-kind" class="select" formControlName="kind">@for (k of kinds; track k.key) { <option [value]="k.key">{{ k.label }}</option> }</select>
        </div>
        <div>
          <label class="label" for="ev-title">Titre *</label>
          <input id="ev-title" class="input" formControlName="title" placeholder="Ex. Passage de l’écluse / Contrôle scanner" />
          @if (form.controls.title.touched && form.controls.title.invalid) { <p class="error">Le titre est obligatoire (3 caractères minimum).</p> }
        </div>
        <div>
          <label class="label" for="ev-loc">Lieu</label>
          <input id="ev-loc" class="input" formControlName="location" placeholder="Ex. Port d’Abidjan — terminal à conteneurs" />
        </div>
        <div>
          <label class="label" for="ev-desc">Description</label>
          <textarea id="ev-desc" class="textarea" formControlName="description" placeholder="Détails utiles pour l’équipe…"></textarea>
        </div>
        <label class="flex items-center gap-2.5 text-[13px]"><input type="checkbox" class="check" formControlName="clientVisible" />Visible dans le suivi du portail client</label>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="button" class="btn btn-primary" (click)="save()"><nx-icon name="plus" [size]="16" />Ajouter à la timeline</button>
      </div>
    </nx-modal>
  `,
})
export class TrackingEventModal {
  private readonly ops = inject(OperationsService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly open = model(false);
  readonly shipment = input<Shipment | undefined>();
  protected readonly kinds = KINDS;
  protected readonly form = this.fb.group({
    kind: this.fb.control<TimelineKind>('note'),
    title: this.fb.control('', [Validators.required, Validators.minLength(3)]),
    location: this.fb.control(''),
    description: this.fb.control(''),
    clientVisible: this.fb.control(true),
  });

  constructor() {
    effect(() => { if (this.open()) this.form.reset({ kind: 'note', title: '', location: '', description: '', clientVisible: true }); });
  }

  protected save(): void {
    const s = this.shipment();
    if (!s) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.ops.addTimelineEvent(s.id, { title: v.title.trim(), description: v.description.trim() || undefined, kind: v.kind, clientVisible: v.clientVisible, location: v.location.trim() || undefined });
    this.toast.success('Événement ajouté', `${s.reference} — ${v.title.trim()}`);
    this.open.set(false);
  }
}
