import { Injectable, effect, signal } from '@angular/core';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface Toast { id: number; tone: ToastTone; title: string; message?: string }

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private seq = 0;

  success(title: string, message?: string): void { this.push('success', title, message); }
  error(title: string, message?: string): void { this.push('error', title, message); }
  info(title: string, message?: string): void { this.push('info', title, message); }
  warning(title: string, message?: string): void { this.push('warning', title, message); }

  dismiss(id: number): void { this.toasts.update((list) => list.filter((t) => t.id !== id)); }

  private push(tone: ToastTone, title: string, message?: string): void {
    const id = ++this.seq;
    this.toasts.update((list) => [...list.slice(-3), { id, tone, title, message }]);
    setTimeout(() => this.dismiss(id), tone === 'error' ? 6000 : 3800);
  }
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly request = signal<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);

  /** Demande une confirmation avant une action sensible. */
  ask(options: ConfirmOptions): Promise<boolean> {
    return new Promise((resolve) => this.request.set({ ...options, resolve }));
  }

  answer(ok: boolean): void {
    this.request()?.resolve(ok);
    this.request.set(null);
  }
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<'light' | 'dark'>((localStorage.getItem('nexus.theme') as 'light' | 'dark') ?? 'light');

  constructor() {
    effect(() => {
      const t = this.theme();
      document.documentElement.setAttribute('data-theme', t);
      localStorage.setItem('nexus.theme', t);
    });
  }

  toggle(): void { this.theme.update((t) => (t === 'light' ? 'dark' : 'light')); }
}
