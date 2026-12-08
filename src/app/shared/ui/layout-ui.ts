import { ChangeDetectionStrategy, Component, computed, inject, input, output, model, HostListener, effect, untracked } from '@angular/core';
import { ConfirmService, ToastService } from '../../core/services/ui.service';
import { NxIcon } from './icon';
import { Tone, toneColor } from './badge';
import { NxSparkline } from '../charts/charts';

@Component({
  selector: 'nx-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div class="min-w-0">
        @if (eyebrow()) { <p class="eyebrow mb-1.5 !text-brand">{{ eyebrow() }}</p> }
        <h1 class="text-[26px] font-bold leading-tight tracking-tight text-ink">{{ title() }}</h1>
        @if (subtitle()) { <p class="mt-1 max-w-3xl text-[13.5px] text-muted">{{ subtitle() }}</p> }
      </div>
      <div class="flex flex-wrap items-center gap-2"><ng-content /></div>
    </header>
  `,
})
export class NxPageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly eyebrow = input<string>();
}

@Component({
  selector: 'nx-stat',
  imports: [NxIcon, NxSparkline],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="card card-pad relative flex h-full flex-col gap-3 overflow-hidden">
      <div class="flex items-start gap-3">
        @if (icon()) {
          <span class="grid size-10 shrink-0 place-items-center rounded-xl" [style.color]="color()" [style.background]="'color-mix(in srgb,' + color() + ' 12%, transparent)'"><nx-icon [name]="icon()!" [size]="20" /></span>
        }
        <div class="min-w-0 flex-1">
          <p class="truncate text-[12.5px] font-medium text-muted">{{ label() }}</p>
          <p class="mono mt-0.5 truncate text-[26px] font-bold leading-none tracking-tight text-ink">{{ value() }}@if (unit()) {<span class="ml-1 text-sm font-semibold text-muted">{{ unit() }}</span>}</p>
        </div>
      </div>
      @if (spark()?.length) { <nx-sparkline [data]="spark()!" [color]="color()" [height]="38" /> }
      @if (delta() !== null || hint()) {
        <div class="mt-auto flex items-center gap-2 text-xs">
          @if (delta() !== null) {
            <span class="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold" [class]="deltaGood() ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'">
              <nx-icon [name]="delta()! >= 0 ? 'trending-up' : 'trending-down'" [size]="13" />{{ delta()! >= 0 ? '+' : '' }}{{ delta() }}%
            </span>
          }
          <span class="truncate text-muted">{{ hint() }}</span>
        </div>
      }
    </article>
  `,
})
export class NxStat {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly unit = input<string>();
  readonly icon = input<string>();
  readonly tone = input<Tone>('info');
  readonly delta = input<number | null>(null);
  /** Une hausse est-elle une bonne nouvelle ? (inversé pour retards, dépenses…) */
  readonly upIsGood = input(true);
  readonly hint = input<string>();
  readonly spark = input<number[] | null>(null);
  protected readonly color = computed(() => toneColor(this.tone()));
  protected readonly deltaGood = computed(() => ((this.delta() ?? 0) >= 0) === this.upIsGood());
}

@Component({
  selector: 'nx-empty',
  imports: [NxIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col items-center justify-center px-6 py-14 text-center">
      <span class="mb-4 grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand"><nx-icon [name]="icon()" [size]="26" /></span>
      <h3 class="text-[15px] font-semibold text-ink">{{ title() }}</h3>
      @if (text()) { <p class="mt-1 max-w-sm text-[13px] text-muted">{{ text() }}</p> }
      <div class="mt-4"><ng-content /></div>
    </div>
  `,
})
export class NxEmpty {
  readonly icon = input('inbox');
  readonly title = input.required<string>();
  readonly text = input<string>();
}

@Component({
  selector: 'nx-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (variant()) {
      @case ('cards') {
        <div class="grid gap-4" [style.grid-template-columns]="'repeat(' + count() + ', minmax(0, 1fr))'">
          @for (i of range(); track i) { <div class="card card-pad space-y-3"><div class="skeleton h-9 w-9"></div><div class="skeleton h-3 w-1/2"></div><div class="skeleton h-7 w-2/3"></div></div> }
        </div>
      }
      @case ('block') { <div class="skeleton" [style.height.px]="height()"></div> }
      @default {
        <div class="space-y-3 p-4">@for (i of range(); track i) { <div class="flex items-center gap-3"><div class="skeleton size-8 !rounded-full"></div><div class="skeleton h-3 flex-1"></div><div class="skeleton h-3 w-24"></div><div class="skeleton h-5 w-16 !rounded-full"></div></div> }</div>
      }
    }
  `,
})
export class NxSkeleton {
  readonly variant = input<'rows' | 'cards' | 'block'>('rows');
  readonly count = input(5);
  readonly height = input(160);
  protected readonly range = computed(() => Array.from({ length: this.count() }, (_, i) => i));
}

@Component({
  selector: 'nx-toast-host',
  imports: [NxIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pointer-events-none fixed right-4 bottom-4 z-[100] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
      @for (t of toasts.toasts(); track t.id) {
        <div class="pointer-events-auto flex animate-rise items-start gap-3 rounded-xl border border-line bg-surface p-3.5 shadow-pop">
          <span class="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full" [class]="toneClass(t.tone)"><nx-icon [name]="iconOf(t.tone)" [size]="15" [stroke]="2.2" /></span>
          <div class="min-w-0 flex-1"><p class="text-[13px] font-semibold text-ink">{{ t.title }}</p>@if (t.message) { <p class="mt-0.5 text-xs text-muted">{{ t.message }}</p> }</div>
          <button type="button" class="btn btn-ghost btn-icon btn-sm -mr-1 -mt-1" (click)="toasts.dismiss(t.id)" aria-label="Fermer"><nx-icon name="x" [size]="15" /></button>
        </div>
      }
    </div>
  `,
})
export class NxToastHost {
  protected readonly toasts = inject(ToastService);
  protected iconOf(t: string): string { return t === 'success' ? 'check' : t === 'error' ? 'x' : t === 'warning' ? 'triangle-alert' : 'info'; }
  protected toneClass(t: string): string {
    return t === 'success' ? 'bg-success/15 text-success' : t === 'error' ? 'bg-danger/15 text-danger' : t === 'warning' ? 'bg-warning/15 text-warning' : 'bg-brand/15 text-brand';
  }
}

@Component({
  selector: 'nx-confirm-host',
  imports: [NxIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (confirm.request(); as r) {
      <div class="fixed inset-0 z-[90] grid place-items-center p-4">
        <div class="absolute inset-0 animate-fade-in bg-slate-900/45 backdrop-blur-[2px]" (click)="confirm.answer(false)"></div>
        <div class="relative w-full max-w-md animate-rise rounded-2xl border border-line bg-surface p-6 shadow-pop" role="alertdialog" aria-modal="true">
          <span class="mb-4 grid size-11 place-items-center rounded-full" [class]="r.tone === 'danger' ? 'bg-danger/10 text-danger' : 'bg-brand-soft text-brand'"><nx-icon [name]="r.tone === 'danger' ? 'triangle-alert' : 'circle-help'" [size]="22" /></span>
          <h2 class="text-lg font-semibold text-ink">{{ r.title }}</h2>
          <p class="mt-1.5 text-[13.5px] leading-relaxed text-muted">{{ r.message }}</p>
          <div class="mt-6 flex justify-end gap-2">
            <button type="button" class="btn btn-secondary" (click)="confirm.answer(false)">{{ r.cancelLabel ?? 'Annuler' }}</button>
            <button type="button" class="btn" [class]="r.tone === 'danger' ? 'btn-danger' : 'btn-primary'" (click)="confirm.answer(true)">{{ r.confirmLabel ?? 'Confirmer' }}</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class NxConfirmHost {
  protected readonly confirm = inject(ConfirmService);
  @HostListener('document:keydown.escape') onEsc(): void { if (this.confirm.request()) this.confirm.answer(false); }
}

/** Fenêtre modale élégante. Pied de page : `<div footer>…</div>`. */
@Component({
  selector: 'nx-modal',
  imports: [NxIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-[70] grid place-items-center overflow-y-auto p-4" role="dialog" aria-modal="true">
        <div class="fixed inset-0 animate-fade-in bg-slate-900/45 backdrop-blur-[2px]" (click)="close()"></div>
        <div class="relative my-auto flex max-h-[calc(100dvh-2rem)] w-full animate-rise flex-col rounded-2xl border border-line bg-surface shadow-pop" [style.max-width.px]="width()">
          <header class="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
            <div class="min-w-0"><h2 class="text-base font-semibold text-ink">{{ title() }}</h2>@if (subtitle()) { <p class="mt-0.5 text-[13px] text-muted">{{ subtitle() }}</p> }</div>
            <button type="button" class="btn btn-ghost btn-icon btn-sm -mr-2" (click)="close()" aria-label="Fermer"><nx-icon name="x" [size]="18" /></button>
          </header>
          <div class="min-h-0 flex-1 overflow-y-auto px-6 py-5"><ng-content /></div>
          <footer class="flex justify-end gap-2 border-t border-line px-6 py-3.5 empty:hidden"><ng-content select="[footer]" /></footer>
        </div>
      </div>
    }
  `,
})
export class NxModal {
  readonly open = model(false);
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly width = input(560);
  readonly closed = output<void>();
  close(): void { this.open.set(false); this.closed.emit(); }
  @HostListener('document:keydown.escape') onEsc(): void { if (this.open()) this.close(); }
}

/** Panneau latéral pour consulter un détail sans quitter la liste. */
@Component({
  selector: 'nx-drawer',
  imports: [NxIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-[70]" role="dialog" aria-modal="true">
        <div class="absolute inset-0 animate-fade-in bg-slate-900/40" (click)="close()"></div>
        <aside class="absolute inset-y-0 right-0 flex w-full animate-slide-left flex-col border-l border-line bg-surface shadow-pop" [style.max-width.px]="width()">
          <header class="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
            <div class="min-w-0"><h2 class="truncate text-base font-semibold text-ink">{{ title() }}</h2>@if (subtitle()) { <p class="mt-0.5 truncate text-[13px] text-muted">{{ subtitle() }}</p> }</div>
            <button type="button" class="btn btn-ghost btn-icon btn-sm -mr-2" (click)="close()" aria-label="Fermer"><nx-icon name="x" [size]="18" /></button>
          </header>
          <div class="min-h-0 flex-1 overflow-y-auto px-6 py-5"><ng-content /></div>
          <footer class="flex justify-end gap-2 border-t border-line px-6 py-3.5 empty:hidden"><ng-content select="[footer]" /></footer>
        </aside>
      </div>
    }
  `,
})
export class NxDrawer {
  readonly open = model(false);
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly width = input(520);
  close(): void { this.open.set(false); }
  @HostListener('document:keydown.escape') onEsc(): void { if (this.open()) this.close(); }
}

export interface TabItem { key: string; label: string; icon?: string; count?: number | null }

@Component({
  selector: 'nx-tabs',
  imports: [NxIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tab-bar" role="tablist">
      @for (t of tabs(); track t.key) {
        <button type="button" role="tab" class="tab inline-flex items-center gap-2" [class.active]="t.key === active()" [attr.aria-selected]="t.key === active()" (click)="active.set(t.key)">
          @if (t.icon) { <nx-icon [name]="t.icon" [size]="15" /> }{{ t.label }}
          @if (t.count !== undefined && t.count !== null) { <span class="rounded-full bg-line px-1.5 text-[11px] font-semibold text-muted">{{ t.count }}</span> }
        </button>
      }
    </div>
  `,
})
export class NxTabs {
  readonly tabs = input.required<TabItem[]>();
  readonly active = model.required<string>();
}

@Component({
  selector: 'nx-stepper',
  imports: [NxIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="flex items-center gap-1 overflow-x-auto pb-1">
      @for (s of steps(); track s.key; let i = $index) {
        <li class="flex items-center gap-1" [class.flex-1]="i < steps().length - 1">
          <button type="button" class="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left" [disabled]="i > current()" (click)="stepClick.emit(i)">
            <span class="grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors" [class]="i < current() ? 'bg-success text-white' : i === current() ? 'bg-brand text-brand-ink ring-4 ring-brand/15' : 'bg-line text-muted'">
              @if (i < current()) { <nx-icon name="check" [size]="14" [stroke]="2.5" /> } @else { {{ i + 1 }} }
            </span>
            <span class="hidden whitespace-nowrap text-[13px] font-semibold lg:inline" [class]="i === current() ? 'text-ink' : 'text-muted'">{{ s.label }}</span>
          </button>
          @if (i < steps().length - 1) { <span class="h-px min-w-4 flex-1" [class]="i < current() ? 'bg-success' : 'bg-line'"></span> }
        </li>
      }
    </ol>
  `,
})
export class NxStepper {
  readonly steps = input.required<{ key: string; label: string }[]>();
  readonly current = input.required<number>();
  readonly stepClick = output<number>();
}
