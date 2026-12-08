import { Routes } from '@angular/router';
import { inject } from '@angular/core';
import { homeFor, moduleGuard, permissionGuard, spaceGuard, authGuard } from './core/guards/guards';
import { AuthService } from './core/services/auth.service';

const shell = () => import('./shared/layout/shell').then((m) => m.Shell);
const statusPage = () => import('./features/auth/status-pages').then((m) => m.StatusPage);

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: () => {
      const auth = inject(AuthService);
      return auth.isAuthenticated() ? homeFor(auth) : '/auth/login';
    },
  },

  /* ----------------------------------------------------------- Authentification */
  {
    path: 'auth',
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'login' },
      { path: 'login', title: 'Connexion — Kyao Nexus', loadComponent: () => import('./features/auth/login').then((m) => m.Login) },
      { path: 'select-tenant', title: 'Choisir une entreprise — Kyao Nexus', canActivate: [authGuard], loadComponent: () => import('./features/auth/status-pages').then((m) => m.SelectTenant) },
      { path: 'suspended', loadComponent: statusPage, data: { kind: 'suspended' } },
    ],
  },

  /* ------------------------------------------------- Administration de la plateforme */
  {
    path: 'platform',
    canActivate: [spaceGuard('platform')],
    loadComponent: shell,
    data: { space: 'platform', breadcrumb: 'Plateforme' },
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: '', loadChildren: () => import('./features/platform/platform.routes').then((m) => m.PLATFORM_ROUTES) },
    ],
  },

  /* ------------------------------------------- Espace entreprise (tenant) & collaborateurs */
  {
    path: 'app',
    canActivate: [spaceGuard('app')],
    loadComponent: shell,
    data: { space: 'app', breadcrumb: 'Nexus' },
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', data: { breadcrumb: 'Tableau de bord' }, loadChildren: () => import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES) },
      { path: 'operations', canActivate: [moduleGuard('operations')], data: { breadcrumb: 'Operations' }, loadChildren: () => import('./features/operations/operations.routes').then((m) => m.OPERATIONS_ROUTES) },
      { path: 'customers', canActivate: [moduleGuard('customer')], data: { breadcrumb: 'Clients & devis' }, loadChildren: () => import('./features/customers/customers.routes').then((m) => m.CUSTOMERS_ROUTES) },
      { path: 'finance', canActivate: [moduleGuard('operations', 'finance:read')], data: { breadcrumb: 'Finance' }, loadChildren: () => import('./features/finance/finance.routes').then((m) => m.FINANCE_ROUTES) },
      { path: 'intelligence', canActivate: [moduleGuard('intelligence')], data: { breadcrumb: 'Intelligence' }, loadChildren: () => import('./features/intelligence/intelligence.routes').then((m) => m.INTELLIGENCE_ROUTES) },
      { path: 'compliance', canActivate: [moduleGuard('compliance')], data: { breadcrumb: 'Compliance' }, loadChildren: () => import('./features/compliance/compliance.routes').then((m) => m.COMPLIANCE_ROUTES) },
      { path: 'performance', canActivate: [moduleGuard('performance')], data: { breadcrumb: 'Performance' }, loadChildren: () => import('./features/performance/performance.routes').then((m) => m.PERFORMANCE_ROUTES) },
      { path: 'mobility', canActivate: [moduleGuard('mobility')], data: { breadcrumb: 'Mobility' }, loadChildren: () => import('./features/mobility/mobility.routes').then((m) => m.MOBILITY_ROUTES) },
      { path: 'admin', canActivate: [permissionGuard('tenant:admin')], data: { breadcrumb: 'Administration' }, loadChildren: () => import('./features/tenant-admin/admin.routes').then((m) => m.ADMIN_ROUTES) },
      { path: 'forbidden', loadComponent: statusPage, data: { kind: 'forbidden', breadcrumb: 'Accès restreint' } },
      { path: 'module-unavailable', loadComponent: statusPage, data: { kind: 'module', breadcrumb: 'Module non activé' } },
    ],
  },

  /* ----------------------------------------------------------------- Portail client */
  {
    path: 'portal',
    canActivate: [spaceGuard('portal')],
    loadComponent: () => import('./features/portal/portal-shell').then((m) => m.PortalShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: '', loadChildren: () => import('./features/portal/portal.routes').then((m) => m.PORTAL_ROUTES) },
    ],
  },

  { path: '**', loadComponent: statusPage, data: { kind: 'notfound' } },
];
