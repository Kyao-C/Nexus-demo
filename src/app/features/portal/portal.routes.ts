import { Routes } from '@angular/router';

export const PORTAL_ROUTES: Routes = [
  { path: 'dashboard', data: { breadcrumb: 'Tableau de bord' }, loadComponent: () => import('./dashboard/portal-dashboard').then((m) => m.PortalDashboard) },
  { path: 'shipments', data: { breadcrumb: 'Mes dossiers' }, loadComponent: () => import('./shipments/portal-shipments').then((m) => m.PortalShipments) },
  { path: 'shipments/:id', data: { breadcrumb: 'Suivi du dossier' }, loadComponent: () => import('./shipments/portal-shipment-detail').then((m) => m.PortalShipmentDetail) },
  { path: 'documents', data: { breadcrumb: 'Documents' }, loadComponent: () => import('./documents/portal-documents').then((m) => m.PortalDocuments) },
  { path: 'invoices', data: { breadcrumb: 'Factures' }, loadComponent: () => import('./invoices/portal-invoices').then((m) => m.PortalInvoices) },
  { path: 'quotes', data: { breadcrumb: 'Devis' }, loadComponent: () => import('./quotes/portal-quotes').then((m) => m.PortalQuotes) },
  { path: 'claims', data: { breadcrumb: 'Réclamations' }, loadComponent: () => import('./claims/portal-claims').then((m) => m.PortalClaims) },
];
