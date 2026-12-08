import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Ligne de paramètre avec interrupteur accessible (valeur pilotée par le parent). */
@Component({
  selector: 'nx-setting-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-center gap-4 py-3.5">
      <div class="min-w-0 flex-1"><p class="text-[14px] font-medium text-ink">{{ label() }}</p>@if (description()) { <p class="text-xs text-muted">{{ description() }}</p> }</div>
      <button type="button" role="switch" class="relative inline-flex h-[22px] w-10 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        [attr.aria-checked]="checked()" [attr.aria-label]="label()" [disabled]="disabled()"
        [style.background]="checked() ? 'var(--brand)' : 'color-mix(in srgb, var(--faint) 45%, transparent)'" (click)="toggled.emit(!checked())">
        <span class="absolute left-0.5 size-[18px] rounded-full bg-white shadow transition-transform duration-150" [style.transform]="checked() ? 'translateX(18px)' : 'translateX(0)'"></span>
      </button>
    </div>
  `,
})
export class NxSettingToggle {
  readonly label = input.required<string>();
  readonly description = input<string>();
  readonly checked = input(false);
  readonly disabled = input(false);
  readonly toggled = output<boolean>();
}
