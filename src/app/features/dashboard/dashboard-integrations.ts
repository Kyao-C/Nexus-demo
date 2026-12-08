import { ModuleKey, Permission } from '../../core/models/auth.model';

/* Catalogue des intégrations affichées dans le tableau de bord.
   Les connecteurs sont SIMULÉS : aucun appel réseau n'est effectué, les états sont déterministes par tenant. */

export type IntegrationStatus = 'operational' | 'degraded' | 'down';

export interface IntegrationDef {
  key: string;
  name: string;
  description: string;
  icon: string;
  module?: ModuleKey;
  permission?: Permission;
}

export interface IntegrationHealth {
  status: IntegrationStatus;
  latencyMs: number;
  availability: number;
  lastSyncAt: string;
  tested: boolean;
}

export type IntegrationState = IntegrationDef & IntegrationHealth;

export const INTEGRATIONS: IntegrationDef[] = [
  { key: 'customs', name: 'Guichet douanier', description: 'Dépôt et suivi des déclarations en douane.', icon: 'landmark', module: 'operations' },
  { key: 'carriers', name: 'Armateurs & compagnies', description: 'Suivi des conteneurs, vols et ETA des transporteurs.', icon: 'globe', module: 'operations' },
  { key: 'bank', name: 'Banque & paiements', description: 'Rapprochement des encaissements et virements fournisseurs.', icon: 'banknote', module: 'operations', permission: 'finance:read' },
  { key: 'einvoice', name: 'Facturation électronique', description: 'Transmission des factures aux administrations fiscales.', icon: 'file-text', module: 'operations', permission: 'finance:read' },
  { key: 'api', name: 'API & webhooks', description: 'Connexion aux ERP et outils tiers du client.', icon: 'code' },
];

export const STATUS_LABEL_INTEGRATION: Record<IntegrationStatus, string> = { operational: 'Opérationnel', degraded: 'Dégradé', down: 'Indisponible' };

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

/** Santé simulée d'un connecteur : stable pour un tenant donné, rafraîchie après un test manuel. */
export function simulateHealth(tenantId: string, key: string, test?: { at: string; ok: boolean }): IntegrationHealth {
  const h = hash(`${tenantId}|${key}`);
  const degraded = tenantId === 'sfs' && key === 'einvoice';
  const status: IntegrationStatus = degraded && !test ? 'degraded' : 'operational';
  const base = 90 + (h % 160);
  return {
    status,
    latencyMs: status === 'degraded' ? base * 4 : base,
    availability: status === 'degraded' ? 97.2 : Math.round((99.2 + (h % 8) / 10) * 10) / 10,
    lastSyncAt: test?.at ?? new Date(Date.now() - (2 + (h % 40)) * 60_000).toISOString(),
    tested: !!test,
  };
}
