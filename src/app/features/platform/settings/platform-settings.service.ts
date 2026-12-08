import { Injectable, effect, inject, signal } from '@angular/core';
import { PlatformService } from '../../../core/services/platform.service';
import { ToastService } from '../../../core/services/ui.service';

export interface GeneralSettings { platformName: string; supportEmail: string; defaultLanguage: 'fr' | 'en'; trialDays: number }
export interface SecuritySettings { mfaRequired: boolean; sessionTimeoutMin: number; passwordMinLength: number; ipAllowlist: boolean; auditRetentionDays: number }
export interface NotificationPrefs { newTenant: boolean; tenantSuspended: boolean; planChange: boolean; licenseLimit: boolean; weeklyDigest: boolean }
export interface Integration { key: string; name: string; description: string; icon: string; connected: boolean }

export interface PlatformSettings {
  general: GeneralSettings;
  security: SecuritySettings;
  notifications: NotificationPrefs;
  integrations: Integration[];
}

const STORAGE_KEY = 'kyao-nexus.platform-settings';

const DEFAULTS: PlatformSettings = {
  general: { platformName: 'Kyao Nexus', supportEmail: 'support@kyao-consulting.com', defaultLanguage: 'fr', trialDays: 30 },
  security: { mfaRequired: true, sessionTimeoutMin: 30, passwordMinLength: 12, ipAllowlist: false, auditRetentionDays: 365 },
  notifications: { newTenant: true, tenantSuspended: true, planChange: true, licenseLimit: true, weeklyDigest: false },
  integrations: [
    { key: 'keycloak', name: 'Keycloak (SSO)', description: 'Fournisseur d’identité OpenID Connect pour l’authentification.', icon: 'key', connected: false },
    { key: 'mobile-money', name: 'Mobile Money', description: 'Encaissement des factures via Orange Money, MTN MoMo et Wave.', icon: 'smartphone', connected: true },
    { key: 'sydonia', name: 'SYDONIA / guichet unique', description: 'Échange de déclarations douanières avec les administrations.', icon: 'landmark', connected: false },
    { key: 'smtp', name: 'Messagerie transactionnelle', description: 'Envoi des invitations, relances et notifications par email.', icon: 'mail', connected: true },
    { key: 'sms', name: 'Passerelle SMS', description: 'Alertes de livraison et notifications aux clients finaux.', icon: 'message-square', connected: false },
  ],
};

/**
 * Paramètres de la plateforme (simulés) : persistés dans le navigateur uniquement.
 * À remplacer par une API d'administration sécurisée côté serveur.
 */
@Injectable({ providedIn: 'root' })
export class PlatformSettingsService {
  private readonly platform = inject(PlatformService);
  private readonly toast = inject(ToastService);

  readonly settings = signal<PlatformSettings>(this.read());

  constructor() {
    effect(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings())); } catch { /* stockage indisponible */ }
    });
  }

  saveGeneral(general: GeneralSettings): void { this.commit({ general }, 'les paramètres généraux'); }
  saveSecurity(security: SecuritySettings): void { this.commit({ security }, 'les paramètres de sécurité'); }
  saveNotifications(notifications: NotificationPrefs): void { this.commit({ notifications }, 'les préférences de notification'); }

  toggleIntegration(key: string): void {
    const list = this.settings().integrations.map((i) => (i.key === key ? { ...i, connected: !i.connected } : i));
    const item = list.find((i) => i.key === key);
    this.settings.update((s) => ({ ...s, integrations: list }));
    if (!item) return;
    this.platform.logPlatformAction(`a ${item.connected ? 'activé' : 'désactivé'} l’intégration ${item.name} (simulée)`);
    this.toast.success(`${item.name} ${item.connected ? 'connecté' : 'déconnecté'}`, 'Intégration simulée : aucun service externe n’est appelé.');
  }

  private commit(patch: Partial<PlatformSettings>, label: string): void {
    this.settings.update((s) => ({ ...s, ...patch }));
    this.platform.logPlatformAction(`a modifié ${label}`);
    this.toast.success('Paramètres enregistrés', 'Simulation : appliqués à ce navigateur uniquement.');
  }

  private read(): PlatformSettings {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<PlatformSettings> | null;
      if (raw) {
        return {
          general: { ...DEFAULTS.general, ...raw.general }, security: { ...DEFAULTS.security, ...raw.security },
          notifications: { ...DEFAULTS.notifications, ...raw.notifications },
          integrations: DEFAULTS.integrations.map((d) => ({ ...d, connected: raw.integrations?.find((i) => i.key === d.key)?.connected ?? d.connected })),
        };
      }
    } catch { /* données corrompues : valeurs par défaut */ }
    return structuredClone(DEFAULTS);
  }
}
