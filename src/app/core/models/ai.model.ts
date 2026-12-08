import { Severity } from './operations.model';

export type AgentKey = 'transit' | 'document' | 'customer' | 'finance' | 'commercial' | 'management';

export interface AgentRun {
  id: string;
  tenantId: string;
  agentKey: AgentKey;
  at: string;
  task: string;
  outcome: string;
  durationMs: number;
  status: 'success' | 'warning' | 'failed';
}

export type InsightType = 'delay_risk' | 'doc_anomaly' | 'unusual_expense' | 'optimization' | 'alert';

export interface AiInsight {
  id: string;
  type: InsightType;
  severity: Severity;
  title: string;
  detail: string;
  shipmentId?: string;
  link?: string;
  createdAt: string;
}
