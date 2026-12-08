import { ChangeDetectionStrategy, Component, linkedSignal, input } from '@angular/core';
import { NX_UI, TabItem } from '../../../shared/ui';
import { NxSettingsArchitecture } from './settings-architecture';
import { NxSettingsDemoData } from './settings-demo-data';
import { NxSettingsGeneral } from './settings-general';
import { NxSettingsIntegrations } from './settings-integrations';
import { NxSettingsNotifications } from './settings-notifications';
import { NxSettingsSecurity } from './settings-security';

const TABS: TabItem[] = [
  { key: 'general', label: 'Général', icon: 'settings' },
  { key: 'security', label: 'Sécurité', icon: 'shield-check' },
  { key: 'notifications', label: 'Notifications', icon: 'bell' },
  { key: 'integrations', label: 'Intégrations', icon: 'plug' },
  { key: 'demo', label: 'Données de démonstration', icon: 'database' },
  { key: 'architecture', label: 'Architecture', icon: 'boxes' },
];

/** Paramètres de la plateforme Kyao Nexus. */
@Component({
  selector: 'nx-settings-page',
  imports: [...NX_UI, NxSettingsGeneral, NxSettingsSecurity, NxSettingsNotifications, NxSettingsIntegrations, NxSettingsDemoData, NxSettingsArchitecture],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page space-y-5">
      <nx-page-header eyebrow="Platform Administration" title="Paramètres de la plateforme" subtitle="Configuration globale, sécurité simulée, intégrations et données de démonstration." />
      <nx-tabs [tabs]="tabs" [(active)]="active" />
      @switch (active()) {
        @case ('security') { <nx-settings-security /> }
        @case ('notifications') { <nx-settings-notifications /> }
        @case ('integrations') { <nx-settings-integrations /> }
        @case ('demo') { <nx-settings-demo-data /> }
        @case ('architecture') { <nx-settings-architecture /> }
        @default { <nx-settings-general /> }
      }
    </div>
  `,
})
export class SettingsPage {
  /** Section initiale (`?tab=demo`). */
  readonly tab = input<string>();
  protected readonly tabs = TABS;
  protected readonly active = linkedSignal(() => { const k = this.tab(); return k && TABS.some((t) => t.key === k) ? k : 'general'; });
}
