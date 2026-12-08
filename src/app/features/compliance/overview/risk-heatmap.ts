import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RiskCell, RiskLevel } from '../shared/compliance-insights.service';

const LEVEL_COLOR: Record<RiskLevel, string> = { low: 'var(--success)', medium: 'var(--brand)', high: 'var(--warning)', critical: 'var(--danger)' };
const LEVEL_LABEL: Record<RiskLevel, string> = { low: 'Faible', medium: 'Modéré', high: 'Élevé', critical: 'Critique' };
const FREQ_LABEL = { 3: 'Récurrente', 2: 'Occasionnelle', 1: 'Rare' } as const;
const IMPACT_LABEL = { 1: 'Faible', 2: 'Moyen', 3: 'Élevé' } as const;

/** Heatmap de risque 3×3 (fréquence × impact). Chaque cellule est cliquable pour détailler les éléments. */
@Component({
  selector: 'cp-risk-heatmap',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid grid-cols-[auto_1fr_1fr_1fr] gap-2 sm:gap-3">
      <span></span>
      @for (i of impacts; track i) { <span class="text-center text-[11px] font-semibold uppercase tracking-wider text-faint">Impact {{ impactLabel[i] }}</span> }
      @for (row of rows(); track row.frequency) {
        <span class="flex items-center justify-end pr-1 text-right text-[11px] font-semibold uppercase leading-tight tracking-wider text-faint [writing-mode:horizontal-tb]">{{ freqLabel[row.frequency] }}</span>
        @for (c of row.cells; track c.impact) {
          <button type="button" class="group flex aspect-[4/3] min-h-[74px] flex-col items-center justify-center gap-0.5 rounded-xl border text-center transition hover:-translate-y-0.5 hover:shadow-card focus-visible:outline-2"
            [style.border-color]="border(c)" [style.background]="bg(c)" [style.color]="color(c)" [attr.aria-label]="label(c)" (click)="select.emit(c)">
            <span class="mono text-[26px] font-bold leading-none">{{ c.items.length }}</span>
            <span class="text-[11px] font-medium opacity-80">{{ c.items.length > 1 ? 'éléments' : 'élément' }}</span>
          </button>
        }
      }
    </div>
    <div class="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
      <span>↑ Fréquence · Impact →</span>
      <div class="flex flex-wrap items-center gap-3">
        @for (l of legend; track l.key) { <span class="inline-flex items-center gap-1.5"><i class="size-2.5 rounded-[3px] border" [style.border-color]="l.color" [style.background]="'color-mix(in srgb,' + l.color + ' 25%, transparent)'"></i>{{ l.label }}</span> }
      </div>
    </div>
  `,
})
export class RiskHeatmap {
  readonly cells = input.required<RiskCell[]>();
  readonly select = output<RiskCell>();

  protected readonly impacts = [1, 2, 3] as const;
  protected readonly impactLabel = IMPACT_LABEL;
  protected readonly freqLabel = FREQ_LABEL;
  protected readonly legend = (Object.keys(LEVEL_COLOR) as RiskLevel[]).map((key) => ({ key, color: LEVEL_COLOR[key], label: LEVEL_LABEL[key] }));
  protected readonly rows = computed(() => ([3, 2, 1] as const).map((frequency) => ({ frequency, cells: this.cells().filter((c) => c.frequency === frequency).sort((a, b) => a.impact - b.impact) })));

  protected color(c: RiskCell): string { return LEVEL_COLOR[c.level]; }
  protected border(c: RiskCell): string { return `color-mix(in srgb, ${LEVEL_COLOR[c.level]} ${c.items.length ? 55 : 28}%, transparent)`; }
  protected bg(c: RiskCell): string { return `color-mix(in srgb, ${LEVEL_COLOR[c.level]} ${c.items.length ? 14 : 5}%, var(--surface))`; }
  protected label(c: RiskCell): string { return `Fréquence ${FREQ_LABEL[c.frequency]}, impact ${IMPACT_LABEL[c.impact]} : ${c.items.length} élément(s), niveau ${LEVEL_LABEL[c.level]}`; }
}
