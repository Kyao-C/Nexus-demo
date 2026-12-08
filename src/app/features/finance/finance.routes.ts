import { Routes } from '@angular/router';

export const FINANCE_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./finance').then((m) => m.FinancePage), data: { breadcrumb: 'Finance' } },
];
