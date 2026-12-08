import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AuditService } from '../../../core/services/audit-notification-identity.service';
import { TenantStoreFactory } from '../../../core/services/tenant-store';
import { AssistantEngineService } from './assistant-engine.service';
import { ChatMessage } from './assistant.types';

const MAX_THINK_MS = 700;
const MIN_THINK_MS = 320;

/** Conversation de la session : conservée en navigant entre les écrans, réinitialisée au changement de tenant. */
@Injectable({ providedIn: 'root' })
export class AssistantChatService {
  private readonly engine = inject(AssistantEngineService);
  private readonly audit = inject(AuditService);
  private readonly tenantId = inject(TenantStoreFactory).tenantId;

  readonly messages = signal<ChatMessage[]>([]);
  readonly thinking = signal(false);
  /** Questions déjà posées pendant la session (la plus récente d'abord, sans doublon). */
  readonly history = computed(() => {
    const seen = new Set<string>();
    return [...this.messages()].reverse().filter((m) => m.role === 'user' && m.text && !seen.has(m.text) && !!seen.add(m.text)).map((m) => m.text!);
  });

  private seq = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      this.tenantId();
      untracked(() => this.reset());
    });
  }

  ask(raw: string): void {
    const text = raw.trim();
    if (!text || this.thinking()) return;
    const run = this.seq;
    this.messages.update((l) => [...l, { id: this.id(), role: 'user', text, at: new Date().toISOString() }]);
    this.thinking.set(true);
    const delay = MIN_THINK_MS + Math.random() * (MAX_THINK_MS - MIN_THINK_MS);
    this.timer = setTimeout(() => {
      if (run !== this.seq) return;
      const answer = this.engine.answer(text);
      this.messages.update((l) => [...l, { id: this.id(), role: 'assistant', answer, at: new Date().toISOString() }]);
      this.thinking.set(false);
      this.audit.log({ action: 'Question à l’assistant IA', resourceType: 'assistant', resourceId: answer.intent, resourceLabel: text.length > 90 ? `${text.slice(0, 87)}…` : text, context: `Intention détectée : ${answer.intent} (réponse simulée)` });
    }, delay);
  }

  reset(): void {
    this.seq++;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.messages.set([]);
    this.thinking.set(false);
    this.engine.done.set(new Set());
  }

  private id(): string { return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`; }
}
