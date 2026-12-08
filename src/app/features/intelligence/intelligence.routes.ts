import { Routes } from '@angular/router';

export const INTELLIGENCE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./intelligence-layout').then((m) => m.IntelligenceLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'assistant' },
      { path: 'assistant', loadComponent: () => import('./assistant/assistant-page').then((m) => m.AssistantPage), data: { breadcrumb: 'AI Assistant' } },
      { path: 'documents', loadComponent: () => import('./documents/documents-page').then((m) => m.DocumentsPage), data: { breadcrumb: 'Document Intelligence' } },
      { path: 'agents', loadComponent: () => import('./agents/agents-page').then((m) => m.AgentsPage), data: { breadcrumb: 'AI Agents' } },
      { path: 'insights', loadComponent: () => import('./insights/insights-page').then((m) => m.InsightsPage), data: { breadcrumb: 'AI Insights' } },
    ],
  },
];
