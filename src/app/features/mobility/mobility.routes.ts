import { Routes } from '@angular/router';

export const MOBILITY_ROUTES: Routes = [
  { path: '', data: { breadcrumb: 'Interface terrain' }, loadComponent: () => import('./mobility-page').then((m) => m.MobilityPage) },
];
