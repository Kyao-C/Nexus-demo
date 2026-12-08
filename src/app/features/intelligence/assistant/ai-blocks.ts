import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Tone } from '../../../shared/ui';
import { NX_UI } from '../../../shared/ui';
import { AssistantEngineService } from './assistant-engine.service';
import { AiAction, AiBlock, AiCell } from './assistant.types';

const TEXT_TONE: Record<Tone, string> = {
  neutral: 'text-ink', success: 'text-success', warning: 'text-warning', danger: 'text-danger', info: 'text-brand', cyan: 'text-cyan', violet: 'text-violet',
};
const CALLOUT: Record<Tone, string> = {
  neutral: 'border-line bg-surface-2', success: 'border-success/30 bg-success/10', warning: 'border-warning/30 bg-warning/10', danger: 'border-danger/30 bg-danger/10',
  info: 'border-brand/25 bg-brand/10', cyan: 'border-cyan/30 bg-cyan/10', violet: 'border-violet/30 bg-violet/10',
};
const CALLOUT_ICON: Record<Tone, string> = { neutral: 'info', success: 'circle-check', warning: 'triangle-alert', danger: 'circle-alert', info: 'info', cyan: 'info', violet: 'info' };

/** Rend les blocs typés d'une réponse de l'assistant (texte, listes, tableaux, cartes, mini-graphiques, actions). */
@Component({
  selector: 'nx-ai-blocks',
  imports: [...NX_UI, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-4">
      @for (b of blocks(); track $index) {
        @switch (b.type) {
          @case ('heading') { <h3 class="text-[19px] font-bold leading-snug tracking-tight text-ink">{{ b.text }}</h3> }
          @case ('subheading') { <h4 class="text-[14px] font-semibold text-ink">{{ b.text }}</h4> }
          @case ('text') {
            <p class="text-[13.5px] leading-relaxed text-ink">@for (s of rich(b.text); track $index) { @if (s.bold) { <strong class="font-semibold">{{ s.text }}</strong> } @else { {{ s.text }} } }</p>
          }
          @case ('list') {
            <div>
              @if (b.title) { <h4 class="mb-1.5 text-[14px] font-semibold text-ink">{{ b.title }}</h4> }
              <ul class="space-y-1.5">
                @for (item of b.items; track $index) {
                  <li class="flex gap-2.5 text-[13.5px] leading-relaxed text-ink"><span class="mt-[9px] size-1.5 shrink-0 rounded-full bg-brand"></span><span>@for (s of rich(item); track $index) { @if (s.bold) { <strong class="font-semibold">{{ s.text }}</strong> } @else { {{ s.text }} } }</span></li>
                }
              </ul>
            </div>
          }
          @case ('kpis') {
            <div class="grid gap-2.5 [grid-template-columns:repeat(auto-fit,minmax(138px,1fr))]">
              @for (k of b.items; track k.label) {
                <div class="rounded-xl border border-line bg-surface-2 px-3.5 py-3">
                  <p class="text-[11.5px] font-medium text-muted">{{ k.label }}</p>
                  <p class="mono mt-0.5 text-[17px] font-bold leading-tight" [class]="tone(k.tone)">{{ k.value }}</p>
                  @if (k.hint) { <p class="mt-0.5 text-[11.5px] text-muted">{{ k.hint }}</p> }
                </div>
              }
            </div>
          }
          @case ('table') {
            <div>
              @if (b.title) { <h4 class="mb-1.5 text-[14px] font-semibold text-ink">{{ b.title }}</h4> }
              <div class="overflow-x-auto rounded-xl border border-line">
                <table class="table-x">
                  <thead><tr>@for (c of b.columns; track c.label) { <th [style.text-align]="c.align ?? 'left'">{{ c.label }}</th> }</tr></thead>
                  <tbody>
                    @for (row of b.rows; track $index) {
                      <tr>
                        @for (cell of row; track $index) {
                          <td [style.text-align]="b.columns[$index]?.align ?? 'left'">
                            @if (cell.link) { <a [routerLink]="cell.link" class="font-semibold text-brand hover:underline" [class.mono]="cell.mono">{{ cell.text }}</a> }
                            @else { <span [class]="cellClass(cell)">{{ cell.text }}</span> }
                            @if (cell.sub) { <span class="block text-[11.5px] text-muted">{{ cell.sub }}</span> }
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
          @case ('cards') {
            <div>
              @if (b.title) { <h4 class="mb-1.5 text-[14px] font-semibold text-ink">{{ b.title }}</h4> }
              <div class="grid gap-2.5 md:grid-cols-2">
                @for (c of b.items; track c.id) {
                  <div class="group relative flex flex-col gap-2 rounded-xl border border-line bg-surface p-3.5 transition-all hover:border-brand/40 hover:shadow-card">
                    <div class="flex items-start gap-3">
                      @if (c.icon) { <nx-tone-icon [icon]="c.icon" [tone]="c.badge?.tone ?? 'info'" [size]="36" /> }
                      <div class="min-w-0 flex-1">
                        @if (c.link) { <a [routerLink]="c.link" class="mono block truncate text-[13.5px] font-bold text-ink after:absolute after:inset-0 after:content-[''] group-hover:text-brand">{{ c.title }}</a> }
                        @else { <p class="truncate text-[13.5px] font-bold text-ink">{{ c.title }}</p> }
                        @if (c.subtitle) { <p class="truncate text-[12.5px] text-ink">{{ c.subtitle }}</p> }
                        @if (c.meta) { <p class="truncate text-[11.5px] text-muted">{{ c.meta }}</p> }
                      </div>
                      @if (c.badge) { <nx-badge [tone]="c.badge.tone">{{ c.badge.text }}</nx-badge> }
                    </div>
                    @if (c.hint) { <p class="rounded-lg bg-surface-2 px-2.5 py-1.5 text-[12px] leading-snug text-muted"><nx-icon name="sparkles" [size]="12" class="mr-1 inline text-brand" />{{ c.hint }}</p> }
                    @if (c.action; as a) { <div class="relative z-10"><button type="button" class="btn btn-soft btn-sm" [disabled]="isDone(a)" (click)="run(a)"><nx-icon [name]="isDone(a) ? 'check' : a.icon" [size]="14" />{{ isDone(a) ? 'Fait' : a.label }}</button></div> }
                  </div>
                }
              </div>
            </div>
          }
          @case ('bars') {
            <div>
              @if (b.title) { <h4 class="mb-2 text-[14px] font-semibold text-ink">{{ b.title }}</h4> }
              <div class="space-y-2 rounded-xl border border-line bg-surface-2 p-3.5">
                @for (it of b.items; track it.label) {
                  <div class="grid grid-cols-[110px_1fr_auto] items-center gap-3 text-[12.5px] sm:grid-cols-[140px_1fr_auto]">
                    <span class="truncate capitalize text-muted">{{ it.label }}</span>
                    <span class="h-2.5 overflow-hidden rounded-full bg-line"><span class="block h-full rounded-full bg-brand transition-all duration-700" [style.width.%]="pct(b.items, it.value)"></span></span>
                    <span class="mono font-semibold text-ink">{{ it.display }}</span>
                  </div>
                }
              </div>
            </div>
          }
          @case ('callout') {
            <div class="flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[13.5px] leading-relaxed text-ink" [class]="callout(b.tone)">
              <nx-icon [name]="calloutIcon(b.tone)" [size]="17" class="mt-0.5 shrink-0" [class]="tone(b.tone)" /><span>{{ b.text }}</span>
            </div>
          }
          @case ('actions') {
            <div class="flex flex-wrap gap-2">
              @for (a of b.items; track $index) {
                @if (a.kind === 'link') {
                  <a [routerLink]="a.link" class="btn btn-sm" [class]="a.primary ? 'btn-primary' : 'btn-secondary'"><nx-icon [name]="a.icon" [size]="14" />{{ a.label }}</a>
                } @else {
                  <button type="button" class="btn btn-sm" [class]="a.kind === 'ask' ? 'btn-secondary' : isPrimary(a) ? 'btn-primary' : 'btn-secondary'" [disabled]="isDone(a)" (click)="run(a)">
                    <nx-icon [name]="isDone(a) ? 'check' : a.icon" [size]="14" />{{ isDone(a) ? 'Fait — ' + a.label : a.label }}
                  </button>
                }
              }
            </div>
          }
        }
      }
    </div>
  `,
})
export class AiBlocks {
  private readonly engine = inject(AssistantEngineService);
  readonly blocks = input.required<AiBlock[]>();
  readonly ask = output<string>();

  protected rich(text: string): { text: string; bold: boolean }[] {
    return text.split(/\*\*(.+?)\*\*/g).map((t, i) => ({ text: t, bold: i % 2 === 1 })).filter((s) => s.text);
  }
  protected tone(t?: Tone): string { return TEXT_TONE[t ?? 'neutral']; }
  protected callout(t: Tone): string { return CALLOUT[t]; }
  protected calloutIcon(t: Tone): string { return CALLOUT_ICON[t]; }
  protected cellClass(c: AiCell): string { return `${c.mono ? 'mono ' : ''}${c.strong ? 'font-semibold ' : ''}${TEXT_TONE[c.tone ?? 'neutral']}`; }
  protected pct(items: { value: number }[], v: number): number { const max = Math.max(...items.map((i) => i.value), 1); return Math.max(3, (v / max) * 100); }
  protected isDone(a: AiAction): boolean { return this.engine.done().has(this.engine.actionKey(a)); }
  protected isPrimary(a: AiAction): boolean { return a.kind !== 'ask' && !!a.primary; }
  protected run(a: AiAction): void {
    if (a.kind === 'ask') this.ask.emit(a.question);
    else this.engine.execute(a);
  }
}
