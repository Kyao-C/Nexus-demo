import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/guards';

/** Nexus Compliance : un layout à onglets, chaque écran est chargé à la demande. */
export const COMPLIANCE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./compliance-layout').then((m) => m.ComplianceLayout),
    children: [
      { path: '', loadComponent: () => import('./overview/overview').then((m) => m.ComplianceOverview), data: { breadcrumb: 'Vue d’ensemble' } },
      { path: 'validations', loadComponent: () => import('./validations/validations').then((m) => m.ValidationsPage), data: { breadcrumb: 'Validations' } },
      { path: 'procedures', loadComponent: () => import('./registers/procedures').then((m) => m.ProceduresPage), data: { breadcrumb: 'Procédures' } },
      { path: 'documents', loadComponent: () => import('./registers/documents').then((m) => m.ComplianceDocumentsPage), data: { breadcrumb: 'Documents' } },
      { path: 'incidents', loadComponent: () => import('./registers/incidents').then((m) => m.ComplianceIncidentsPage), data: { breadcrumb: 'Incidents' } },
      { path: 'non-conformities', loadComponent: () => import('./registers/non-conformities').then((m) => m.NonConformitiesPage), data: { breadcrumb: 'Non-conformités' } },
      { path: 'controls', loadComponent: () => import('./registers/controls').then((m) => m.ControlsPage), data: { breadcrumb: 'Contrôles' } },
      { path: 'actions', loadComponent: () => import('./registers/actions').then((m) => m.ActionPlansPage), data: { breadcrumb: 'Plans d’action' } },
      { path: 'habilitations', loadComponent: () => import('./registers/habilitations').then((m) => m.HabilitationsPage), data: { breadcrumb: 'Habilitations' } },
      { path: 'audit', canActivate: [permissionGuard('audit:read')], loadComponent: () => import('./audit/audit').then((m) => m.AuditPage), data: { breadcrumb: 'Journal d’audit' } },
    ],
  },
];
