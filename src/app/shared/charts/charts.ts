import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, signal, DestroyRef } from '@angular/core';

/** Largeur réactive du conteneur (ResizeObserver) — permet des graphiques SVG nets, sans déformation du texte. */
function useWidth(): ReturnType<typeof signal<number>> {
  const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const destroyRef = inject(DestroyRef);
  const width = signal(0);
  afterNextRender(() => {
    width.set(Math.round(el.getBoundingClientRect().width));
    const ro = new ResizeObserver((entries) => width.set(Math.round(entries[0].contentRect.width)));
    ro.observe(el);
    destroyRef.onDestroy(() => ro.disconnect());
  });
  return width;
}

/** Courbe lissée (Catmull-Rom → Bézier) passant par les points. */
export function smoothPath(points: [number, number][]): string {
  if (points.length < 2) return '';
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

let gradientSeq = 0;

@Component({
  selector: 'nx-sparkline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block w-full' },
  template: `
    @if (width() > 0) {
      <svg [attr.width]="width()" [attr.height]="height()" class="block overflow-visible">
        <defs><linearGradient [attr.id]="gid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" [attr.stop-color]="color()" stop-opacity="0.22" /><stop offset="1" [attr.stop-color]="color()" stop-opacity="0" /></linearGradient></defs>
        @if (area()) { <path [attr.d]="areaPath()" [attr.fill]="'url(#' + gid + ')'" /> }
        <path [attr.d]="linePath()" fill="none" [attr.stroke]="color()" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    }
  `,
})
export class NxSparkline {
  readonly data = input.required<number[]>();
  readonly color = input('var(--brand)');
  readonly height = input(40);
  readonly area = input(true);
  protected readonly gid = `spark-${++gradientSeq}`;
  protected readonly width = useWidth();

  private readonly pts = computed<[number, number][]>(() => {
    const d = this.data();
    const w = this.width();
    const h = this.height();
    if (d.length < 2 || w === 0) return [];
    const min = Math.min(...d);
    const max = Math.max(...d);
    const span = max - min || 1;
    return d.map((v, i) => [(i / (d.length - 1)) * w, h - 3 - ((v - min) / span) * (h - 8)] as [number, number]);
  });
  protected readonly linePath = computed(() => smoothPath(this.pts()));
  protected readonly areaPath = computed(() => {
    const p = this.pts();
    return p.length ? `${smoothPath(p)} L${this.width()},${this.height()} L0,${this.height()} Z` : '';
  });
}

export interface ChartSeries { name: string; color: string; data: number[]; dashed?: boolean }

const niceMax = (v: number): number => {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / exp;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * exp;
};

const compact = (v: number): string => (Math.abs(v) >= 1e9 ? `${+(v / 1e9).toFixed(1)}Md` : Math.abs(v) >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e3 ? `${+(v / 1e3).toFixed(1)}k` : `${v}`);

@Component({
  selector: 'nx-line-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block w-full' },
  template: `
    @if (width() > 0) {
      <svg [attr.width]="width()" [attr.height]="height()" class="block" (mousemove)="onMove($event)" (mouseleave)="hover.set(null)">
        <defs>
          @for (s of series(); track s.name; let i = $index) {
            <linearGradient [attr.id]="gid + i" x1="0" y1="0" x2="0" y2="1"><stop offset="0" [attr.stop-color]="s.color" stop-opacity="0.18" /><stop offset="1" [attr.stop-color]="s.color" stop-opacity="0" /></linearGradient>
          }
        </defs>
        @for (t of ticks(); track t.y) {
          <line [attr.x1]="left" [attr.x2]="width()" [attr.y1]="t.y" [attr.y2]="t.y" stroke="var(--line)" stroke-dasharray="3 4" />
          <text [attr.x]="left - 8" [attr.y]="t.y + 4" text-anchor="end" font-size="11" fill="var(--faint)">{{ t.label }}</text>
        }
        @for (l of xLabels(); track l.x) { <text [attr.x]="l.x" [attr.y]="height() - 6" text-anchor="middle" font-size="11" fill="var(--faint)">{{ l.text }}</text> }
        @for (p of paths(); track p.name; let i = $index) {
          @if (area() && i === 0) { <path [attr.d]="p.area" [attr.fill]="'url(#' + gid + i + ')'" /> }
          <path [attr.d]="p.line" fill="none" [attr.stroke]="p.color" stroke-width="2.4" stroke-linecap="round" [attr.stroke-dasharray]="p.dashed ? '5 5' : null" />
        }
        @if (hover() !== null) {
          <line [attr.x1]="hx()" [attr.x2]="hx()" [attr.y1]="top" [attr.y2]="height() - bottom" stroke="var(--faint)" stroke-dasharray="3 3" />
          @for (p of paths(); track p.name) { <circle [attr.cx]="hx()" [attr.cy]="p.points[hover()!][1]" r="4.5" fill="var(--surface)" [attr.stroke]="p.color" stroke-width="2.5" /> }
        }
      </svg>
      @if (hover() !== null) {
        <div class="pointer-events-none absolute z-10 min-w-32 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-pop" [style.left.px]="tipX()" [style.top.px]="8">
          <p class="mb-1 font-semibold text-ink">{{ labels()[hover()!] }}</p>
          @for (s of series(); track s.name) { <p class="flex items-center justify-between gap-4 text-muted"><span class="flex items-center gap-1.5"><i class="inline-block size-2 rounded-full" [style.background]="s.color"></i>{{ s.name }}</span><b class="mono text-ink">{{ format()(s.data[hover()!]) }}</b></p> }
        </div>
      }
    }
  `,
})
export class NxLineChart {
  readonly series = input.required<ChartSeries[]>();
  readonly labels = input.required<string[]>();
  readonly height = input(240);
  readonly area = input(true);
  readonly format = input<(v: number) => string>((v) => compact(v));
  protected readonly gid = `lc-${++gradientSeq}-`;
  protected readonly width = useWidth();
  protected readonly hover = signal<number | null>(null);
  protected readonly left = 44;
  protected readonly top = 12;
  protected readonly bottom = 26;

  private readonly max = computed(() => niceMax(Math.max(...this.series().flatMap((s) => s.data), 1)));
  private readonly innerH = computed(() => this.height() - this.top - this.bottom);
  private xOf(i: number): number {
    const n = Math.max(this.labels().length - 1, 1);
    return this.left + 12 + (i / n) * (this.width() - this.left - 24);
  }
  private yOf(v: number): number { return this.top + this.innerH() - (v / this.max()) * this.innerH(); }

  protected readonly ticks = computed(() => [0, 0.25, 0.5, 0.75, 1].map((f) => ({ y: this.yOf(this.max() * f), label: compact(Math.round(this.max() * f)) })));
  protected readonly xLabels = computed(() => {
    const n = this.labels().length;
    const step = Math.ceil(n / Math.max(2, Math.floor((this.width() - this.left) / 56)));
    return this.labels().map((text, i) => ({ text, x: this.xOf(i) })).filter((_, i) => i % step === 0);
  });
  protected readonly paths = computed(() =>
    this.series().map((s) => {
      const points = s.data.map((v, i) => [this.xOf(i), this.yOf(v)] as [number, number]);
      const line = smoothPath(points);
      const last = points[points.length - 1];
      const first = points[0];
      return { name: s.name, color: s.color, dashed: s.dashed, points, line, area: points.length ? `${line} L${last[0]},${this.top + this.innerH()} L${first[0]},${this.top + this.innerH()} Z` : '' };
    }),
  );
  protected hx(): number { return this.xOf(this.hover() ?? 0); }
  protected tipX(): number { const x = this.hx() + 14; return x + 150 > this.width() ? this.hx() - 160 : x; }

  protected onMove(e: MouseEvent): void {
    const rect = (e.currentTarget as SVGElement).getBoundingClientRect();
    const x = e.clientX - rect.left;
    const n = this.labels().length;
    if (n < 2) return;
    const i = Math.round(((x - this.left - 12) / (this.width() - this.left - 24)) * (n - 1));
    this.hover.set(Math.max(0, Math.min(n - 1, i)));
  }
}

@Component({
  selector: 'nx-bar-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block w-full' },
  template: `
    @if (width() > 0) {
      <svg [attr.width]="width()" [attr.height]="height()" class="block" (mouseleave)="hover.set(null)">
        @for (t of ticks(); track t.y) {
          <line [attr.x1]="left" [attr.x2]="width()" [attr.y1]="t.y" [attr.y2]="t.y" stroke="var(--line)" stroke-dasharray="3 4" />
          <text [attr.x]="left - 8" [attr.y]="t.y + 4" text-anchor="end" font-size="11" fill="var(--faint)">{{ t.label }}</text>
        }
        @for (b of bars(); track b.key) {
          <rect [attr.x]="b.x" [attr.y]="b.y" [attr.width]="b.w" [attr.height]="b.h" [attr.rx]="3" [attr.fill]="b.color" [attr.opacity]="hover() === null || hover() === b.group ? 1 : 0.45" (mouseenter)="hover.set(b.group)" />
        }
        @for (l of groupLabels(); track l.x) { <text [attr.x]="l.x" [attr.y]="height() - 6" text-anchor="middle" font-size="11" fill="var(--faint)">{{ l.text }}</text> }
      </svg>
      @if (hover() !== null) {
        <div class="pointer-events-none absolute z-10 min-w-32 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-pop" [style.left.px]="tipX()" [style.top.px]="6">
          <p class="mb-1 font-semibold text-ink">{{ labels()[hover()!] }}</p>
          @for (s of series(); track s.name) { <p class="flex items-center justify-between gap-4 text-muted"><span class="flex items-center gap-1.5"><i class="inline-block size-2 rounded-full" [style.background]="s.color"></i>{{ s.name }}</span><b class="mono text-ink">{{ format()(s.data[hover()!]) }}</b></p> }
        </div>
      }
    }
  `,
})
export class NxBarChart {
  readonly series = input.required<ChartSeries[]>();
  readonly labels = input.required<string[]>();
  readonly height = input(240);
  readonly stacked = input(false);
  readonly format = input<(v: number) => string>((v) => compact(v));
  protected readonly width = useWidth();
  protected readonly hover = signal<number | null>(null);
  protected readonly left = 44;
  private readonly top = 12;
  private readonly bottom = 26;

  private readonly max = computed(() => {
    const s = this.series();
    const totals = this.stacked() ? this.labels().map((_, i) => s.reduce((n, x) => n + (x.data[i] ?? 0), 0)) : s.flatMap((x) => x.data);
    return niceMax(Math.max(...totals, 1));
  });
  private readonly innerH = computed(() => this.height() - this.top - this.bottom);
  private yOf(v: number): number { return this.top + this.innerH() - (v / this.max()) * this.innerH(); }
  private readonly groupW = computed(() => (this.width() - this.left - 8) / Math.max(this.labels().length, 1));

  protected readonly ticks = computed(() => [0, 0.25, 0.5, 0.75, 1].map((f) => ({ y: this.yOf(this.max() * f), label: compact(Math.round(this.max() * f)) })));
  protected readonly groupLabels = computed(() => {
    const step = Math.ceil(this.labels().length / Math.max(2, Math.floor((this.width() - this.left) / 48)));
    return this.labels().map((text, i) => ({ text, x: this.left + this.groupW() * (i + 0.5) })).filter((_, i) => i % step === 0);
  });
  protected readonly bars = computed(() => {
    const out: { key: string; group: number; x: number; y: number; w: number; h: number; color: string }[] = [];
    const series = this.series();
    const gw = this.groupW();
    const inner = Math.min(gw * 0.64, this.stacked() ? 36 : 22 * series.length);
    this.labels().forEach((_, gi) => {
      const gx = this.left + gw * gi + (gw - inner) / 2;
      if (this.stacked()) {
        let acc = 0;
        series.forEach((s, si) => {
          const v = s.data[gi] ?? 0;
          const y = this.yOf(acc + v);
          out.push({ key: `${gi}-${si}`, group: gi, x: gx, y, w: inner, h: Math.max(0, this.yOf(acc) - y - 1), color: s.color });
          acc += v;
        });
      } else {
        const bw = inner / series.length;
        series.forEach((s, si) => {
          const v = s.data[gi] ?? 0;
          const y = this.yOf(v);
          out.push({ key: `${gi}-${si}`, group: gi, x: gx + si * bw, y, w: Math.max(2, bw - 3), h: Math.max(0, this.top + this.innerH() - y), color: s.color });
        });
      }
    });
    return out;
  });
  protected tipX(): number { const x = this.left + this.groupW() * ((this.hover() ?? 0) + 0.5) + 16; return x + 160 > this.width() ? x - 190 : x; }
}

export interface DonutSlice { label: string; value: number; color: string }

@Component({
  selector: 'nx-donut',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative inline-block' },
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" [attr.viewBox]="'0 0 ' + size() + ' ' + size()">
      <circle [attr.cx]="c()" [attr.cy]="c()" [attr.r]="r()" fill="none" stroke="var(--line)" [attr.stroke-width]="thickness()" />
      @for (a of arcs(); track a.label) {
        <circle [attr.cx]="c()" [attr.cy]="c()" [attr.r]="r()" fill="none" [attr.stroke]="a.color" [attr.stroke-width]="thickness()" [attr.stroke-dasharray]="a.dash" [attr.stroke-dashoffset]="a.offset" stroke-linecap="butt" [attr.transform]="'rotate(-90 ' + c() + ' ' + c() + ')'" class="transition-all duration-500"><title>{{ a.label }} : {{ a.value }}</title></circle>
      }
    </svg>
    <div class="pointer-events-none absolute inset-0 grid place-items-center text-center">
      <div><p class="mono text-2xl font-bold leading-none text-ink">{{ centerValue() }}</p>@if (centerLabel()) { <p class="mt-1 text-[11px] text-muted">{{ centerLabel() }}</p> }</div>
    </div>
  `,
})
export class NxDonut {
  readonly slices = input.required<DonutSlice[]>();
  readonly size = input(160);
  readonly thickness = input(18);
  readonly centerValue = input<string | number>('');
  readonly centerLabel = input<string>('');
  protected readonly c = computed(() => this.size() / 2);
  protected readonly r = computed(() => (this.size() - this.thickness()) / 2);
  protected readonly arcs = computed(() => {
    const total = this.slices().reduce((n, s) => n + s.value, 0) || 1;
    const circ = 2 * Math.PI * this.r();
    const gap = this.slices().length > 1 ? 2 : 0;
    let acc = 0;
    return this.slices().filter((s) => s.value > 0).map((s) => {
      const len = (s.value / total) * circ;
      const arc = { label: s.label, value: s.value, color: s.color, dash: `${Math.max(0, len - gap)} ${circ}`, offset: -acc };
      acc += len;
      return arc;
    });
  });
}

export interface FunnelStage { label: string; value: number; color: string }

@Component({
  selector: 'nx-funnel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <svg [attr.width]="width()" [attr.height]="height()" [attr.viewBox]="'0 0 ' + width() + ' ' + height()">
      @for (s of shapes(); track s.label) { <path [attr.d]="s.d" [attr.fill]="s.color" opacity="0.92"><title>{{ s.label }} : {{ s.value }}</title></path> }
    </svg>
  `,
})
export class NxFunnel {
  readonly stages = input.required<FunnelStage[]>();
  readonly width = input(150);
  readonly height = input(130);
  protected readonly shapes = computed(() => {
    const st = this.stages();
    const n = st.length || 1;
    const w = this.width();
    const h = this.height() / n;
    const max = Math.max(...st.map((s) => s.value), 1);
    const widthAt = (i: number): number => (i < st.length ? Math.max(0.22, st[i].value / max) * w : 0.22 * w);
    return st.map((s, i) => {
      const top = widthAt(i);
      const bottom = Math.max(widthAt(i + 1), 0.2 * w) * 0.96;
      const y = i * h;
      const x1 = (w - top) / 2;
      const x2 = (w - bottom) / 2;
      return { ...s, d: `M${x1},${y + 1} L${x1 + top},${y + 1} L${x2 + bottom},${y + h - 2} L${x2},${y + h - 2} Z` };
    });
  });
}
