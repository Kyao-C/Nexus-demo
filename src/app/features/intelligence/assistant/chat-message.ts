import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { NX_UI } from '../../../shared/ui';
import { AiBlocks } from './ai-blocks';
import { ChatMessage } from './assistant.types';

/** Un message de la conversation : « Vous » (bulle) ou « Nexus AI » (blocs typés + questions de suivi). */
@Component({
  selector: 'nx-chat-message',
  imports: [...NX_UI, AiBlocks],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let m = message();
    @if (m.role === 'user') {
      <article class="animate-rise">
        <header class="mb-1.5 flex items-center gap-2.5">
          <nx-avatar [text]="auth.initials()" [size]="26" />
          <span class="text-[13.5px] font-semibold text-ink">Vous</span>
          <span class="text-[11.5px] text-faint">{{ m.at | ago }}</span>
        </header>
        <p class="ml-[36px] inline-block max-w-full rounded-xl bg-surface-2 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-ink">{{ m.text }}</p>
      </article>
    } @else if (m.answer; as a) {
      <article class="animate-rise">
        <header class="mb-2 flex items-center gap-2.5">
          <span class="grid size-[26px] place-items-center rounded-full bg-navy text-white"><nx-icon name="sparkles" [size]="14" /></span>
          <span class="text-[13.5px] font-semibold text-ink">Nexus AI</span>
          <nx-badge tone="neutral" [plain]="true">Réponse simulée</nx-badge>
          <span class="text-[11.5px] text-faint">{{ m.at | ago }}</span>
        </header>
        <div class="ml-[36px] min-w-0">
          <nx-ai-blocks [blocks]="a.blocks" (ask)="ask.emit($event)" />
          @if (a.followUps.length) {
            <div class="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
              <span class="eyebrow mr-1 self-center">Aller plus loin</span>
              @for (f of a.followUps; track f) { <button type="button" class="chip" (click)="ask.emit(f)">{{ f }}</button> }
            </div>
          }
        </div>
      </article>
    }
  `,
})
export class ChatMessageView {
  protected readonly auth = inject(AuthService);
  readonly message = input.required<ChatMessage>();
  readonly ask = output<string>();
}
