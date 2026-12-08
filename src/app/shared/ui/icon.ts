import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { iconSvg } from './icons';

@Component({
  selector: 'nx-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0 items-center justify-center align-middle', '[innerHTML]': 'html()' },
  template: '',
})
export class NxIcon {
  private readonly sanitizer = inject(DomSanitizer);
  readonly name = input.required<string>();
  readonly size = input(18);
  readonly stroke = input(1.75);
  protected readonly html = computed<SafeHtml>(() => this.sanitizer.bypassSecurityTrustHtml(iconSvg(this.name(), this.size(), this.stroke())));
}
