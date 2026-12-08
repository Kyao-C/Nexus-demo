import { ChangeDetectionStrategy, Component, inject, input, model, signal } from '@angular/core';
import { ToastService } from '../../core/services/ui.service';
import { NX_UI } from '../../shared/ui';
import { imageToDataUrl } from './mobility-utils';

/** Sélecteur de photos : vrai input fichier avec `capture` (appareil photo sur mobile), miniatures en data URL. */
@Component({
  selector: 'mob-photo-picker',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid grid-cols-3 gap-2.5">
      @for (src of photos(); track $index) {
        <div class="relative aspect-square overflow-hidden rounded-2xl border border-line bg-surface-2">
          <img [src]="src" alt="Photo {{ $index + 1 }}" class="size-full object-cover" />
          <button type="button" class="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-black/60 text-white active:scale-90" aria-label="Retirer la photo" (click)="remove($index)">
            <nx-icon name="x" [size]="14" />
          </button>
        </div>
      }
      @if (photos().length < max()) {
        <label class="relative grid aspect-square cursor-pointer place-items-center rounded-2xl border-2 border-dashed border-line bg-surface text-brand active:scale-95" [class.opacity-60]="busy()">
          <input type="file" accept="image/*" capture="environment" multiple class="absolute inset-0 size-full cursor-pointer opacity-0" aria-label="Prendre ou choisir une photo" [disabled]="busy()" (change)="pick($event)" />
          <span class="flex flex-col items-center gap-1 text-[12px] font-semibold">
            <nx-icon [name]="busy() ? 'loader' : 'camera'" [size]="26" />
            {{ busy() ? 'Traitement…' : 'Ajouter' }}
          </span>
        </label>
      }
    </div>
  `,
})
export class MobPhotoPicker {
  private readonly toast = inject(ToastService);
  readonly photos = model<string[]>([]);
  readonly max = input(6);
  protected readonly busy = signal(false);

  protected async pick(event: Event): Promise<void> {
    const el = event.target as HTMLInputElement;
    const files = Array.from(el.files ?? []).filter((f) => f.type.startsWith('image/')).slice(0, this.max() - this.photos().length);
    el.value = '';
    if (!files.length) return;
    this.busy.set(true);
    try {
      const urls = await Promise.all(files.map((f) => imageToDataUrl(f)));
      this.photos.update((list) => [...list, ...urls]);
    } catch {
      this.toast.error('Photo illisible', 'Réessayez avec une autre image.');
    } finally {
      this.busy.set(false);
    }
  }

  protected remove(index: number): void {
    this.photos.update((list) => list.filter((_, i) => i !== index));
  }
}
