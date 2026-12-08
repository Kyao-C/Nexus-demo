import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

/** Les agents terrain n'ont pas de tableau de bord exécutif : redirection vers Nexus Mobility (simulation). */
const fieldAgentRedirect: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.role()?.key === 'field_agent' ? inject(Router).parseUrl('/app/mobility') : true;
};

export const DASHBOARD_ROUTES: Routes = [
  { path: '', canActivate: [fieldAgentRedirect], loadComponent: () => import('./dashboard-page').then((m) => m.DashboardPage) },
];
