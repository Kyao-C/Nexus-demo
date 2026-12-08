import { ChangeDetectionStrategy, Component, Directive, ElementRef, HostListener, inject, input, output } from '@angular/core';

let logoSeq = 0;

/** Émet un événement lorsqu'un clic a lieu en dehors de l'élément (menus déroulants). */
@Directive({ selector: '[nxClickOutside]' })
export class NxClickOutside {
  readonly nxClickOutside = output<void>();
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  @HostListener('document:click', ['$event'])
  onDocClick(e: MouseEvent): void {
    if (!this.el.nativeElement.contains(e.target as Node)) this.nxClickOutside.emit();
  }
}

/** Logo Kyao Nexus : réseau de nœuds formant un « N ». */
@Component({
  selector: 'nx-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="inline-flex items-center gap-2.5">
      <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 36 36" aria-hidden="true">
        <defs><linearGradient [attr.id]="gid" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3B82F6" /><stop offset="1" stop-color="#0891B2" /></linearGradient></defs>
        <rect width="36" height="36" rx="10" [attr.fill]="'url(#' + gid + ')'" />
        <path d="M11 25V11l14 14V11" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="11" cy="11" r="2.4" fill="#fff" /><circle cx="25" cy="25" r="2.4" fill="#fff" />
      </svg>
      @if (wordmark()) {
        <span class="leading-none"><span class="block text-[15px] font-bold tracking-tight" [class]="dark() ? 'text-white' : 'text-ink'">Kyao Nexus</span><span class="mt-1 block text-[9.5px] font-semibold tracking-[0.14em] uppercase" [class]="dark() ? 'text-white/50' : 'text-faint'">Logistics Platform</span></span>
      }
    </span>
  `,
})
export class NxLogo {
  readonly size = input(34);
  readonly wordmark = input(true);
  readonly dark = input(false);
  protected readonly gid = `nx-logo-${++logoSeq}`;
}

/** Logo de l'entreprise cliente : image téléversée ou monogramme aux couleurs de la marque. */
@Component({
  selector: 'nx-tenant-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (logoUrl()) { <img [src]="logoUrl()" alt="" class="shrink-0 rounded-lg bg-white object-contain" [style.width.px]="size()" [style.height.px]="size()" /> }
    @else { <span class="grid shrink-0 place-items-center rounded-lg font-bold text-white" [style.width.px]="size()" [style.height.px]="size()" [style.background]="color()" [style.font-size.px]="size() * 0.38">{{ monogram() }}</span> }
  `,
})
export class NxTenantLogo {
  readonly monogram = input.required<string>();
  readonly color = input('#2563EB');
  readonly logoUrl = input<string | null>(null);
  readonly size = input(34);
}
