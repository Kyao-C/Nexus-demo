import { ChangeDetectionStrategy, Component, HostListener, input, output, signal } from '@angular/core';
import { NxIcon } from '../../../../shared/ui';

export interface RowMenuItem { key: string; label: string; icon: string; danger?: boolean; separatorBefore?: boolean; disabled?: boolean }

const MENU_WIDTH = 216;
const ITEM_HEIGHT = 36;

/** Menu d'actions de ligne : positionné en `fixed` pour ne pas être rogné par le conteneur défilant du tableau. */
@Component({
  selector: 'nx-row-menu',
  imports: [NxIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="inline-block" (click)="$event.stopPropagation()">
      <button type="button" class="btn btn-ghost btn-icon btn-sm" aria-haspopup="menu" [attr.aria-expanded]="open()" [attr.aria-label]="label()" (click)="toggle($event)">
        <nx-icon name="ellipsis-vertical" [size]="16" />
      </button>
      @if (open()) {
        <div class="fixed inset-0 z-[60]" (click)="open.set(false)" (wheel)="open.set(false)" (touchmove)="open.set(false)"></div>
        <ul role="menu" class="fixed z-[61] animate-fade-in rounded-xl border border-line bg-surface p-1.5 shadow-pop" [style.top.px]="pos().top" [style.left.px]="pos().left" [style.width.px]="width">
          @for (it of items(); track it.key) {
            @if (it.separatorBefore) { <li role="separator" class="my-1 h-px bg-line"></li> }
            <li role="none">
              <button type="button" role="menuitem" [disabled]="it.disabled" class="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] font-medium transition hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40"
                [class]="it.danger ? 'text-danger' : 'text-ink'" (click)="pick(it.key)">
                <nx-icon [name]="it.icon" [size]="16" /><span class="truncate">{{ it.label }}</span>
              </button>
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class RowMenu {
  readonly items = input.required<RowMenuItem[]>();
  readonly label = input('Actions du dossier');
  readonly picked = output<string>();
  protected readonly open = signal(false);
  protected readonly pos = signal({ top: 0, left: 0 });
  protected readonly width = MENU_WIDTH;

  protected toggle(e: MouseEvent): void {
    if (this.open()) { this.open.set(false); return; }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const height = this.items().length * ITEM_HEIGHT + 16;
    const top = rect.bottom + 4 + height > window.innerHeight ? Math.max(8, rect.top - height - 4) : rect.bottom + 4;
    this.pos.set({ top, left: Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8)) });
    this.open.set(true);
  }

  protected pick(key: string): void {
    this.open.set(false);
    this.picked.emit(key);
  }

  @HostListener('document:keydown.escape') onEsc(): void { this.open.set(false); }
  @HostListener('window:resize') onResize(): void { this.open.set(false); }
}
