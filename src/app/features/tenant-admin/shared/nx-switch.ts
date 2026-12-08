import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/** Interrupteur accessible (role="switch") utilisé par les écrans d'administration. */
@Component({
  selector: 'nx-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" role="switch" class="relative inline-flex h-[22px] w-10 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50"
      [attr.aria-checked]="checked()" [attr.aria-label]="label()" [disabled]="disabled()"
      [style.background]="checked() ? 'var(--brand)' : 'color-mix(in srgb, var(--faint) 45%, transparent)'" (click)="checked.set(!checked())">
      <span class="absolute left-0.5 size-[18px] rounded-full bg-white shadow transition-transform duration-150" [style.transform]="checked() ? 'translateX(18px)' : 'translateX(0)'"></span>
    </button>
  `,
})
export class NxSwitch {
  readonly checked = model(false);
  readonly disabled = input(false);
  readonly label = input('Activer');
}
