import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/guards';

const guard = [permissionGuard('tenant:admin')];

/** Administration de l'entreprise (permission simulée `tenant:admin`) — chargée sous le shell `/app/admin`. */
export const ADMIN_ROUTES: Routes = [
  { path: '', canActivate: guard, data: { breadcrumb: 'Vue d’ensemble' }, loadComponent: () => import('./dashboard/admin-dashboard').then((m) => m.AdminDashboardPage) },
  { path: 'users', canActivate: guard, data: { breadcrumb: 'Utilisateurs' }, loadComponent: () => import('./users/users-page').then((m) => m.UsersPage) },
  { path: 'roles', canActivate: guard, data: { breadcrumb: 'Rôles & permissions' }, loadComponent: () => import('./roles/roles-page').then((m) => m.RolesPage) },
  { path: 'agencies', canActivate: guard, data: { breadcrumb: 'Agences & sites' }, loadComponent: () => import('./agencies/agencies-page').then((m) => m.AgenciesPage) },
  { path: 'company', canActivate: guard, data: { breadcrumb: 'Entreprise & marque' }, loadComponent: () => import('./company/company-page').then((m) => m.CompanyPage) },
  { path: 'modules', canActivate: guard, data: { breadcrumb: 'Modules' }, loadComponent: () => import('./modules/modules-page').then((m) => m.ModulesPage) },
  { path: 'notifications', canActivate: guard, data: { breadcrumb: 'Notifications' }, loadComponent: () => import('./notifications/notifications-page').then((m) => m.NotificationsPage) },
  { path: 'activity', canActivate: guard, data: { breadcrumb: 'Historique' }, loadComponent: () => import('./activity/activity-page').then((m) => m.ActivityPage) },
];
