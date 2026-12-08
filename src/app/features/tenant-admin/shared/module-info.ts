import { ModuleKey } from '../../../core/models/auth.model';

/** Métadonnées d'affichage (icône, description) des modules Nexus. */
export const MODULE_INFO: Record<ModuleKey, { icon: string; description: string; tagline: string }> = {
  operations: {
    icon: 'package', tagline: 'Socle métier',
    description: 'Dossiers de transit, importations, exportations, transport, documents, dépenses et facturation.',
  },
  customer: {
    icon: 'users', tagline: 'Portail client',
    description: 'Portail client externe : suivi des expéditions, documents, factures, devis et réclamations.',
  },
  intelligence: {
    icon: 'sparkles', tagline: 'Agents IA (simulés)',
    description: 'Assistant conversationnel, Document Intelligence, catalogue d’agents et insights prédictifs.',
  },
  compliance: {
    icon: 'shield-check', tagline: 'Contrôle interne',
    description: 'Procédures, workflows de validation, non-conformités, plans d’action et journal d’audit.',
  },
  performance: {
    icon: 'chart-column', tagline: 'Pilotage direction',
    description: 'Indicateurs de direction : chiffre d’affaires, marges, délais, productivité et créances.',
  },
  mobility: {
    icon: 'smartphone', tagline: 'Terrain',
    description: 'Interface mobile pour les agents terrain : statuts, photos, incidents et preuves de livraison.',
  },
};

export const ALL_MODULES: ModuleKey[] = ['operations', 'customer', 'intelligence', 'compliance', 'performance', 'mobility'];
