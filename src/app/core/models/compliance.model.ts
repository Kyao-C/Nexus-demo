import { RoleKey } from './auth.model';
import { Severity } from './operations.model';

export type { Severity } from './operations.model';

export interface Procedure {
  id: string;
  tenantId: string;
  code: string;
  title: string;
  category: 'douane' | 'finance' | 'sécurité' | 'qualité' | 'ressources humaines' | 'client';
  owner: string;
  version: string;
  status: 'active' | 'draft' | 'review' | 'retired';
  reviewAt: string;
  updatedAt: string;
}

export type ValidationType = 'expense' | 'sensitive_file' | 'document' | 'operation';
export type ValidationLevelStatus = 'waiting' | 'pending' | 'approved' | 'rejected';

export interface ValidationLevel {
  level: number;
  roleKey: RoleKey;
  label: string;
  status: ValidationLevelStatus;
  userId?: string;
  at?: string;
  comment?: string;
}

export interface ValidationRequest {
  id: string;
  tenantId: string;
  type: ValidationType;
  title: string;
  description: string;
  resourceType: 'expense' | 'shipment' | 'document';
  resourceId: string;
  resourceLabel: string;
  amountXof?: number;
  requestedBy: string;
  requestedAt: string;
  levels: ValidationLevel[];
  currentLevel: number;
  status: 'pending' | 'approved' | 'rejected';
}

export interface NonConformity {
  id: string;
  tenantId: string;
  reference: string;
  title: string;
  description: string;
  severity: Severity;
  status: 'open' | 'analysis' | 'action' | 'closed';
  source: 'audit interne' | 'client' | 'douane' | 'contrôle' | 'incident';
  detectedAt: string;
  dueAt: string;
  ownerId: string;
  shipmentId?: string;
}

export interface Control {
  id: string;
  tenantId: string;
  title: string;
  frequency: 'quotidien' | 'hebdomadaire' | 'mensuel' | 'trimestriel';
  lastRunAt: string;
  nextRunAt: string;
  result: 'pass' | 'partial' | 'fail' | 'planned';
  ownerId: string;
  scope: string;
}

export interface ActionPlan {
  id: string;
  tenantId: string;
  title: string;
  nonConformityId?: string;
  ownerId: string;
  dueAt: string;
  progress: number;
  status: 'planned' | 'in_progress' | 'done' | 'late';
}

export interface Habilitation {
  id: string;
  tenantId: string;
  userId: string;
  label: string;
  issuedBy: string;
  issuedAt: string;
  expiresAt: string;
  status: 'valid' | 'expiring' | 'expired';
}

export type AuditResult = 'success' | 'denied' | 'failure';

export interface AuditEvent {
  id: string;
  /** null pour les événements de la plateforme. */
  tenantId: string | null;
  at: string;
  userId: string;
  userName: string;
  roleLabel: string;
  action: string;
  resourceType: string;
  resourceId: string;
  resourceLabel: string;
  result: AuditResult;
  context: string;
  ip: string;
}
