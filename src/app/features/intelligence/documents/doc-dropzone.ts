import { ChangeDetectionStrategy, Component, inject, input, model, output, signal } from '@angular/core';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { DOC_TYPES, IntelDocKind } from './document-catalog';

export interface PickedFile { name: string; sizeKb: number }

const MAX_SIZE_MB = 15;
const ALLOWED = /\.(pdf|png|jpe?g|tiff?|xlsx?|docx?)$/i;

/** Zone de dépôt (glisser-déposer ou sélection) + choix du type attendu + documents d'exemple. */
@Component({
  selector: 'nx-doc-dropzone',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad">
      <h2 class="card-title">Analyser un document</h2>
      <p class="card-sub mb-4">Déposez un document ou utilisez un exemple. L’analyse est simulée à partir de vos dossiers.</p>

      <label class="label" for="doc-kind">Type de document</label>
      <select id="doc-kind" class="select mb-3" [value]="declared()" (change)="declared.set($any($event.target).value)">
        <option value="auto">Détection automatique</option>
        @for (t of types; track t.kind) { <option [value]="t.kind">{{ t.label }}</option> }
      </select>

      <div
        class="relative grid place-items-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors"
        [class]="over() ? 'border-brand bg-brand-soft' : 'border-line bg-surface-2'"
        [class.opacity-60]="disabled()"
        (dragover)="onDragOver($event)" (dragleave)="over.set(false)" (drop)="onDrop($event)"
      >
        <input #file type="file" class="sr-only" multiple accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.xlsx,.xls,.doc,.docx" [disabled]="disabled()" (change)="onPick($event)" aria-label="Choisir des documents" />
        <div class="flex flex-col items-center gap-2">
          <span class="grid size-12 place-items-center rounded-2xl bg-surface text-brand shadow-card"><nx-icon name="upload" [size]="22" /></span>
          <p class="text-[13.5px] font-semibold text-ink">Glissez-déposez vos documents ici</p>
          <p class="text-[12px] text-muted">PDF, images, Excel ou Word — {{ maxMb }} Mo maximum</p>
          <button type="button" class="btn btn-secondary btn-sm mt-1" [disabled]="disabled()" (click)="file.click()"><nx-icon name="paperclip" [size]="14" />Parcourir les fichiers</button>
        </div>
      </div>

      <p class="eyebrow mb-2 mt-5">Ou essayez un exemple</p>
      <div class="flex flex-wrap gap-2">
        @for (t of types; track t.kind) {
          <button type="button" class="chip" [disabled]="disabled()" (click)="sample(t.kind)"><nx-icon [name]="t.icon" [size]="13" />{{ t.label }}</button>
        }
      </div>
    </section>
  `,
})
export class DocDropzone {
  private readonly toast = inject(ToastService);
  readonly disabled = input(false);
  readonly declared = model<IntelDocKind | 'auto'>('auto');
  readonly picked = output<PickedFile[]>();

  protected readonly types = DOC_TYPES;
  protected readonly maxMb = MAX_SIZE_MB;
  protected readonly over = signal(false);

  protected onDragOver(e: DragEvent): void { e.preventDefault(); if (!this.disabled()) this.over.set(true); }

  protected onDrop(e: DragEvent): void {
    e.preventDefault();
    this.over.set(false);
    if (!this.disabled()) this.accept(Array.from(e.dataTransfer?.files ?? []));
  }

  protected onPick(e: Event): void {
    const input = e.target as HTMLInputElement;
    this.accept(Array.from(input.files ?? []));
    input.value = '';
  }

  protected sample(kind: IntelDocKind): void {
    const def = DOC_TYPES.find((t) => t.kind === kind)!;
    this.declared.set(kind);
    this.picked.emit([{ name: def.sample, sizeKb: 180 + def.sample.length * 11 }]);
  }

  private accept(files: File[]): void {
    const valid: PickedFile[] = [];
    for (const f of files) {
      if (!ALLOWED.test(f.name)) this.toast.error('Format non pris en charge', `« ${f.name} » n’est pas un document analysable.`);
      else if (f.size > MAX_SIZE_MB * 1_048_576) this.toast.error('Fichier trop volumineux', `« ${f.name} » dépasse ${MAX_SIZE_MB} Mo.`);
      else valid.push({ name: f.name, sizeKb: Math.max(1, Math.round(f.size / 1024)) });
    }
    if (valid.length) this.picked.emit(valid);
  }
}
