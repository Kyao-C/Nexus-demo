import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DOCUMENT_KIND_LABEL, DocumentKind } from '../../../../core/models/operations.model';
import { NX_UI } from '../../../../shared/ui';
import { guessDocumentKind } from '../../shared/shipment-meta';
import { StagedDoc, WizardState } from './wizard-state';

/** Étape 5 — Documents attendus selon le type/mode et zone de dépôt (seuls les noms de fichiers sont enregistrés). */
@Component({
  selector: 'nx-step-documents',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
      <div class="space-y-4">
        <label
          class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors"
          [class]="dragging() ? 'border-brand bg-brand-soft' : 'border-line hover:bg-surface-2'"
          (dragover)="$event.preventDefault(); dragging.set(true)" (dragleave)="dragging.set(false)" (drop)="onDrop($event)">
          <nx-tone-icon icon="upload" [size]="46" />
          <span class="text-[14px] font-semibold text-ink">Glissez vos documents ici ou cliquez pour parcourir</span>
          <span class="text-xs text-muted">PDF, images, Excel — le type de document est reconnu à partir du nom du fichier.</span>
          <input type="file" class="sr-only" multiple (change)="onPick($event)" />
        </label>
        <p class="text-xs text-muted">Simulation : seuls les noms des fichiers sont enregistrés dans le dossier ; aucun contenu n’est transmis.</p>

        @if (files().length) {
          <ul class="card divide-y divide-line">
            @for (f of files(); track $index; let i = $index) {
              <li class="flex flex-wrap items-center gap-3 px-4 py-3">
                <nx-tone-icon icon="file-text" tone="cyan" [size]="34" />
                <div class="min-w-0 flex-1"><p class="truncate text-[13px] font-semibold text-ink">{{ f.name }}</p><p class="text-xs text-muted">{{ f.sizeKb }} Ko</p></div>
                <select class="select select-sm !w-52" [value]="f.kind" (change)="setKind(i, $any($event.target).value)" aria-label="Type de document">
                  @for (k of kinds; track k) { <option [value]="k" [selected]="k === f.kind">{{ labels[k] }}</option> }
                </select>
                <button type="button" class="btn btn-ghost btn-icon btn-sm" (click)="remove(i)" [attr.aria-label]="'Retirer ' + f.name"><nx-icon name="trash-2" [size]="16" /></button>
              </li>
            }
          </ul>
        }
      </div>

      <aside class="card card-pad h-fit space-y-3">
        <div class="flex items-center justify-between"><h3 class="text-sm font-semibold text-ink">Documents attendus</h3><span class="badge" [class]="missingRequired() ? 'badge-warning' : 'badge-success'">{{ received() }} / {{ w.expectedDocs().length }}</span></div>
        <ul class="space-y-2">
          @for (d of w.expectedDocs(); track d.label) {
            <li class="flex items-center gap-2.5 text-[13px]">
              <span class="grid size-5 shrink-0 place-items-center rounded-full" [class]="has(d.kind) ? 'bg-success text-white' : d.required ? 'bg-warning/20 text-warning' : 'bg-line text-faint'"><nx-icon [name]="has(d.kind) ? 'check' : d.required ? 'clock' : 'minus'" [size]="12" [stroke]="2.5" /></span>
              <span class="flex-1" [class]="has(d.kind) ? 'text-ink' : 'text-muted'">{{ d.label }}</span>
              @if (d.required && !has(d.kind)) { <span class="text-[11px] font-semibold text-warning">Requis</span> }
            </li>
          }
        </ul>
        <p class="rounded-lg bg-surface-2 p-2.5 text-xs text-muted">Les documents manquants ne bloquent pas la création : ils resteront à fournir depuis l’onglet Documents du dossier.</p>
      </aside>
    </div>
  `,
})
export class StepDocuments {
  protected readonly w = inject(WizardState);
  protected readonly kinds = Object.keys(DOCUMENT_KIND_LABEL) as DocumentKind[];
  protected readonly labels = DOCUMENT_KIND_LABEL;
  protected readonly dragging = signal(false);
  protected readonly files = computed(() => this.w.value().documents);
  protected readonly received = computed(() => this.w.expectedDocs().filter((d) => this.has(d.kind)).length);
  protected readonly missingRequired = computed(() => this.w.expectedDocs().some((d) => d.required && !this.has(d.kind)));

  protected has(kind: DocumentKind): boolean { return this.files().some((f) => f.kind === kind); }

  private set(docs: StagedDoc[]): void {
    this.w.form.controls.documents.setValue(docs);
    this.w.form.controls.documents.markAsDirty();
  }

  private add(list: FileList | null): void {
    if (!list?.length) return;
    const known = new Set(this.files().map((f) => f.name));
    const added = Array.from(list).filter((f) => !known.has(f.name)).map((f): StagedDoc => ({ name: f.name, kind: guessDocumentKind(f.name), sizeKb: Math.max(1, Math.round(f.size / 1024)) }));
    if (added.length) this.set([...this.files(), ...added]);
  }

  protected onPick(e: Event): void {
    const input = e.target as HTMLInputElement;
    this.add(input.files);
    input.value = '';
  }

  protected onDrop(e: DragEvent): void {
    e.preventDefault();
    this.dragging.set(false);
    this.add(e.dataTransfer?.files ?? null);
  }

  protected setKind(index: number, kind: DocumentKind): void {
    this.set(this.files().map((f, i) => (i === index ? { ...f, kind } : f)));
  }

  protected remove(index: number): void { this.set(this.files().filter((_, i) => i !== index)); }
}
