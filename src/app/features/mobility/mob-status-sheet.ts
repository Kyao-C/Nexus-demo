import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ShipmentStatus } from '../../core/models/operations.model';
import { ConfirmService } from '../../core/services/ui.service';
import { NX_UI } from '../../shared/ui';
import { MobilityService } from './mobility.service';
import { MobHeader } from './mob-header';

interface StatusAction { status: ShipmentStatus; label: string; hint: string; icon: string }

const ACTIONS: StatusAction[] = [
  { status: 'in_transit', label: 'En route', hint: 'Le véhicule a pris la route', icon: 'truck' },
  { status: 'arrived', label: 'Arrivé à destination', hint: 'Sur site, en attente de traitement', icon: 'map-pin' },
  { status: 'customs', label: 'En douane', hint: 'Formalités douanières en cours', icon: 'landmark' },
  { status: 'released', label: 'Mainlevée obtenue', hint: 'Marchandise libérée par la douane', icon: 'badge-check' },
  { status: 'unloading', label: 'Déchargement', hint: 'Déchargement démarré', icon: 'package' },
  { status: 'on_hold', label: 'Mettre en attente', hint: 'Blocage ou attente d’instructions', icon: 'pause' },
];

/** Mise à jour du statut : gros boutons + note, via OperationsService.changeStatus. */
@Component({
  selector: 'mob-status-sheet',
  imports: [...NX_UI, MobHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (s(); as s) {
      <div class="mob-screen">
        <mob-header title="Mettre à jour le statut" [subtitle]="s.reference" [backable]="true" (back)="mob.back()" />
        <div class="space-y-3 px-4 pb-6">
          <p class="text-[13px] text-muted">Statut actuel : <nx-status kind="shipment" [value]="s.status" /></p>

          <div class="space-y-2.5">
            @for (a of actions; track a.status) {
              <button type="button" class="mob-card mob-card-press flex w-full items-center gap-3.5 p-3.5 text-left"
                [class.!border-brand]="chosen() === a.status" [class.!bg-brand-soft]="chosen() === a.status"
                [disabled]="a.status === s.status" [class.opacity-50]="a.status === s.status" (click)="chosen.set(a.status)">
                <span class="grid size-11 flex-none place-items-center rounded-2xl bg-surface-2 text-brand"><nx-icon [name]="a.icon" [size]="22" /></span>
                <span class="min-w-0 flex-1">
                  <span class="block text-[15px] font-semibold text-ink">{{ a.label }}</span>
                  <span class="block truncate text-[12.5px] text-muted">{{ a.status === s.status ? 'Statut actuel' : a.hint }}</span>
                </span>
                @if (chosen() === a.status) { <nx-icon name="circle-check" [size]="22" class="flex-none text-brand" /> }
              </button>
            }
          </div>

          <div>
            <label class="mob-label" for="mob-status-note">Note (facultatif)</label>
            <textarea id="mob-status-note" class="mob-field" placeholder="Ex. : arrivé au poste frontière de Pogo, contrôle en cours" [value]="note()" (input)="note.set($any($event.target).value)"></textarea>
          </div>

          <button type="button" class="mob-btn mob-btn-primary" [disabled]="!chosen()" (click)="submit()"><nx-icon name="check" [size]="18" />Valider la mise à jour</button>
          <button type="button" class="mob-btn mob-btn-soft" (click)="mob.sheet.set('proof')"><nx-icon name="package-check" [size]="18" />Livrer avec preuve signée</button>
        </div>
      </div>
    }
  `,
})
export class MobStatusSheet {
  protected readonly mob = inject(MobilityService);
  private readonly confirm = inject(ConfirmService);
  protected readonly s = this.mob.selected;
  protected readonly actions = ACTIONS;
  protected readonly chosen = signal<ShipmentStatus | null>(null);
  protected readonly note = signal('');

  protected async submit(): Promise<void> {
    const s = this.s();
    const status = this.chosen();
    if (!s || !status) return;
    if (status === 'on_hold') {
      const ok = await this.confirm.ask({ title: 'Mettre le dossier en attente ?', message: `Le dossier ${s.reference} sera signalé comme bloqué au bureau et au client.`, confirmLabel: 'Mettre en attente', tone: 'danger' });
      if (!ok) return;
    }
    this.mob.updateStatus(s.id, status, this.note());
    this.mob.sheet.set(null);
  }
}
