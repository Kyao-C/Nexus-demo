import { ChangeDetectionStrategy, Component, input, linkedSignal, model } from '@angular/core';
import { NX_UI } from '../../../shared/ui';
import { BRAND_SUGGESTIONS, HEX_RE } from './color-utils';

/** Sélecteur de couleur : pastille native, saisie hexadécimale et palette de suggestions. */
@Component({
  selector: 'nx-color-field',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div>
      <span class="label">{{ label() }}</span>
      <div class="flex items-center gap-2">
        <input type="color" class="h-9 w-12 cursor-pointer rounded-lg border border-line bg-surface p-1" [value]="value()" [attr.aria-label]="label()" (input)="value.set($any($event.target).value)" />
        <input class="input mono !w-32 uppercase" maxlength="7" [value]="text()" (input)="onText($any($event.target).value)" [attr.aria-label]="label() + ' (hexadécimal)'" />
      </div>
      @if (invalid()) { <p class="error">Format attendu : #RRGGBB</p> }
      <div class="mt-2.5 flex flex-wrap gap-1.5" role="group" [attr.aria-label]="'Suggestions — ' + label()">
        @for (c of suggestions; track c) {
          <button type="button" class="grid size-6 place-items-center rounded-full border border-line transition-transform hover:scale-110" [style.background]="c" [title]="c" (click)="value.set(c)" [attr.aria-label]="'Choisir ' + c">
            @if (c.toLowerCase() === value().toLowerCase()) { <nx-icon name="check" [size]="13" class="text-white mix-blend-difference" /> }
          </button>
        }
      </div>
    </div>
  `,
})
export class NxColorField {
  readonly label = input.required<string>();
  readonly value = model.required<string>();
  protected readonly suggestions = BRAND_SUGGESTIONS;
  protected readonly text = linkedSignal(() => this.value());
  protected readonly invalid = () => !HEX_RE.test(this.text());

  protected onText(raw: string): void {
    const v = raw.startsWith('#') ? raw : `#${raw}`;
    this.text.set(v);
    if (HEX_RE.test(v)) this.value.set(v.toUpperCase());
  }
}
