import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DOC_TYPE_BY_KIND, IntelDocKind } from './document-catalog';
import { NX_UI } from '../../../shared/ui';
import { DocDropzone, PickedFile } from './doc-dropzone';
import { DocResult } from './doc-result';
import { DocumentAnalysisService } from './document-analysis.service';
import { ANALYSIS_STEPS } from './document-analysis.types';

/** Écran « Document Intelligence » : dépôt, analyse simulée par étapes, résultat structuré et historique de la session. */
@Component({
  selector: 'nx-documents-page',
  imports: [...NX_UI, DocDropzone, DocResult],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid items-start gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
      <div class="space-y-5">
        <nx-doc-dropzone [disabled]="svc.busy()" [(declared)]="declared" (picked)="analyse($event)" />

        <section class="card card-pad">
          <div class="flex items-center justify-between">
            <div><h3 class="card-title">Historique de la session</h3><p class="card-sub">{{ svc.analyses().length }} document{{ svc.analyses().length > 1 ? 's' : '' }} analysé{{ svc.analyses().length > 1 ? 's' : '' }}</p></div>
            @if (svc.toReview()) { <nx-badge tone="warning">{{ svc.toReview() }} à valider</nx-badge> }
          </div>
          @if (svc.analyses().length) {
            <ul class="mt-3 flex flex-col gap-1.5">
              @for (a of svc.analyses(); track a.id) {
                <li>
                  <button type="button" class="flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors" [class]="a.id === svc.selectedId() ? 'border-brand/40 bg-brand-soft' : 'border-line hover:bg-surface-2'" (click)="svc.select(a.id)">
                    <nx-tone-icon [icon]="icon(a.kind)" [tone]="a.status === 'validated' ? 'success' : a.status === 'rejected' ? 'neutral' : 'info'" [size]="34" />
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-[13px] font-semibold text-ink">{{ a.fileName }}</span>
                      <span class="block truncate text-[11.5px] text-muted">{{ label(a.kind) }} · {{ a.at | ago }}</span>
                    </span>
                    @switch (a.status) {
                      @case ('review') { <nx-badge tone="warning">À valider</nx-badge> }
                      @case ('validated') { <nx-badge tone="success">Validé</nx-badge> }
                      @default { <nx-badge tone="neutral">Rejeté</nx-badge> }
                    }
                  </button>
                </li>
              }
            </ul>
          } @else {
            <p class="mt-3 rounded-lg bg-surface-2 px-3 py-3 text-[12.5px] text-muted">Aucune analyse pour le moment. Les résultats restent disponibles jusqu’à la fin de la session.</p>
          }
        </section>
      </div>

      <div class="min-w-0">
        @if (svc.progress(); as p) {
          <section class="card card-pad animate-fade-in" aria-live="polite">
            <div class="mb-4 flex items-center gap-3">
              <span class="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><nx-icon name="scan-line" [size]="20" class="animate-pulse-soft" /></span>
              <div class="min-w-0"><h3 class="truncate text-[15px] font-semibold text-ink">Analyse de « {{ p.fileName }} »</h3><p class="text-[12.5px] text-muted">Étape {{ p.step + 1 }} sur {{ p.total }}</p></div>
            </div>
            <nx-progress [value]="((p.step + 1) / p.total) * 100" class="mb-4 block" />
            <ol class="space-y-2.5">
              @for (s of steps; track s; let i = $index) {
                <li class="flex items-center gap-2.5 text-[13px]" [class]="i <= p.step ? 'text-ink' : 'text-faint'">
                  @if (i < p.step) { <nx-icon name="circle-check" [size]="16" class="text-success" /> }
                  @else if (i === p.step) { <nx-icon name="loader" [size]="16" class="animate-spin text-brand" /> }
                  @else { <nx-icon name="circle" [size]="16" /> }
                  {{ s }}
                </li>
              }
            </ol>
          </section>
        } @else {
          @for (a of current(); track a.id) { <nx-doc-result [analysis]="a" /> }
          @empty {
            <section class="card">
              <nx-empty icon="scan-text" title="Aucun document sélectionné" text="Déposez un document ou lancez un exemple : le type est reconnu, les champs sont extraits, les manques et incohérences sont signalés, puis vous validez.">
                <span class="text-[12px] text-faint">Les extractions sont des simulations : aucun OCR ni modèle réel n’est connecté.</span>
              </nx-empty>
            </section>
          }
        }
      </div>
    </div>
  `,
})
export class DocumentsPage {
  protected readonly svc = inject(DocumentAnalysisService);
  protected readonly declared = signal<IntelDocKind | 'auto'>('auto');
  protected readonly steps = ANALYSIS_STEPS;
  protected readonly current = computed(() => { const s = this.svc.selected(); return s ? [s] : []; });

  protected icon(k: IntelDocKind): string { return DOC_TYPE_BY_KIND[k].icon; }
  protected label(k: IntelDocKind): string { return DOC_TYPE_BY_KIND[k].label; }

  protected analyse(files: PickedFile[]): void {
    void this.svc.analyseFiles(files, this.declared());
  }
}
