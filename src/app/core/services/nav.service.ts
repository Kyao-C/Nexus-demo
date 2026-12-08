import { Injectable, computed, inject, signal } from '@angular/core';
import { I18nService } from '../i18n/i18n.service';
import { ModuleKey } from '../models/auth.model';
import { AuthService } from './auth.service';
import { TenantContextService } from './tenant-context.service';
import { ComplianceService } from './compliance.service';
import { OperationsService } from './operations.service';
import { MODULE_LABEL, MODULE_PERMISSION } from '../data/seed-catalog';

export interface NavChild { label: string; route: string; icon?: string; exact?: boolean }
export interface NavItem {
  id: string;
  label: string;
  icon: string;
  route?: string;
  children?: NavChild[];
  /** Module non souscrit par le tenant : affiché verrouillé. */
  locked?: boolean;
  module?: ModuleKey;
  badge?: number | null;
  exact?: boolean;
}
export interface NavSection { title: string; items: NavItem[] }

/** Construit la navigation selon l'espace, les droits simulés du rôle et les modules souscrits. */
@Injectable({ providedIn: 'root' })
export class NavService {
  private readonly auth = inject(AuthService);
  private readonly ctx = inject(TenantContextService);
  private readonly i18n = inject(I18nService);
  private readonly ops = inject(OperationsService);
  private readonly compliance = inject(ComplianceService);

  readonly platformSections = computed<NavSection[]>(() => {
    this.i18n.lang();
    return [{
      title: 'Administration',
      items: [
        { id: 'p-dash', label: 'Vue d’ensemble', icon: 'layout-dashboard', route: '/platform/dashboard' },
        { id: 'p-tenants', label: 'Entreprises clientes', icon: 'building2', route: '/platform/tenants' },
        { id: 'p-plans', label: 'Plans & abonnements', icon: 'credit-card', route: '/platform/plans' },
        { id: 'p-activity', label: 'Historique', icon: 'history', route: '/platform/activity' },
        { id: 'p-settings', label: 'Paramètres', icon: 'settings', route: '/platform/settings' },
      ],
    }];
  });

  readonly appSections = computed<NavSection[]>(() => {
    const t = (k: string) => this.i18n.t(k);
    const can = (p: Parameters<AuthService['can']>[0]) => this.auth.can(p);
    const enabled = (m: ModuleKey) => this.ctx.moduleEnabled(m);
    const items: NavItem[] = [];

    items.push({ id: 'dashboard', label: t('nav.dashboard'), icon: 'layout-dashboard', route: '/app/dashboard' });

    const moduleItem = (module: ModuleKey, item: Omit<NavItem, 'locked' | 'module'>): void => {
      if (!can(MODULE_PERMISSION[module])) return;
      items.push({ ...item, module, locked: !enabled(module), ...(enabled(module) ? {} : { children: undefined, route: '/app/module-unavailable' }) });
    };

    moduleItem('operations', {
      id: 'operations', label: t('nav.operations'), icon: 'package',
      children: [
        { label: t('nav.overview'), route: '/app/operations', exact: true, icon: 'layout-grid' },
        { label: t('nav.shipments'), route: '/app/operations/shipments', icon: 'package' },
        { label: t('nav.imports'), route: '/app/operations/imports', icon: 'ship' },
        { label: t('nav.exports'), route: '/app/operations/exports', icon: 'plane' },
        { label: t('nav.transport'), route: '/app/operations/transport', icon: 'truck' },
        { label: t('nav.expeditions'), route: '/app/operations/tracking', icon: 'route' },
        { label: t('nav.clients'), route: '/app/operations/clients', icon: 'building2' },
        { label: t('nav.partners'), route: '/app/operations/partners', icon: 'handshake' },
        { label: t('nav.documents'), route: '/app/operations/documents', icon: 'file-text' },
        { label: t('nav.expenses'), route: '/app/operations/expenses', icon: 'receipt' },
        { label: t('nav.invoicing'), route: '/app/operations/invoices', icon: 'banknote' },
        { label: t('nav.incidents'), route: '/app/operations/incidents', icon: 'triangle-alert' },
      ],
      badge: this.ops.kpis().late || null,
    });
    moduleItem('customer', { id: 'customers', label: t('nav.customers'), icon: 'users', route: '/app/customers' });
    if (can('finance:read') && enabled('operations')) items.push({ id: 'finance', label: t('nav.finance'), icon: 'wallet', route: '/app/finance' });
    moduleItem('intelligence', {
      id: 'intelligence', label: t('nav.intelligence'), icon: 'sparkles',
      children: [
        { label: 'AI Assistant', route: '/app/intelligence/assistant', icon: 'message-circle' },
        { label: 'Document Intelligence', route: '/app/intelligence/documents', icon: 'scan-text' },
        { label: 'AI Agents', route: '/app/intelligence/agents', icon: 'bot' },
        { label: 'AI Insights', route: '/app/intelligence/insights', icon: 'lightbulb' },
      ],
    });
    moduleItem('compliance', {
      id: 'compliance', label: t('nav.compliance'), icon: 'shield-check',
      children: [
        { label: t('nav.overview'), route: '/app/compliance', exact: true, icon: 'layout-grid' },
        { label: 'Validations', route: '/app/compliance/validations', icon: 'check-check' },
        { label: 'Procédures', route: '/app/compliance/procedures', icon: 'clipboard-list' },
        { label: 'Documents', route: '/app/compliance/documents', icon: 'folder-open' },
        { label: 'Incidents', route: '/app/compliance/incidents', icon: 'siren' },
        { label: 'Non-conformités', route: '/app/compliance/non-conformities', icon: 'file-warning' },
        { label: 'Contrôles', route: '/app/compliance/controls', icon: 'list-checks' },
        { label: 'Plans d’action', route: '/app/compliance/actions', icon: 'target' },
        { label: 'Habilitations', route: '/app/compliance/habilitations', icon: 'key' },
        { label: 'Journal d’audit', route: '/app/compliance/audit', icon: 'history' },
      ],
      badge: this.compliance.pendingValidations().length || null,
    });
    moduleItem('performance', { id: 'performance', label: t('nav.performance'), icon: 'chart-column', route: '/app/performance' });
    moduleItem('mobility', { id: 'mobility', label: t('nav.mobility'), icon: 'smartphone', route: '/app/mobility' });

    const sections: NavSection[] = [{ title: t('nav.workspace'), items }];
    if (can('tenant:admin')) {
      sections.push({
        title: t('nav.system'),
        items: [{
          id: 'admin', label: t('nav.admin'), icon: 'settings',
          children: [
            { label: t('nav.overview'), route: '/app/admin', exact: true, icon: 'layout-grid' },
            { label: 'Utilisateurs', route: '/app/admin/users', icon: 'users' },
            { label: 'Rôles & permissions', route: '/app/admin/roles', icon: 'lock' },
            { label: 'Agences & sites', route: '/app/admin/agencies', icon: 'warehouse' },
            { label: 'Entreprise & marque', route: '/app/admin/company', icon: 'palette' },
            { label: 'Modules', route: '/app/admin/modules', icon: 'layers' },
            { label: 'Notifications', route: '/app/admin/notifications', icon: 'bell' },
            { label: 'Historique', route: '/app/admin/activity', icon: 'history' },
          ],
        }],
      });
    }
    return sections;
  });

  moduleLabel(m: ModuleKey): string { return MODULE_LABEL[m]; }
}

/** Libellé dynamique du dernier élément du fil d'Ariane (ex. référence du dossier). */
@Injectable({ providedIn: 'root' })
export class PageMetaService {
  readonly lastCrumb = signal<string | null>(null);
  set(label: string | null): void { this.lastCrumb.set(label); }
}
