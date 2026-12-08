import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/guards';

export const CUSTOMERS_ROUTES: Routes = [
  { path: '', canActivate: [permissionGuard('customers:read')], data: { breadcrumb: 'Clients & devis' }, loadComponent: () => import('./customers-hub').then((m) => m.CustomersHub) },
];
