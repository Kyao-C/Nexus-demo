import { Place } from '../../../core/models/operations.model';
import { IntelDocKind, ShipmentMapKey, Truth } from './document-catalog';

export interface ExtractedField {
  key: string;
  label: string;
  format: 'text' | 'number' | 'date';
  required: boolean;
  unit?: string;
  shipmentKey?: ShipmentMapKey;
  value: string;
  /** Confiance d'extraction simulée, entre 0 et 1. */
  confidence: number;
}

export interface DocIssue {
  id: string;
  severity: 'danger' | 'warning' | 'info';
  title: string;
  detail: string;
  fieldKey?: string;
}

export type AnalysisStatus = 'review' | 'validated' | 'rejected';
export type ProposalMode = 'create' | 'update';

export interface DocAnalysis {
  id: string;
  fileName: string;
  sizeKb: number;
  at: string;
  kind: IntelDocKind;
  kindConfidence: number;
  kindSource: string;
  fields: ExtractedField[];
  /** Remarques de classification (nom de fichier ambigu, type indiqué…). */
  notes: string[];
  suggestedMode: ProposalMode;
  matchedShipmentId?: string;
  matchScore: number;
  suggestedClientId?: string;
  truth: Truth;
  status: AnalysisStatus;
  outcome?: { label: string; shipmentId?: string; at: string };
}

/** Décision de l'utilisateur lors de la validation humaine. */
export interface ValidationPayload {
  values: Record<string, string>;
  mode: ProposalMode;
  shipmentId?: string;
  clientId?: string;
  /** Clés d'attributs du dossier à mettre à jour (mode « update »). */
  applyKeys: string[];
}

export interface AnalysisProgress { fileName: string; step: number; total: number; label: string }

export const ANALYSIS_STEPS = [
  'Réception du document',
  'Lecture du contenu (OCR simulé)',
  'Classification du type de document',
  'Extraction des champs',
  'Contrôles de cohérence avec les dossiers',
  'Préparation de la proposition',
] as const;

export type PlaceLookup = (text: string) => Place | undefined;
