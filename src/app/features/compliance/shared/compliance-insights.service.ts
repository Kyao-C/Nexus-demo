import { Injectable, computed, inject } from '@angular/core';
import { ComplianceService } from '../../../core/services/compliance.service';
import { OperationsService } from '../../../core/services/operations.service';
import { Severity } from '../../../core/models/compliance.model';
import { CATEGORY_LABEL, daysUntil } from './compliance-helpers';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface RiskItem {
  id: string;
  kind: 'incident' | 'nc';
  title: string;
  reference: string;
  severity: Severity;
  theme: string;
  active: boolean;
  route: string;
}

export interface RiskCell {
  /** Fréquence 1 (rare) à 3 (récurrente). */
  frequency: 1 | 2 | 3;
  /** Impact 1 (faible) à 3 (élevé). */
  impact: 1 | 2 | 3;
  score: number;
  level: RiskLevel;
  items: RiskItem[];
}

export interface CategoryScore { key: string; label: string; compliant: number; nonCompliant: number; total: number; pct: number }

const IMPACT: Record<Severity, 1 | 2 | 3> = { low: 1, medium: 2, high: 3, critical: 3 };

/** Rapproche la source d'une non-conformité du thème de l'incident correspondant. */
const NC_THEME: Record<string, string> = { douane: 'douane', client: 'litige', 'audit interne': 'document', contrôle: 'document', incident: 'sécurité' };
const INCIDENT_CATEGORY: Record<string, string> = { retard: 'client', avarie: 'qualité', document: 'douane', douane: 'douane', sécurité: 'sécurité', litige: 'client' };
const NC_CATEGORY: Record<string, string> = { douane: 'douane', client: 'client', 'audit interne': 'qualité', contrôle: 'qualité', incident: 'sécurité' };
const CONTROL_CATEGORY: Record<string, string> = { Douane: 'douane', Finance: 'finance', Accès: 'sécurité', Documents: 'douane', Opérations: 'qualité', Terrain: 'sécurité' };

export function riskLevel(score: number): RiskLevel {
  return score >= 9 ? 'critical' : score >= 6 ? 'high' : score >= 3 ? 'medium' : 'low';
}

/** Indicateurs de risque et de conformité dérivés des incidents, non-conformités, contrôles et procédures du tenant actif. */
@Injectable({ providedIn: 'root' })
export class ComplianceInsights {
  private readonly core = inject(ComplianceService);
  private readonly ops = inject(OperationsService);

  readonly riskItems = computed<RiskItem[]>(() => [
    ...this.ops.incidents().map((i): RiskItem => ({
      id: i.id, kind: 'incident', title: i.title, reference: 'Incident', severity: i.severity, theme: i.category, active: i.status === 'open' || i.status === 'investigating', route: '/app/compliance/incidents',
    })),
    ...this.core.nonConformities().map((n): RiskItem => ({
      id: n.id, kind: 'nc', title: n.title, reference: n.reference, severity: n.severity, theme: NC_THEME[n.source] ?? 'document', active: n.status !== 'closed', route: '/app/compliance/non-conformities',
    })),
  ]);

  /**
   * Matrice 3×3 : l'impact découle de la gravité ; la fréquence du nombre de signalements du même thème
   * (1 → rare, 2-3 → occasionnel, 4 et plus → récurrent). Seuls les éléments encore actifs sont placés.
   */
  readonly heatmap = computed<RiskCell[]>(() => {
    const all = this.riskItems();
    const byTheme = new Map<string, number>();
    all.forEach((i) => byTheme.set(i.theme, (byTheme.get(i.theme) ?? 0) + 1));
    const cells: RiskCell[] = [];
    for (const frequency of [3, 2, 1] as const) {
      for (const impact of [1, 2, 3] as const) {
        const score = frequency * impact;
        cells.push({ frequency, impact, score, level: riskLevel(score), items: [] });
      }
    }
    all.filter((i) => i.active).forEach((i) => {
      const n = byTheme.get(i.theme) ?? 1;
      const frequency: 1 | 2 | 3 = n >= 4 ? 3 : n >= 2 ? 2 : 1;
      cells.find((c) => c.frequency === frequency && c.impact === IMPACT[i.severity])!.items.push(i);
    });
    return cells;
  });

  readonly activeRiskCount = computed(() => this.heatmap().reduce((n, c) => n + c.items.length, 0));

  /** Conformité par catégorie : procédures à jour, contrôles conformes, habilitations valides vs écarts ouverts. */
  readonly categories = computed<CategoryScore[]>(() => {
    const acc = new Map<string, { ok: number; ko: number }>();
    const add = (key: string, ok: boolean) => {
      const cur = acc.get(key) ?? { ok: 0, ko: 0 };
      if (ok) cur.ok++; else cur.ko++;
      acc.set(key, cur);
    };
    this.core.procedures().filter((p) => p.status !== 'retired').forEach((p) => add(p.category, p.status === 'active' && daysUntil(p.reviewAt) >= 0));
    this.core.controls().filter((c) => c.result !== 'planned').forEach((c) => add(CONTROL_CATEGORY[c.scope] ?? 'qualité', c.result === 'pass'));
    this.core.habilitations().forEach((h) => add('ressources humaines', daysUntil(h.expiresAt) >= 60));
    this.core.nonConformities().filter((n) => n.status !== 'closed').forEach((n) => add(NC_CATEGORY[n.source] ?? 'qualité', false));
    this.ops.incidents().filter((i) => i.status === 'open' || i.status === 'investigating').forEach((i) => add(INCIDENT_CATEGORY[i.category] ?? 'qualité', false));
    return ['douane', 'finance', 'sécurité', 'qualité', 'ressources humaines', 'client'].map((key) => {
      const v = acc.get(key) ?? { ok: 0, ko: 0 };
      const total = v.ok + v.ko;
      return { key, label: CATEGORY_LABEL[key], compliant: v.ok, nonCompliant: v.ko, total, pct: total ? Math.round((v.ok / total) * 100) : 100 };
    });
  });

  /** Taux de conformité global (toutes catégories). */
  readonly globalScore = computed(() => {
    const c = this.categories();
    const ok = c.reduce((n, x) => n + x.compliant, 0);
    const total = c.reduce((n, x) => n + x.total, 0);
    return total ? Math.round((ok / total) * 100) : 100;
  });
}
