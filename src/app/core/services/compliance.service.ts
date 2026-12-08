import { Injectable, computed, inject } from '@angular/core';
import { ROLE_BY_KEY } from '../data/seed-catalog';
import { ValidationRequest } from '../models/compliance.model';
import { Expense, Shipment } from '../models/operations.model';
import { AuditService, IdentityService, NotificationService } from './audit-notification-identity.service';
import { AuthService } from './auth.service';
import { OperationsService, todayIso, uid } from './operations.service';
import { TenantStoreFactory } from './tenant-store';
import { RoleKey } from '../models/auth.model';

/**
 * Nexus Compliance — workflows de validation multi-niveaux, procédures, contrôles, non-conformités.
 * Les décisions se répercutent sur les ressources concernées (dépenses, documents, dossiers) et dans le journal d'audit.
 */
@Injectable({ providedIn: 'root' })
export class ComplianceService {
  private readonly stores = inject(TenantStoreFactory);
  private readonly auth = inject(AuthService);
  private readonly audit = inject(AuditService);
  private readonly notifications = inject(NotificationService);
  private readonly identity = inject(IdentityService);
  private readonly ops = inject(OperationsService);

  readonly procedureStore = this.stores.create('procedures');
  readonly validationStore = this.stores.create('validations');
  readonly ncStore = this.stores.create('nonConformities');
  readonly controlStore = this.stores.create('controls');
  readonly actionStore = this.stores.create('actionPlans');
  readonly habilitationStore = this.stores.create('habilitations');

  readonly procedures = this.procedureStore.items;
  readonly validations = computed(() => [...this.validationStore.items()].sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)));
  readonly nonConformities = this.ncStore.items;
  readonly controls = this.controlStore.items;
  readonly actionPlans = this.actionStore.items;
  readonly habilitations = this.habilitationStore.items;
  readonly loading = computed(() => this.validationStore.loading() || this.procedureStore.loading());

  readonly pendingValidations = computed(() => this.validations().filter((v) => v.status === 'pending'));

  /** Validations en attente que l'utilisateur courant peut traiter. */
  readonly myPendingValidations = computed(() => this.pendingValidations().filter((v) => this.canAct(v)));

  readonly kpis = computed(() => {
    const today = todayIso();
    const in60 = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
    const docs = this.ops.documents().filter((d) => d.expiresAt && d.expiresAt >= today && d.expiresAt <= in60);
    return {
      activeProcedures: this.procedures().filter((p) => p.status === 'active').length,
      expiringDocuments: docs.length + this.habilitations().filter((h) => h.status === 'expiring').length,
      pendingValidations: this.pendingValidations().length,
      openIncidents: this.ops.incidents().filter((i) => i.status === 'open' || i.status === 'investigating').length,
      nonConformities: this.nonConformities().filter((n) => n.status !== 'closed').length,
      correctiveActions: this.actionPlans().filter((a) => a.status !== 'done').length,
    };
  });

  /** Niveau hiérarchique requis pour agir à l'étape courante. */
  canAct(v: ValidationRequest): boolean {
    const user = this.auth.user();
    if (!user || v.status !== 'pending' || !this.auth.can('compliance:validate')) return false;
    if (v.requestedBy === user.id) return false;
    const level = v.levels.find((l) => l.level === v.currentLevel);
    if (!level) return false;
    return user.roleKey === level.roleKey || ROLE_BY_KEY[user.roleKey].level >= ROLE_BY_KEY[level.roleKey].level + 1;
  }

  approve(id: string, comment?: string): void { this.decide(id, true, comment); }
  reject(id: string, comment?: string): void { this.decide(id, false, comment); }

  private decide(id: string, approved: boolean, comment?: string): void {
    const v = this.validationStore.byId(id);
    const user = this.auth.user();
    if (!v || !user) return;
    if (!this.canAct(v)) {
      this.audit.log({ action: 'Décision de validation refusée', resourceType: 'validation', resourceId: id, resourceLabel: v.title, result: 'denied', context: 'Niveau hiérarchique insuffisant' });
      return;
    }
    const now = new Date().toISOString();
    const levels = v.levels.map((l) => (l.level === v.currentLevel ? { ...l, status: approved ? ('approved' as const) : ('rejected' as const), userId: user.id, at: now, comment } : l));
    let next: ValidationRequest;
    if (!approved) next = { ...v, levels, status: 'rejected' };
    else if (v.currentLevel >= v.levels.length) next = { ...v, levels, status: 'approved' };
    else {
      const n = v.currentLevel + 1;
      next = { ...v, levels: levels.map((l) => (l.level === n ? { ...l, status: 'pending' as const } : l)), currentLevel: n };
    }
    this.validationStore.upsert(next);
    this.audit.log({
      action: approved ? (next.status === 'approved' ? 'Validation finale' : `Validation niveau ${v.currentLevel}`) : 'Rejet de validation', resourceType: 'validation', resourceId: id, resourceLabel: v.title,
      context: comment ?? (approved ? 'Approuvé' : 'Rejeté'),
    });
    if (next.status !== 'pending') this.applyOutcome(next);
    else this.notifications.notify({ title: 'Validation à traiter', body: `${v.title} — niveau ${next.currentLevel} (${next.levels[next.currentLevel - 1].label})`, level: 'warning', link: '/app/compliance/validations' });
    this.notifications.notify({ userId: v.requestedBy, title: next.status === 'pending' ? `Niveau ${v.currentLevel} validé` : next.status === 'approved' ? 'Demande approuvée' : 'Demande rejetée', body: v.title, level: next.status === 'rejected' ? 'danger' : 'success', link: '/app/compliance/validations' });
  }

  private applyOutcome(v: ValidationRequest): void {
    const ok = v.status === 'approved';
    if (v.resourceType === 'expense') this.ops.setExpenseStatus(v.resourceId, ok ? 'approved' : 'rejected');
    else if (v.resourceType === 'document') this.ops.setDocumentStatus(v.resourceId, ok ? 'valid' : 'rejected');
    else if (v.resourceType === 'shipment') {
      this.ops.addTimelineEvent(v.resourceId, { title: ok ? 'Validation de conformité accordée' : 'Validation de conformité refusée', description: v.title, kind: 'note' });
      if (!ok) this.ops.changeStatus(v.resourceId, 'on_hold', 'Mise en attente suite au refus de validation.');
    }
  }

  requestExpenseValidation(expense: Expense): ValidationRequest {
    const s = this.ops.shipmentById(expense.shipmentId);
    const levels = [lv(1, 'transit_manager', 'Responsable transit', 'pending'), lv(2, 'finance_manager', 'Responsable financier')];
    if (expense.amountXof > 2_500_000) levels.push(lv(3, 'operations_director', 'Directeur des opérations'));
    if (expense.amountXof > 9_000_000) levels.push(lv(4, 'general_manager', 'Directeur Général'));
    const v: ValidationRequest = {
      id: uid('val'), tenantId: expense.tenantId, type: 'expense', title: `Validation dépense — ${expense.label}`, description: `${expense.label} (${expense.supplier}) pour le dossier ${s?.reference ?? ''}.`,
      resourceType: 'expense', resourceId: expense.id, resourceLabel: s?.reference ?? '', amountXof: expense.amountXof, requestedBy: this.auth.user()?.id ?? '',
      requestedAt: new Date().toISOString(), levels, currentLevel: 1, status: 'pending',
    };
    this.validationStore.upsert(v);
    this.ops.expenseStore.patch(expense.id, { validationId: v.id });
    this.audit.log({ action: 'Demande de validation', resourceType: 'validation', resourceId: v.id, resourceLabel: v.title, context: `${expense.amountXof.toLocaleString('fr-FR')} FCFA — ${levels.length} niveaux` });
    this.notifications.notify({ title: 'Nouvelle validation requise', body: v.title, level: 'warning', link: '/app/compliance/validations' });
    return v;
  }

  requestSensitiveValidation(shipment: Shipment): ValidationRequest {
    const v: ValidationRequest = {
      id: uid('val'), tenantId: shipment.tenantId, type: 'sensitive_file', title: `Dossier sensible — ${shipment.reference}`,
      description: `${shipment.goods} (${(shipment.valueXof / 1e6).toFixed(1)} M FCFA) : contrôle conformité requis avant mainlevée.`, resourceType: 'shipment', resourceId: shipment.id,
      resourceLabel: shipment.reference, amountXof: shipment.valueXof, requestedBy: this.auth.user()?.id ?? '', requestedAt: new Date().toISOString(),
      levels: [lv(1, 'compliance_officer', 'Responsable conformité', 'pending'), lv(2, 'operations_director', 'Directeur des opérations')], currentLevel: 1, status: 'pending',
    };
    this.validationStore.upsert(v);
    this.audit.log({ action: 'Demande de validation', resourceType: 'validation', resourceId: v.id, resourceLabel: v.title, context: 'Dossier sensible' });
    this.notifications.notify({ title: 'Dossier sensible à valider', body: shipment.reference, level: 'warning', link: '/app/compliance/validations' });
    return v;
  }

  userName(id: string | undefined): string { return this.identity.fullName(id); }
}

function lv(level: number, roleKey: RoleKey, label: string, status: 'waiting' | 'pending' = 'waiting') {
  return { level, roleKey, label, status } as ValidationRequest['levels'][number];
}
