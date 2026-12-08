import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, output, signal, viewChild } from '@angular/core';
import { NX_UI } from '../../shared/ui';

/** Zone de signature tactile (pointer events : doigt, stylet ou souris). Émet une data URL PNG, ou null après effacement. */
@Component({
  selector: 'mob-signature-pad',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative overflow-hidden rounded-2xl border border-line bg-white">
      <canvas #canvas class="mob-signature block h-40 w-full" aria-label="Zone de signature"
        (pointerdown)="start($event)" (pointermove)="move($event)" (pointerup)="end($event)" (pointercancel)="end($event)" (pointerleave)="end($event)"></canvas>
      @if (!signed()) {
        <span class="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-slate-400">Signez ici avec le doigt</span>
      }
      <div class="pointer-events-none absolute inset-x-5 bottom-8 border-b border-dashed border-slate-300"></div>
    </div>
    <div class="mt-2 flex justify-end">
      <button type="button" class="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-muted active:scale-95 disabled:opacity-40" [disabled]="!signed()" (click)="clear()">
        <nx-icon name="rotate-ccw" [size]="15" />Effacer
      </button>
    </div>
  `,
})
export class MobSignaturePad implements AfterViewInit, OnDestroy {
  readonly signature = output<string | null>();
  protected readonly signed = signal(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private ctx: CanvasRenderingContext2D | null = null;
  private drawing = false;
  private last: { x: number; y: number } | null = null;
  private observer?: ResizeObserver;

  ngAfterViewInit(): void {
    this.setup();
    this.observer = new ResizeObserver(() => { if (!this.signed()) this.setup(); });
    this.observer.observe(this.canvas().nativeElement);
  }

  ngOnDestroy(): void { this.observer?.disconnect(); }

  protected start(e: PointerEvent): void {
    if (!this.ctx) return;
    e.preventDefault();
    this.canvas().nativeElement.setPointerCapture(e.pointerId);
    this.drawing = true;
    this.last = this.point(e);
    // un simple appui laisse un point
    this.ctx.beginPath();
    this.ctx.arc(this.last.x, this.last.y, 1, 0, Math.PI * 2);
    this.ctx.fill();
  }

  protected move(e: PointerEvent): void {
    if (!this.drawing || !this.ctx || !this.last) return;
    e.preventDefault();
    const p = this.point(e);
    this.ctx.beginPath();
    this.ctx.moveTo(this.last.x, this.last.y);
    this.ctx.lineTo(p.x, p.y);
    this.ctx.stroke();
    this.last = p;
    this.signed.set(true);
  }

  protected end(e: PointerEvent): void {
    if (!this.drawing) return;
    this.drawing = false;
    this.last = null;
    const el = this.canvas().nativeElement;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    if (this.signed()) this.signature.emit(el.toDataURL('image/png'));
  }

  protected clear(): void {
    this.setup();
    this.signed.set(false);
    this.signature.emit(null);
  }

  private setup(): void {
    const el = this.canvas().nativeElement;
    const dpr = window.devicePixelRatio || 1;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#122b45';
    ctx.fillStyle = '#122b45';
    this.ctx = ctx;
  }

  private point(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas().nativeElement.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
}
