import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MODE_LABEL, Shipment } from '../../core/models/operations.model';
import { OperationsService } from '../../core/services/operations.service';
import { NX_UI } from '../../shared/ui';
import { MissionFilter, MobilityService } from './mobility.service';
import { MobHeader } from './mob-header';

const MODE_ICON: Record<string, string> = { road: 'truck', sea: 'ship', air: 'plane', rail: 'train' };

/** Liste des dossiers affectés avec recherche, filtres rapides et bascule hors-ligne. */
@Component({
  selector: 'mob-missions',
  imports: [...NX_UI, DatePipe, FormsModule, MobHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mob-screen">
      <mob-header title="Mes missions" [subtitle]="mob.userName() + ' · ' + mob.counts().all + ' dossier(s)'">
        <button type="button" class="flex h-11 items-center gap-2 rounded-full border px-3.5 text-[12.5px] font-semibold active:scale-95"
          [class]="mob.offline() ? 'border-warning/40 bg-warning/10 text-warning' : 'border-line bg-surface text-muted'"
          [attr.aria-pressed]="mob.offline()" (click)="mob.setOffline(!mob.offline())">
          <nx-icon [name]="mob.offline() ? 'unlink2' : 'plug'" [size]="16" />{{ mob.offline() ? 'Hors-ligne' : 'En ligne' }}
        </button>
      </mob-header>

      @if (mob.offline()) {
        <div class="mx-4 mb-3 flex items-start gap-2.5 rounded-2xl bg-warning/10 px-3.5 py-3 text-[12.5px] text-warning">
          <nx-icon name="triangle-alert" [size]="16" class="mt-0.5" />
          <span>Mode hors-ligne simulé : vos actions sont mises en file d’attente{{ mob.pending().length ? ' (' + mob.pending().length + ' en attente)' : '' }}.</span>
        </div>
      }

      <div class="px-4">
        <div class="relative">
          <nx-icon name="search" [size]="18" class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
          <input type="search" class="mob-field pl-10" placeholder="Référence, client, marchandise…" aria-label="Rechercher une mission" [ngModel]="mob.search()" (ngModelChange)="mob.search.set($event)" />
        </div>
      </div>

      <div class="mob-scroll flex gap-2 overflow-x-auto px-4 py-3">
        @for (f of filters; track f.key) {
          <button type="button" class="mob-chip" [class.active]="mob.filter() === f.key" (click)="mob.filter.set(f.key)">
            {{ f.label }}<span class="text-[11px] opacity-70">{{ mob.counts()[f.key] }}</span>
          </button>
        }
      </div>

      @if (mob.usingFallback() && !mob.loading() && mob.missions().length) {
        <p class="mx-4 mb-3 rounded-2xl bg-brand-soft px-3.5 py-2.5 text-[12.5px] text-brand">Aucun dossier ne vous est affecté : affichage des opérations routières actives du tenant (démonstration).</p>
      }

      <div class="space-y-3 px-4 pb-6">
        @if (mob.loading()) {
          @for (i of [1, 2, 3]; track i) { <nx-skeleton class="block h-[116px] rounded-[18px]" /> }
        } @else {
          @for (s of mob.filtered(); track s.id) {
            <button type="button" class="mob-card mob-card-press block w-full p-4 text-left" (click)="mob.open(s.id)">
              <div class="flex items-center justify-between gap-2">
                <span class="mono text-[13px] font-bold text-ink">{{ s.reference }}</span>
                <nx-status kind="shipment" [value]="s.status" [late]="ops.isLate(s)" />
              </div>
              <p class="mt-1 truncate text-[13px] text-muted">{{ ops.clientName(s.clientId) }} · {{ s.goods }}</p>
              <div class="mt-3 flex items-center gap-2 text-[13.5px] font-semibold text-ink">
                <nx-icon [name]="modeIcon(s)" [size]="16" class="text-brand" />
                <span class="truncate">{{ s.origin.city }}</span><nx-icon name="arrow-right" [size]="14" class="flex-none text-faint" /><span class="truncate">{{ s.destination.city }}</span>
              </div>
              <div class="mt-3 flex items-center justify-between text-[12px] text-muted">
                <span [class.text-danger]="ops.isLate(s)" [class.font-semibold]="ops.isLate(s)"><nx-icon name="calendar-clock" [size]="13" class="mr-1 inline" />Échéance {{ s.dueAt | date: 'dd MMM' }}{{ ops.isLate(s) ? ' · ' + ops.daysLate(s) + ' j de retard' : '' }}</span>
                <span>{{ modeLabel(s) }}</span>
              </div>
            </button>
          } @empty {
            <nx-empty icon="package-search" title="Aucune mission" [text]="mob.search() || mob.filter() !== 'all' ? 'Aucun dossier ne correspond à votre recherche.' : 'Aucun dossier ne vous est affecté pour le moment.'">
              @if (mob.search() || mob.filter() !== 'all') { <button type="button" class="mob-btn mob-btn-soft" (click)="reset()">Réinitialiser les filtres</button> }
            </nx-empty>
          }
        }
      </div>
    </div>
  `,
})
export class MobMissions {
  protected readonly mob = inject(MobilityService);
  protected readonly ops = inject(OperationsService);

  protected readonly filters: { key: MissionFilter; label: string }[] = [
    { key: 'all', label: 'Tous' }, { key: 'late', label: 'En retard' }, { key: 'transit', label: 'En route' },
    { key: 'customs', label: 'Douane' }, { key: 'delivery', label: 'À livrer' },
  ];

  protected modeIcon(s: Shipment): string { return MODE_ICON[s.mode] ?? 'truck'; }
  protected modeLabel(s: Shipment): string { return MODE_LABEL[s.mode]; }

  protected reset(): void {
    this.mob.search.set('');
    this.mob.filter.set('all');
  }
}
