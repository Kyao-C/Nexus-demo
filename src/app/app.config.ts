import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling, withViewTransitions } from '@angular/router';
import { routes } from './app.routes';
import { apiContextInterceptor } from './core/interceptors/api-context.interceptor';
import { MockAuthProvider, MockPlatformRepository, MockTenantDataRepository } from './core/data/mock-repositories';
import { AuthProvider, PlatformRepository, TenantDataRepository } from './core/repositories/repositories';

registerLocaleData(localeFr);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withViewTransitions(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' })),
    provideHttpClient(withInterceptors([apiContextInterceptor])),
    { provide: LOCALE_ID, useValue: 'fr-FR' },

    // Dépôts de données : implémentations simulées. Pour brancher l'API REST, remplacer `useClass`
    // par des implémentations HTTP des mêmes contrats (voir core/repositories/repositories.ts).
    { provide: TenantDataRepository, useClass: MockTenantDataRepository },
    { provide: PlatformRepository, useClass: MockPlatformRepository },
    { provide: AuthProvider, useClass: MockAuthProvider },
  ],
};
