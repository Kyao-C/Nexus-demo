import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';
import { TenantContextService } from '../../../core/services/tenant-context.service';
import { ToastService } from '../../../core/services/ui.service';
import { NX_UI } from '../../../shared/ui';
import { AssistantChatService } from './assistant-chat.service';
import { AssistantEngineService } from './assistant-engine.service';
import { ChatMessageView } from './chat-message';

/** Écran « AI Assistant » : conversation, suggestions et historique de la session. */
@Component({
  selector: 'nx-assistant-page',
  imports: [...NX_UI, ReactiveFormsModule, ChatMessageView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_310px]">
      <section class="card flex h-[calc(100dvh-330px)] min-h-[520px] flex-col overflow-hidden">
        <header class="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div class="flex min-w-0 items-center gap-3">
            <span class="grid size-9 shrink-0 place-items-center rounded-xl bg-navy text-white"><nx-icon name="sparkles" [size]="18" /></span>
            <div class="min-w-0">
              <h2 class="truncate text-[15px] font-semibold text-ink">Assistant Nexus</h2>
              <p class="truncate text-[12px] text-muted">{{ tenantName() }} · {{ auth.role()?.label }}</p>
            </div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" [disabled]="!chat.messages().length && !chat.thinking()" (click)="newConversation()"><nx-icon name="rotate-ccw" [size]="14" />Nouvelle conversation</button>
        </header>

        <div #scroller class="relative min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
          @if (!chat.messages().length) {
            <div class="mx-auto max-w-2xl py-6 text-center animate-rise">
              <span class="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand"><nx-icon name="sparkles" [size]="26" /></span>
              <h3 class="text-[20px] font-bold tracking-tight text-ink">Bonjour {{ auth.user()?.firstName }}, que souhaitez-vous savoir ?</h3>
              <p class="mx-auto mt-1.5 max-w-lg text-[13.5px] text-muted">Interrogez vos dossiers, dépenses, factures et validations. Chaque réponse est calculée sur les données de {{ tenantName() }}.</p>
              <div class="mt-6 grid gap-2.5 text-left sm:grid-cols-2">
                @for (s of engine.suggestions().slice(0, 6); track s.text) {
                  <button type="button" class="group flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 text-left transition-all hover:border-brand/40 hover:shadow-card" (click)="chat.ask(s.text)">
                    <nx-tone-icon [icon]="s.icon" tone="info" [size]="32" /><span class="text-[13px] font-medium text-ink group-hover:text-brand">{{ s.text }}</span>
                  </button>
                }
              </div>
            </div>
          }
          @for (m of chat.messages(); track m.id) { <nx-chat-message [message]="m" (ask)="chat.ask($event)" /> }
          @if (chat.thinking()) {
            <div class="flex items-center gap-2.5 animate-fade-in" aria-live="polite">
              <span class="grid size-[26px] place-items-center rounded-full bg-navy text-white"><nx-icon name="sparkles" [size]="14" /></span>
              <span class="inline-flex items-center gap-1.5 rounded-xl bg-surface-2 px-3.5 py-2.5 text-[13px] text-muted">
                Analyse des données en cours
                <span class="inline-flex gap-1"><i class="size-1.5 animate-pulse-soft rounded-full bg-brand"></i><i class="size-1.5 animate-pulse-soft rounded-full bg-brand [animation-delay:.25s]"></i><i class="size-1.5 animate-pulse-soft rounded-full bg-brand [animation-delay:.5s]"></i></span>
              </span>
            </div>
          }
        </div>

        <form class="border-t border-line p-3.5" (submit)="$event.preventDefault(); submit()">
          <div class="rounded-xl border border-line bg-surface p-2.5 transition-colors focus-within:border-brand">
            <textarea class="block max-h-32 min-h-[44px] w-full resize-none border-0 bg-transparent px-1.5 py-1 text-[13.5px] text-ink outline-none placeholder:text-faint" rows="2" [formControl]="input"
              placeholder="Posez une question : « Quels dossiers sont en retard ? », « Résume-moi le dossier TR-2026-001 »…" aria-label="Votre question" (keydown.enter)="onEnter($event)"></textarea>
            <div class="mt-1 flex items-center justify-between gap-3">
              <span class="inline-flex items-center gap-1.5 text-[11.5px] text-faint"><nx-icon name="database" [size]="12" />Données : {{ tenantName() }}<span class="hidden sm:inline">· <span class="kbd">Entrée</span> pour envoyer</span></span>
              <button type="submit" class="btn btn-primary btn-sm" [disabled]="!input.value?.trim() || chat.thinking()"><nx-icon name="send" [size]="14" />Envoyer</button>
            </div>
          </div>
        </form>
      </section>

      <aside class="space-y-5">
        <section class="card card-pad">
          <h3 class="card-title">Suggestions</h3>
          <p class="card-sub mb-3">Questions fréquentes de vos équipes</p>
          <div class="flex flex-col gap-1.5">
            @for (s of engine.suggestions(); track s.text) {
              <button type="button" class="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-ink transition-colors hover:bg-surface-2 disabled:opacity-50" [disabled]="chat.thinking()" (click)="chat.ask(s.text)">
                <nx-icon [name]="s.icon" [size]="15" class="text-brand" /><span>{{ s.text }}</span>
              </button>
            }
          </div>
        </section>
        <section class="card card-pad">
          <h3 class="card-title">Historique de la session</h3>
          <p class="card-sub mb-3">Cliquez pour reposer une question</p>
          @if (chat.history().length) {
            <ul class="flex flex-col gap-1">
              @for (q of chat.history().slice(0, 8); track q) {
                <li><button type="button" class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-muted transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-50" [disabled]="chat.thinking()" (click)="chat.ask(q)"><nx-icon name="history" [size]="14" class="shrink-0" /><span class="line-clamp-2">{{ q }}</span></button></li>
              }
            </ul>
          } @else {
            <p class="rounded-lg bg-surface-2 px-3 py-3 text-[12.5px] text-muted">Aucune question pour le moment. L’historique est conservé jusqu’à la fin de la session.</p>
          }
        </section>
        <p class="flex gap-2 px-1 text-[11.5px] leading-relaxed text-faint"><nx-icon name="shield-check" [size]="14" class="mt-0.5 shrink-0" />Chaque question et chaque action déclenchée par l’assistant sont inscrites dans le journal d’audit de l’entreprise.</p>
      </aside>
    </div>
  `,
})
export class AssistantPage {
  protected readonly chat = inject(AssistantChatService);
  protected readonly engine = inject(AssistantEngineService);
  protected readonly auth = inject(AuthService);
  private readonly tenant = inject(TenantContextService);
  private readonly toast = inject(ToastService);

  protected readonly input = new FormControl('', { nonNullable: true });
  protected readonly tenantName = computed(() => this.tenant.tenant()?.name ?? 'votre entreprise');
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  constructor() {
    effect(() => {
      const list = this.chat.messages();
      const busy = this.chat.thinking();
      const last = list[list.length - 1];
      setTimeout(() => this.scroll(last?.role === 'assistant' && !busy), 30);
    });
  }

  protected submit(): void {
    const text = this.input.value.trim();
    if (!text || this.chat.thinking()) return;
    this.chat.ask(text);
    this.input.setValue('');
  }

  protected onEnter(event: Event): void {
    if ((event as KeyboardEvent).shiftKey) return;
    event.preventDefault();
    this.submit();
  }

  protected newConversation(): void {
    this.chat.reset();
    this.toast.info('Nouvelle conversation', 'L’historique de la session a été effacé.');
  }

  /** Une réponse longue est affichée depuis son début ; une question ou l'indicateur de réflexion, en bas. */
  private scroll(toAnswerStart: boolean): void {
    const el = this.scroller()?.nativeElement;
    if (!el) return;
    const items = el.querySelectorAll<HTMLElement>('nx-chat-message');
    const lastItem = items[items.length - 1];
    const top = toAnswerStart && lastItem ? Math.max(0, lastItem.offsetTop - 16) : el.scrollHeight;
    el.scrollTo({ top, behavior: 'smooth' });
  }
}
