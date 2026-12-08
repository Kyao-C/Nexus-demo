import { ChangeDetectionStrategy, Component, computed, effect, inject, model, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DOCUMENT_KIND_LABEL, DocumentKind } from '../../../core/models/operations.model';
import { OperationsService } from '../../../core/services/operations.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';

export const DOCUMENT_KINDS = Object.keys(DOCUMENT_KIND_LABEL) as DocumentKind[];

/** Téléversement d'un document : sélection d'un vrai fichier (seuls nom et taille sont conservés dans la démo). */
@Component({
  selector: 'nx-document-upload',
  imports: [...NX_UI, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nx-modal [(open)]="open" title="Téléverser un document" subtitle="Le fichier n’est pas transmis : seuls son nom et sa taille sont enregistrés (simulation)." [width]="580">
      <form [formGroup]="form" class="space-y-4" (ngSubmit)="save()">
        <label class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors hover:border-brand hover:bg-brand-soft"
          [class]="file() ? 'border-success/50 bg-success/5' : 'border-line'">
          <input type="file" class="sr-only" (change)="onFile($event)" />
          <nx-icon [name]="file() ? 'file-check' : 'upload'" [size]="26" [class]="file() ? 'text-success' : 'text-brand'" />
          @if (file(); as f) {
            <p class="text-[13px] font-semibold text-ink">{{ f.name }}</p>
            <p class="text-xs text-muted">{{ sizeText() }} — cliquez pour remplacer</p>
          } @else {
            <p class="text-[13px] font-semibold text-ink">Cliquez pour choisir un fichier</p>
            <p class="text-xs text-muted">PDF, image, tableur… (aucune limite en simulation)</p>
          }
        </label>
        @if (submitted() && !file()) { <p class="error">Sélectionnez un fichier à téléverser.</p> }

        <div>
          <label class="label" for="up-name">Nom du document *</label>
          <input id="up-name" class="input" formControlName="name" />
          @if (form.controls.name.touched && form.controls.name.invalid) { <p class="error">Le nom est obligatoire.</p> }
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label" for="up-kind">Type de document</label>
            <select id="up-kind" class="select" formControlName="kind">@for (k of kinds; track k) { <option [value]="k">{{ kindLabel[k] }}</option> }</select>
          </div>
          <div>
            <label class="label" for="up-ship">Rattaché au dossier</label>
            <select id="up-ship" class="select" formControlName="shipmentId">
              <option value="">Général (sans dossier)</option>
              @for (s of shipments(); track s.id) { <option [value]="s.id">{{ s.reference }} — {{ ops.clientName(s.clientId) }}</option> }
            </select>
          </div>
        </div>
        <div class="grid items-end gap-4 sm:grid-cols-2">
          <div><label class="label" for="up-exp">Date d’expiration (facultatif)</label><input id="up-exp" class="input" type="date" formControlName="expiresAt" /></div>
          <label class="flex h-10 items-center gap-2.5 text-[13px]"><input type="checkbox" class="check" formControlName="clientVisible" />Visible dans le portail client</label>
        </div>
      </form>
      <div footer>
        <button type="button" class="btn btn-secondary" (click)="open.set(false)">Annuler</button>
        <button type="button" class="btn btn-primary" (click)="save()"><nx-icon name="upload" [size]="16" />Téléverser</button>
      </div>
    </nx-modal>
  `,
})
export class DocumentUpload {
  protected readonly ops = inject(OperationsService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly open = model(false);
  /** Dossier présélectionné à l'ouverture (optionnel). */
  readonly presetShipmentId = model('');

  protected readonly kinds = DOCUMENT_KINDS;
  protected readonly kindLabel = DOCUMENT_KIND_LABEL;
  protected readonly file = signal<File | null>(null);
  protected readonly submitted = signal(false);
  protected readonly shipments = computed(() => this.ops.liveShipments().slice().sort((a, b) => b.openedAt.localeCompare(a.openedAt)));
  protected readonly sizeText = computed(() => {
    const kb = (this.file()?.size ?? 0) / 1024;
    return kb >= 1024 ? `${(kb / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(kb))} Ko`;
  });
  protected readonly form = this.fb.group({
    name: this.fb.control('', Validators.required),
    kind: this.fb.control<DocumentKind>('commercial_invoice'),
    shipmentId: this.fb.control(''),
    expiresAt: this.fb.control(''),
    clientVisible: this.fb.control(true),
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.file.set(null);
      this.submitted.set(false);
      this.form.reset({ name: '', kind: 'commercial_invoice', shipmentId: this.presetShipmentId(), expiresAt: '', clientVisible: true });
    });
  }

  protected onFile(e: Event): void {
    const f = (e.target as HTMLInputElement).files?.[0] ?? null;
    this.file.set(f);
    if (f) this.form.patchValue({ name: f.name });
  }

  protected save(): void {
    this.submitted.set(true);
    const f = this.file();
    if (this.form.invalid || !f) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const doc = this.ops.addDocument({
      shipmentId: v.shipmentId || undefined, kind: v.kind, name: v.name.trim(), status: 'pending', clientVisible: v.clientVisible,
      sizeKb: Math.max(1, Math.round(f.size / 1024)), expiresAt: v.expiresAt || undefined,
    });
    this.toast.success('Document téléversé', `${doc.name} — en attente de validation.`);
    this.open.set(false);
  }
}
