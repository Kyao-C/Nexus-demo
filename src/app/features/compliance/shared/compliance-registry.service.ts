import { Injectable, computed, inject } from '@angular/core';
import { ActionPlan, Control, Habilitation, NonConformity, Procedure, Severity, ValidationLevel, ValidationRequest } from '../../../core/models/compliance.model';
import { RoleKey } from '../../../core/models/auth.model';
import { AuditService, IdentityService, NotificationService } from '../../../core/services/audit-notification-identity.service';
import { AuthService } from '../../../core/services/auth.service';
import { ComplianceService } from '../../../core/services/compliance.service';
import { OperationsService, uid } from '../../../core/services/operations.service';
import { FREQUENCY_DAYS, addDaysStr, daysUntil, todayStr } from './compliance-helpers';

export interface ProcedureInput { code: string; title: string; category: Procedure['category']; owner: string; status: Procedure['status']; reviewAt: string }
export interface NcInput { title: string; description: string; severity: Severity; source: NonConformity['source']; dueAt: string; ownerId: string; shipmentId?: string }
export interface ControlInput { title: string; frequency: Control['frequency']; scope: string; ownerId: string; nextRunAt: string }
export interface ActionInput { title: string; nonConformityId?: string; ownerId: string; dueAt: string }
export interface HabilitationInput { userId: string; label: string; issuedBy: string; issuedAt: string; expiresAt: string }
export interface OperationRequestInput { shipmentId: string; title: string; description: string; amountXof?: number }

export function habilitationStatus(expiresAt: string): Habilitation['status'] {
  const d = daysUntil(expiresAt);
  return d < 0 ? 'expired' : d < 60 ? 'expiring' : 'valid';
}

function level(n: number, roleKey: RoleKey, label: string, status: ValidationLevel['status'] = 'waiting'): ValidationLevel {
  return { level: n, roleKey, label, status };
}

/**
 * Mutations du module Compliance non couvertes par `ComplianceService` (procédures, non-conformités, contrôles,
 * plans d'action, habilitations, documents). Chaque opération écrit dans le journal d'audit ; les écrans ne
 * touchent jamais directement aux stores.
 */
@Injectable({ providedIn: 'root' })
export class ComplianceRegistry {
  private readonly core = inject(ComplianceService);
  private readonly ops = inject(OperationsService);
  private readonly audit = inject(AuditService);
  private readonly notifications = inject(NotificationService);
  private readonly identity = inject(IdentityService);
  private readonly auth = inject(AuthService);

  /** Droit simulé de gérer les registres (le vrai contrôle devra être fait par le backend). */
  readonly canManage = computed(() => this.auth.can('compliance:validate'));

  /* ------------------------------------------------------------ procédures */

  saveProcedure(input: ProcedureInput, id?: string): Procedure {
    const tenantId = this.auth.tenantId()!;
    const existing = id ? this.core.procedureStore.byId(id) : undefined;
    const proc: Procedure = existing
      ? { ...existing, ...input, updatedAt: todayStr() }
      : { id: uid('pro'), tenantId, ...input, version: '1.0', updatedAt: todayStr() };
    this.core.procedureStore.upsert(proc);
    this.audit.log({ action: existing ? 'Modification de procédure' : 'Création de procédure', resourceType: 'procédure', resourceId: proc.id, resourceLabel: `${proc.code} — ${proc.title}`, context: `Version ${proc.version}` });
    return proc;
  }

  publishVersion(id: string): void {
    const p = this.core.procedureStore.byId(id);
    if (!p) return;
    const [major, minor] = p.version.split('.').map((n) => Number(n) || 0);
    const version = `${major}.${minor + 1}`;
    this.core.procedureStore.upsert({ ...p, version, status: 'active', updatedAt: todayStr() });
    this.audit.log({ action: 'Nouvelle version de procédure', resourceType: 'procédure', resourceId: id, resourceLabel: `${p.code} — ${p.title}`, context: `Version ${p.version} → ${version}` });
  }

  completeReview(id: string): void {
    const p = this.core.procedureStore.byId(id);
    if (!p) return;
    this.core.procedureStore.upsert({ ...p, status: p.status === 'retired' ? 'retired' : 'active', reviewAt: addDaysStr(todayStr(), 365), updatedAt: todayStr() });
    this.audit.log({ action: 'Revue de procédure effectuée', resourceType: 'procédure', resourceId: id, resourceLabel: `${p.code} — ${p.title}`, context: 'Prochaine revue dans 12 mois' });
  }

  setProcedureStatus(id: string, status: Procedure['status']): void {
    const p = this.core.procedureStore.byId(id);
    if (!p) return;
    this.core.procedureStore.upsert({ ...p, status, updatedAt: todayStr() });
    this.audit.log({ action: 'Changement de statut de procédure', resourceType: 'procédure', resourceId: id, resourceLabel: `${p.code} — ${p.title}`, context: `Statut : ${status}` });
  }

  deleteProcedure(id: string): void {
    const p = this.core.procedureStore.byId(id);
    if (!p) return;
    this.core.procedureStore.remove(id);
    this.audit.log({ action: 'Suppression de procédure', resourceType: 'procédure', resourceId: id, resourceLabel: `${p.code} — ${p.title}` });
  }

  /* ------------------------------------------------------ non-conformités */

  createNc(input: NcInput): NonConformity {
    const tenantId = this.auth.tenantId()!;
    const year = new Date().getFullYear();
    const next = this.core.nonConformities().reduce((n, x) => Math.max(n, Number(x.reference.split('-').pop()) || 0), 0) + 1;
    const nc: NonConformity = { id: uid('nc'), tenantId, reference: `NC-${year}-${String(next).padStart(3, '0')}`, status: 'open', detectedAt: todayStr(), ...input };
    this.core.ncStore.upsert(nc);
    this.audit.log({ action: 'Ouverture de non-conformité', resourceType: 'non-conformité', resourceId: nc.id, resourceLabel: `${nc.reference} — ${nc.title}`, context: `Gravité : ${nc.severity}` });
    this.notifications.notify({ userId: nc.ownerId, title: 'Non-conformité assignée', body: `${nc.reference} — ${nc.title}`, level: nc.severity === 'critical' || nc.severity === 'high' ? 'danger' : 'warning', link: '/app/compliance/non-conformities' });
    return nc;
  }

  /** Fait avancer une non-conformité : ouverte → analyse → action → clôturée. Retourne un message si bloqué. */
  advanceNc(id: string): { ok: boolean; message?: string } {
    const nc = this.core.ncStore.byId(id);
    if (!nc) return { ok: false };
    const order: NonConformity['status'][] = ['open', 'analysis', 'action', 'closed'];
    const idx = order.indexOf(nc.status);
    if (idx >= order.length - 1) return { ok: false };
    const next = order[idx + 1];
    if (next === 'closed') {
      const pending = this.core.actionPlans().filter((a) => a.nonConformityId === id && a.status !== 'done');
      if (pending.length) return { ok: false, message: `${pending.length} action(s) corrective(s) non terminée(s) : clôture impossible.` };
    }
    this.core.ncStore.upsert({ ...nc, status: next });
    this.audit.log({ action: next === 'closed' ? 'Clôture de non-conformité' : 'Avancement de non-conformité', resourceType: 'non-conformité', resourceId: id, resourceLabel: `${nc.reference} — ${nc.title}`, context: `${nc.status} → ${next}` });
    return { ok: true };
  }

  reopenNc(id: string): void {
    const nc = this.core.ncStore.byId(id);
    if (!nc) return;
    this.core.ncStore.upsert({ ...nc, status: 'analysis' });
    this.audit.log({ action: 'Réouverture de non-conformité', resourceType: 'non-conformité', resourceId: id, resourceLabel: `${nc.reference} — ${nc.title}`, context: 'Retour en analyse' });
  }

  /* ---------------------------------------------------------------- contrôles */

  createControl(input: ControlInput): Control {
    const tenantId = this.auth.tenantId()!;
    const c: Control = { id: uid('ctl'), tenantId, ...input, lastRunAt: '', result: 'planned' };
    this.core.controlStore.upsert(c);
    this.audit.log({ action: 'Planification de contrôle', resourceType: 'contrôle', resourceId: c.id, resourceLabel: c.title, context: `${c.frequency} — prochaine exécution ${c.nextRunAt}` });
    return c;
  }

  /** Exécute un contrôle ; un échec ouvre automatiquement une non-conformité. */
  runControl(id: string, result: Exclude<Control['result'], 'planned'>, note: string): NonConformity | null {
    const c = this.core.controlStore.byId(id);
    if (!c) return null;
    const today = todayStr();
    this.core.controlStore.upsert({ ...c, result, lastRunAt: today, nextRunAt: addDaysStr(today, FREQUENCY_DAYS[c.frequency] ?? 30) });
    this.audit.log({ action: 'Exécution de contrôle', resourceType: 'contrôle', resourceId: id, resourceLabel: c.title, result: result === 'fail' ? 'failure' : 'success', context: `Résultat : ${result}${note ? ' — ' + note : ''}` });
    if (result !== 'fail') return null;
    return this.createNc({ title: `Écart constaté : ${c.title}`, description: note || `Le contrôle « ${c.title} » a révélé un écart.`, severity: 'medium', source: 'contrôle', dueAt: addDaysStr(today, 21), ownerId: c.ownerId });
  }

  deleteControl(id: string): void {
    const c = this.core.controlStore.byId(id);
    if (!c) return;
    this.core.controlStore.remove(id);
    this.audit.log({ action: 'Suppression de contrôle', resourceType: 'contrôle', resourceId: id, resourceLabel: c.title });
  }

  /* ------------------------------------------------------------ plans d'action */

  createAction(input: ActionInput): ActionPlan {
    const tenantId = this.auth.tenantId()!;
    const a: ActionPlan = { id: uid('ap'), tenantId, ...input, progress: 0, status: daysUntil(input.dueAt) < 0 ? 'late' : 'planned' };
    this.core.actionStore.upsert(a);
    this.audit.log({ action: 'Création d’action corrective', resourceType: 'action', resourceId: a.id, resourceLabel: a.title, context: `Échéance ${a.dueAt}` });
    this.notifications.notify({ userId: a.ownerId, title: 'Action corrective assignée', body: a.title, level: 'info', link: '/app/compliance/actions' });
    return a;
  }

  setActionProgress(id: string, progress: number): void {
    const a = this.core.actionStore.byId(id);
    if (!a) return;
    const p = Math.max(0, Math.min(100, Math.round(progress)));
    const status: ActionPlan['status'] = p >= 100 ? 'done' : daysUntil(a.dueAt) < 0 ? 'late' : p > 0 ? 'in_progress' : 'planned';
    this.core.actionStore.upsert({ ...a, progress: p, status });
    this.audit.log({ action: status === 'done' ? 'Action corrective terminée' : 'Progression d’action corrective', resourceType: 'action', resourceId: id, resourceLabel: a.title, context: `${a.progress}% → ${p}%` });
    if (status === 'done' && a.nonConformityId) {
      const siblings = this.core.actionPlans().filter((x) => x.nonConformityId === a.nonConformityId && x.id !== id);
      const nc = this.core.ncStore.byId(a.nonConformityId);
      if (nc && siblings.every((x) => x.status === 'done')) {
        this.notifications.notify({ userId: nc.ownerId, title: 'Non-conformité prête à clôturer', body: `${nc.reference} — toutes les actions sont terminées`, level: 'success', link: '/app/compliance/non-conformities' });
      }
    }
  }

  deleteAction(id: string): void {
    const a = this.core.actionStore.byId(id);
    if (!a) return;
    this.core.actionStore.remove(id);
    this.audit.log({ action: 'Suppression d’action corrective', resourceType: 'action', resourceId: id, resourceLabel: a.title });
  }

  /* ------------------------------------------------------------- habilitations */

  createHabilitation(input: HabilitationInput): Habilitation {
    const tenantId = this.auth.tenantId()!;
    const h: Habilitation = { id: uid('hab'), tenantId, ...input, status: habilitationStatus(input.expiresAt) };
    this.core.habilitationStore.upsert(h);
    this.audit.log({ action: 'Enregistrement d’habilitation', resourceType: 'habilitation', resourceId: h.id, resourceLabel: `${h.label} — ${this.identity.fullName(h.userId)}`, context: `Expire le ${h.expiresAt}` });
    return h;
  }

  renewHabilitation(id: string, expiresAt: string): void {
    const h = this.core.habilitationStore.byId(id);
    if (!h) return;
    this.core.habilitationStore.upsert({ ...h, expiresAt, issuedAt: todayStr(), status: habilitationStatus(expiresAt) });
    this.audit.log({ action: 'Renouvellement d’habilitation', resourceType: 'habilitation', resourceId: id, resourceLabel: `${h.label} — ${this.identity.fullName(h.userId)}`, context: `${h.expiresAt} → ${expiresAt}` });
    this.notifications.notify({ userId: h.userId, title: 'Habilitation renouvelée', body: `${h.label} valable jusqu’au ${expiresAt}`, level: 'success', link: '/app/compliance/habilitations' });
  }

  /* ---------------------------------------------------------------- documents */

  addComplianceDocument(input: { name: string; kind: 'insurance' | 'certificate_origin' | 'other'; expiresAt: string }): void {
    this.ops.addDocument({ kind: input.kind, name: input.name, status: 'valid', expiresAt: input.expiresAt, clientVisible: false });
  }

  renewDocument(id: string, expiresAt: string): void {
    const d = this.ops.documentStore.byId(id);
    if (!d) return;
    this.ops.documentStore.upsert({ ...d, expiresAt, status: 'valid', uploadedAt: new Date().toISOString() });
    this.audit.log({ action: 'Renouvellement de document', resourceType: 'document', resourceId: id, resourceLabel: d.name, context: `${d.expiresAt ?? '—'} → ${expiresAt}` });
  }

  /* -------------------------------------------------------------- validations */

  /** Crée une demande d'approbation d'opération (3 niveaux, 4 au-delà de 25 M FCFA). */
  submitOperation(input: OperationRequestInput): ValidationRequest {
    const s = this.ops.shipmentById(input.shipmentId);
    const amount = input.amountXof ?? s?.valueXof;
    const levels = [level(1, 'transit_manager', 'Responsable transit', 'pending'), level(2, 'operations_director', 'Directeur des opérations')];
    if ((amount ?? 0) > 25_000_000) levels.push(level(3, 'general_manager', 'Directeur Général'));
    const v: ValidationRequest = {
      id: uid('val'), tenantId: this.auth.tenantId()!, type: 'operation', title: input.title, description: input.description, resourceType: 'shipment', resourceId: input.shipmentId,
      resourceLabel: s?.reference ?? '', amountXof: amount, requestedBy: this.auth.user()?.id ?? '', requestedAt: new Date().toISOString(), levels, currentLevel: 1, status: 'pending',
    };
    this.core.validationStore.upsert(v);
    this.audit.log({ action: 'Demande de validation', resourceType: 'validation', resourceId: v.id, resourceLabel: v.title, context: `Opération — ${levels.length} niveaux` });
    this.notifications.notify({ title: 'Nouvelle approbation d’opération', body: v.title, level: 'warning', link: '/app/compliance/validations' });
    return v;
  }
}
