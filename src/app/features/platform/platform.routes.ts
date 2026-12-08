import { Routes } from '@angular/router';

/** Routes de l'espace Platform Administration (Kyao Consulting), montées sous `/platform`. */
export const PLATFORM_ROUTES: Routes = [
  { path: 'dashboard', data: { breadcrumb: 'Vue d’ensemble' }, loadComponent: () => import('./dashboard/platform-dashboard').then((m) => m.PlatformDashboard) },
  { path: 'tenants', data: { breadcrumb: 'Entreprises clientes' }, loadComponent: () => import('./tenants/tenants-page').then((m) => m.TenantsPage) },
  { path: 'tenants/:tenantId', data: { breadcrumb: 'Entreprise' }, loadComponent: () => import('./tenants/detail/tenant-detail-page').then((m) => m.TenantDetailPage) },
  { path: 'plans', data: { breadcrumb: 'Plans & abonnements' }, loadComponent: () => import('./plans/plans-page').then((m) => m.PlansPage) },
  { path: 'activity', data: { breadcrumb: 'Historique' }, loadComponent: () => import('./activity/activity-page').then((m) => m.ActivityPage) },
  { path: 'settings', data: { breadcrumb: 'Paramètres' }, loadComponent: () => import('./settings/settings-page').then((m) => m.SettingsPage) },
];
