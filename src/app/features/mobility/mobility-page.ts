import { ChangeDetectionStrategy, Component, ViewEncapsulation, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { NX_UI } from '../../shared/ui';
import { MobDeliveryProof } from './mob-delivery-proof';
import { MobHistoryTab } from './mob-history-tab';
import { MobIncidentsTab } from './mob-incidents-tab';
import { MobMissions } from './mob-missions';
import { MobOperationDetail } from './mob-operation-detail';
import { MobPhotoTab } from './mob-photo-tab';
import { MobProfileTab } from './mob-profile-tab';
import { MobStatusSheet } from './mob-status-sheet';
import { MobTab, MobilityService } from './mobility.service';

/** Conteneur Nexus Mobility : cadre de téléphone sur desktop, plein écran sur mobile, navigation interne par signaux. */
@Component({
  selector: 'nx-mobility-page',
  imports: [...NX_UI, DatePipe, MobMissions, MobOperationDetail, MobStatusSheet, MobDeliveryProof, MobPhotoTab, MobIncidentsTab, MobHistoryTab, MobProfileTab],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styleUrl: './mobility.scss',
  template: `
    <div class="mob-root flex flex-col items-center md:px-6 md:py-6">
      <div class="mb-4 hidden items-center gap-2.5 rounded-full border border-line bg-surface px-4 py-2 text-[13px] font-medium text-muted shadow-card md:flex">
        <nx-icon name="smartphone" [size]="16" class="text-brand" />
        Simulation de l’application mobile — Nexus Mobility
      </div>

      <div class="relative flex h-[calc(100dvh-9rem)] min-h-[560px] w-full flex-col overflow-hidden bg-bg md:h-[780px] md:max-h-[calc(100dvh-8rem)] md:w-[390px] md:rounded-[44px] md:border-[10px] md:border-navy md:shadow-pop">
        <div class="hidden h-7 flex-none items-center justify-between bg-bg px-7 pt-1 text-[12px] font-semibold text-ink md:flex">
          <span>{{ clock | date: 'HH:mm' }}</span>
          <span class="absolute left-1/2 top-1.5 h-5 w-24 -translate-x-1/2 rounded-full bg-navy"></span>
          <span class="flex items-center gap-1.5"><nx-icon [name]="mob.offline() ? 'unlink2' : 'plug'" [size]="13" />{{ mob.offline() ? 'Hors-ligne' : 'Connecté' }}</span>
        </div>

        <div class="mob-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
          @switch (mob.tab()) {
            @case ('missions') {
              @if (mob.selectedId()) {
                @switch (mob.sheet()) {
                  @case ('status') { <mob-status-sheet /> }
                  @case ('proof') { <mob-delivery-proof /> }
                  @default { <mob-operation-detail /> }
                }
              } @else { <mob-missions /> }
            }
            @case ('photo') { <mob-photo-tab /> }
            @case ('incidents') { <mob-incidents-tab /> }
            @case ('history') { <mob-history-tab /> }
            @case ('profile') { <mob-profile-tab /> }
          }
        </div>

        <nav class="grid flex-none grid-cols-5 border-t border-line bg-surface pb-1 pt-1" aria-label="Navigation Nexus Mobility">
          @for (t of tabs; track t.key) {
            <button type="button" class="relative flex min-h-[58px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold active:scale-95"
              [class]="mob.tab() === t.key ? 'text-brand' : 'text-muted'" [attr.aria-current]="mob.tab() === t.key ? 'page' : null" (click)="mob.go(t.key)">
              <nx-icon [name]="t.icon" [size]="23" />
              {{ t.label }}
              @if (badge(t.key); as n) { <span class="absolute right-[22%] top-1.5 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-white">{{ n }}</span> }
            </button>
          }
        </nav>
      </div>
    </div>
  `,
})
export class MobilityPage {
  protected readonly mob = inject(MobilityService);
  protected readonly clock = new Date();

  protected readonly tabs: { key: MobTab; label: string; icon: string }[] = [
    { key: 'missions', label: 'Missions', icon: 'truck' },
    { key: 'photo', label: 'Photo', icon: 'camera' },
    { key: 'incidents', label: 'Incidents', icon: 'triangle-alert' },
    { key: 'history', label: 'Historique', icon: 'history' },
    { key: 'profile', label: 'Profil', icon: 'user' },
  ];

  protected badge(key: MobTab): number { return key === 'history' ? this.mob.pending().length : 0; }
}
