import { Routes } from '@angular/router';
import { stub } from '../stub';

export const OPERATIONS_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./overview/overview').then((m) => m.OperationsOverview), data: { breadcrumb: 'Vue d’ensemble' } },
  { path: 'shipments', loadComponent: () => import('./shipments/list/shipments-list').then((m) => m.ShipmentsList), data: { breadcrumb: 'Dossiers de transit' } },
  { path: 'shipments/new', loadComponent: () => import('./shipments/new/shipment-wizard').then((m) => m.ShipmentWizard), data: { breadcrumb: 'Nouveau dossier' } },
  { path: 'shipments/:id', loadComponent: () => import('./shipments/detail/shipment-detail').then((m) => m.ShipmentDetail), data: { breadcrumb: 'Dossier' } },
  { path: 'imports', loadComponent: () => import('./shipments/list/shipments-list').then((m) => m.ShipmentsList), data: { breadcrumb: 'Importations', type: 'import' } },
  { path: 'exports', loadComponent: () => import('./shipments/list/shipments-list').then((m) => m.ShipmentsList), data: { breadcrumb: 'Exportations', type: 'export' } },
  { path: 'transport', loadComponent: () => import('./shipments/list/shipments-list').then((m) => m.ShipmentsList), data: { breadcrumb: 'Transport', type: 'transport' } },
  { path: 'tracking', loadComponent: () => import('./tracking/tracking').then((m) => m.TrackingPage), data: { breadcrumb: 'Expéditions' } },
  { path: 'clients', loadComponent: () => import('./clients/clients').then((m) => m.ClientsPage), data: { breadcrumb: 'Clients' } },
  { path: 'partners', loadComponent: () => import('./partners/partners').then((m) => m.PartnersPage), data: { breadcrumb: 'Partenaires' } },
  { path: 'documents', loadComponent: () => import('./documents/documents').then((m) => m.DocumentsPage), data: { breadcrumb: 'Documents' } },
  { path: 'expenses', loadComponent: () => import('./expenses/expenses').then((m) => m.ExpensesPage), data: { breadcrumb: 'Dépenses' } },
  { path: 'invoices', loadComponent: () => import('./invoices/invoices').then((m) => m.InvoicesPage), data: { breadcrumb: 'Facturation' } },
  { path: 'incidents', loadComponent: () => import('./incidents/incidents').then((m) => m.IncidentsPage), data: { breadcrumb: 'Incidents' } },
];
