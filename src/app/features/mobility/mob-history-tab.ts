import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { NX_UI } from '../../shared/ui';
import { INTERVENTION_ICON, INTERVENTION_LABEL, MobilityService } from './mobility.service';
import { MobHeader } from './mob-header';

/** Historique des interventions de l'agent, avec les actions en attente de synchronisation. */
@Component({
  selector: 'mob-history-tab',
  imports: [...NX_UI, DatePipe, MobHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mob-screen">
      <mob-header title="Historique" [subtitle]="mob.history().length + ' intervention(s)'" />

      @if (mob.pending().length) {
        <section class="mx-4 mb-4 rounded-[18px] border border-warning/30 bg-warning/10 p-4">
          <div class="flex items-center justify-between gap-2">
            <p class="text-[13.5px] font-semibold text-warning"><nx-icon name="clock" [size]="15" class="mr-1 inline" />{{ mob.pending().length }} action(s) en attente</p>
            <button type="button" class="h-10 rounded-full bg-warning px-4 text-[12.5px] font-semibold text-white active:scale-95 disabled:opacity-50" [disabled]="mob.offline()" (click)="mob.sync()">Synchroniser</button>
          </div>
          <ul class="mt-2 space-y-1 text-[12.5px] text-ink">
            @for (p of mob.pending(); track p.id) { <li class="truncate">{{ p.reference }} — {{ p.label }}</li> }
          </ul>
          @if (mob.offline()) { <p class="mt-2 text-[12px] text-muted">Repassez en ligne depuis l’onglet Profil ou Missions pour synchroniser.</p> }
        </section>
      }

      <div class="px-4 pb-6">
        @if (mob.loading()) {
          @for (i of [1, 2, 3]; track i) { <nx-skeleton class="mb-3 block h-24 rounded-[18px]" /> }
        } @else {
          <ol class="relative space-y-3 border-l border-line pl-5">
            @for (iv of mob.history(); track iv.id) {
              <li class="relative">
                <span class="absolute -left-[31px] top-3 grid size-6 place-items-center rounded-full border border-line bg-surface text-brand"><nx-icon [name]="icon(iv.kind)" [size]="13" /></span>
                <article class="mob-card p-3.5">
                  <div class="flex items-center justify-between gap-2">
                    <p class="text-[13.5px] font-semibold text-ink">{{ label(iv.kind) }}</p>
                    <span class="flex-none text-[11.5px] text-faint">{{ iv.at | date: 'dd MMM, HH:mm' }}</span>
                  </div>
                  <p class="mono mt-0.5 text-[12px] font-semibold text-brand">{{ mob.reference(iv.shipmentId) }}</p>
                  <p class="mt-1 text-[12.5px] leading-snug text-muted" [class.line-clamp-3]="expanded() !== iv.id">{{ iv.note }}</p>
                  @if (iv.photos.length) {
                    <div class="mt-2.5 flex gap-2 overflow-x-auto">
                      @for (p of iv.photos; track $index) { <img [src]="p" alt="Pièce jointe" class="size-14 flex-none rounded-xl border border-line object-cover" loading="lazy" /> }
                    </div>
                  }
                  @if (iv.signatureName) { <p class="mt-2 text-[12px] text-success"><nx-icon name="pen-line" [size]="13" class="mr-1 inline" />Signé par {{ iv.signatureName }}</p> }
                  @if (iv.note.length > 110) {
                    <button type="button" class="mt-1 h-9 text-[12px] font-semibold text-brand" (click)="expanded.set(expanded() === iv.id ? null : iv.id)">{{ expanded() === iv.id ? 'Réduire' : 'Voir plus' }}</button>
                  }
                </article>
              </li>
            } @empty {
              <li class="-ml-5"><nx-empty icon="history" title="Aucune intervention" text="Vos mises à jour de statut, photos, incidents et preuves de livraison apparaîtront ici." /></li>
            }
          </ol>
        }
      </div>
    </div>
  `,
})
export class MobHistoryTab {
  protected readonly mob = inject(MobilityService);
  protected readonly expanded = signal<string | null>(null);
  protected icon(kind: keyof typeof INTERVENTION_ICON): string { return INTERVENTION_ICON[kind]; }
  protected label(kind: keyof typeof INTERVENTION_LABEL): string { return INTERVENTION_LABEL[kind]; }
}
