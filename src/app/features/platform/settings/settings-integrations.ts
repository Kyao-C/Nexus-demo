import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NX_UI } from '../../../shared/ui';
import { PlatformSettingsService } from './platform-settings.service';

/** Intégrations tierces : toutes factices (étiquetées « simulé »), aucun appel externe n'est réalisé. */
@Component({
  selector: 'nx-settings-integrations',
  imports: [...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div><h2 class="card-title">Intégrations</h2><p class="card-sub">Connecteurs disponibles dans la version commerciale.</p></div>
        <nx-badge tone="warning">Simulé</nx-badge>
      </div>
      <ul class="mt-4 grid gap-3 md:grid-cols-2">
        @for (i of store.settings().integrations; track i.key) {
          <li class="flex items-start gap-3 rounded-xl border border-line p-4">
            <nx-tone-icon [icon]="i.icon" [tone]="i.connected ? 'success' : 'neutral'" [size]="40" />
            <div class="min-w-0 flex-1">
              <p class="flex flex-wrap items-center gap-2 text-[14px] font-semibold text-ink">{{ i.name }}<nx-badge [tone]="i.connected ? 'success' : 'neutral'">{{ i.connected ? 'Connecté' : 'Non connecté' }}</nx-badge></p>
              <p class="mt-0.5 text-xs text-muted">{{ i.description }}</p>
              <button type="button" class="btn btn-sm mt-3" [class]="i.connected ? 'btn-ghost' : 'btn-secondary'" (click)="store.toggleIntegration(i.key)">{{ i.connected ? 'Déconnecter' : 'Connecter (simulation)' }}</button>
            </div>
          </li>
        }
      </ul>
    </section>
  `,
})
export class NxSettingsIntegrations {
  protected readonly store = inject(PlatformSettingsService);
}
