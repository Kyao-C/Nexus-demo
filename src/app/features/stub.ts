import { Route } from '@angular/router';

/** Route provisoire : remplacée par l'écran réel lors de l'implémentation du module. */
export const stub = (title: string): Pick<Route, 'loadComponent' | 'data'> => ({
  loadComponent: () => import('./auth/status-pages').then((m) => m.StubPage),
  data: { breadcrumb: title, title },
});
