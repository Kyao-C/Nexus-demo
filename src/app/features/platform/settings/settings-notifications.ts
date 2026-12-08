import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { NX_UI } from '../../../shared/ui';
import { NxSettingToggle } from './setting-toggle';
import { NotificationPrefs, PlatformSettingsService } from './platform-settings.service';

const ITEMS: { key: keyof NotificationPrefs; label: string; description: string }[] = [
  { key: 'newTenant', label: 'Nouvelle entreprise créée', description: 'Être alerté à la création ou à l’inscription d’une entreprise cliente.' },
  { key: 'tenantSuspended', label: 'Suspension ou réactivation', description: 'Notifier les administrateurs Kyao lors d’un changement de statut.' },
  { key: 'planChange', label: 'Changement de plan', description: 'Suivre les montées et descentes en gamme des abonnements.' },
  { key: 'licenseLimit', label: 'Limite de licences atteinte', description: 'Alerter lorsqu’une entreprise dépasse 90 % de ses licences.' },
  { key: 'weeklyDigest', label: 'Synthèse hebdomadaire', description: 'Recevoir chaque lundi un résumé de l’activité du réseau.' },
];

/** Préférences de notification des administrateurs de la plateforme. */
@Component({
  selector: 'nx-settings-notifications',
  imports: [NxSettingToggle, ...NX_UI],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card card-pad">
      <div><h2 class="card-title">Notifications</h2><p class="card-sub">Alertes envoyées aux administrateurs de la plateforme.</p></div>
      <div class="mt-2 divide-y divide-line">
        @for (i of items; track i.key) { <nx-setting-toggle [label]="i.label" [description]="i.description" [checked]="draft()[i.key]" (toggled)="set(i.key, $event)" /> }
      </div>
      <div class="mt-4 flex flex-wrap items-center justify-end gap-2">
        @if (dirty()) { <span class="mr-auto text-[13px] text-warning">Modifications non enregistrées</span> }
        <button type="button" class="btn btn-secondary" [disabled]="!dirty()" (click)="reset()"><nx-icon name="rotate-ccw" [size]="15" />Annuler</button>
        <button type="button" class="btn btn-primary" [disabled]="!dirty()" (click)="save()"><nx-icon name="save" [size]="15" />Enregistrer</button>
      </div>
    </section>
  `,
})
export class NxSettingsNotifications {
  private readonly store = inject(PlatformSettingsService);
  protected readonly items = ITEMS;
  protected readonly draft = linkedSignal<NotificationPrefs>(() => this.store.settings().notifications);
  protected readonly dirty = computed(() => JSON.stringify(this.draft()) !== JSON.stringify(this.store.settings().notifications));

  protected set(key: keyof NotificationPrefs, value: boolean): void { this.draft.update((d) => ({ ...d, [key]: value })); }
  protected reset(): void { this.draft.set(this.store.settings().notifications); }
  protected save(): void { this.store.saveNotifications(this.draft()); }
}
