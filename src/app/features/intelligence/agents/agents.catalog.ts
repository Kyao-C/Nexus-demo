import { AgentKey } from '../../../core/models/ai.model';
import { Tone } from '../../../shared/ui';

export interface AgentDef {
  key: AgentKey;
  name: string;
  icon: string;
  tone: Tone;
  description: string;
  capabilities: string[];
  /** Données consultées par l'agent (affichées pour la transparence). */
  sources: string[];
  /** Tâche déclenchée par « Lancer une exécution ». */
  task: string;
}

export const AGENTS: AgentDef[] = [
  {
    key: 'transit', name: 'Transit Assistant', icon: 'route', tone: 'info', task: 'Analyse des dossiers à risque de retard',
    description: 'Surveille les dossiers de transit, anticipe les retards et propose la prochaine action à chaque responsable.',
    capabilities: ['Détection des risques de retard', 'Suggestion de la prochaine étape', 'Alertes aux responsables de dossier', 'Relance des pièces manquantes'],
    sources: ['Dossiers de transit', 'Timeline opérationnelle', 'Documents'],
  },
  {
    key: 'document', name: 'Document AI', icon: 'scan-text', tone: 'cyan', task: 'Contrôle documentaire du portefeuille',
    description: 'Lit les documents (factures, connaissements, colisages, déclarations), extrait les champs et détecte les incohérences.',
    capabilities: ['Reconnaissance du type de document', 'Extraction des champs clés', 'Rapprochement entre documents', 'Détection d’incohérences'],
    sources: ['Documents', 'Dossiers de transit'],
  },
  {
    key: 'customer', name: 'Customer Assistant', icon: 'headset', tone: 'success', task: 'Préparation des messages de suivi client',
    description: 'Prépare les messages de suivi, résume les réclamations et facilite la relation avec les clients du portail.',
    capabilities: ['Rédaction de messages de suivi', 'Résumé des réclamations', 'Priorisation des demandes clients', 'Notifications du portail'],
    sources: ['Clients', 'Réclamations', 'Suivi des expéditions'],
  },
  {
    key: 'finance', name: 'Finance Assistant', icon: 'wallet', tone: 'warning', task: 'Analyse des créances et des dépenses',
    description: 'Contrôle les dépenses, suit les créances clients et signale les écarts de facturation.',
    capabilities: ['Détection de dépenses inhabituelles', 'Suivi des factures impayées', 'Dossiers livrés non facturés', 'Prévision d’encaissement'],
    sources: ['Dépenses', 'Factures', 'Paiements'],
  },
  {
    key: 'commercial', name: 'Commercial Assistant', icon: 'handshake', tone: 'violet', task: 'Qualification du portefeuille commercial',
    description: 'Qualifie les demandes de devis, repère les clients inactifs et suggère les relances commerciales.',
    capabilities: ['Priorisation des devis', 'Détection des clients inactifs', 'Suggestion de relances', 'Suivi du taux de conversion'],
    sources: ['Devis', 'Clients', 'Historique des dossiers'],
  },
  {
    key: 'management', name: 'Management Assistant', icon: 'chart-column', tone: 'danger', task: 'Synthèse de direction',
    description: 'Consolide les indicateurs de l’entreprise et rédige une synthèse hebdomadaire à destination de la direction.',
    capabilities: ['Synthèse hebdomadaire', 'Alertes de performance', 'Santé globale de l’activité', 'Points d’attention pour la direction'],
    sources: ['Tous les modules', 'Insights IA', 'Validations de conformité'],
  },
];

export const AGENT_BY_KEY: Record<AgentKey, AgentDef> = Object.fromEntries(AGENTS.map((a) => [a.key, a])) as Record<AgentKey, AgentDef>;
