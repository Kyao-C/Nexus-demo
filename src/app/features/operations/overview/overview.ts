import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { OperationsService } from '../../../core/services/operations.service';
import { NX_UI } from '../../../shared/ui';
import { ActionList } from './action-list';
import { OverviewKpis } from './overview-kpis';
import { AgencyCard, EvolutionCard, StatusSplitCard, TypeSplitCard, VolumeCard } from './overview-charts';

/** Vue d'ensemble de Nexus Operations (`/app/operations`). */
@Component({
  selector: 'nx-operations-overview',
  imports: [...NX_UI, RouterLink, OverviewKpis, EvolutionCard, TypeSplitCard, StatusSplitCard, VolumeCard, AgencyCard, ActionList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <nx-page-header eyebrow="Nexus Operations" title="Vue d’ensemble" subtitle="Pilotage en temps réel des dossiers de transit, des expéditions et de l’activité de vos agences.">
        <a routerLink="/app/operations/shipments" class="btn btn-secondary"><nx-icon name="list" [size]="16" />Tous les dossiers</a>
        @if (canWrite()) { <a routerLink="/app/operations/shipments/new" class="btn btn-primary"><nx-icon name="plus" [size]="16" />Nouveau dossier</a> }
      </nx-page-header>

      @if (ops.loading()) {
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><nx-skeleton variant="cards" [count]="8" /></div>
        <div class="mt-4 grid gap-4 xl:grid-cols-3"><div class="xl:col-span-2"><nx-skeleton variant="block" [height]="320" /></div><nx-skeleton variant="block" [height]="320" /></div>
      } @else {
        <div class="animate-rise space-y-4">
          <nx-overview-kpis />
          <div class="grid gap-4 xl:grid-cols-3">
            <nx-evolution-card class="xl:col-span-2" />
            <nx-type-split-card />
          </div>
          <div class="grid gap-4 xl:grid-cols-3">
            <nx-volume-card class="xl:col-span-2" />
            <nx-status-split-card />
          </div>
          <div class="grid gap-4 xl:grid-cols-3">
            <nx-agency-card />
            <nx-action-list class="xl:col-span-2" />
          </div>
        </div>
      }
    </div>
  `,
})
export class OperationsOverview {
  protected readonly ops = inject(OperationsService);
  private readonly auth = inject(AuthService);
  protected readonly canWrite = computed(() => this.auth.can('operations:write'));
}
