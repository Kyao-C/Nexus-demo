import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';
import { API_BASE_URL } from '../repositories/repositories';

/**
 * Prépare le contrat HTTP du futur backend : jeton Bearer (Keycloak) + identifiant de tenant.
 * Le serveur DOIT déduire le tenant du jeton et ignorer/valider cet en-tête (jamais de confiance côté client).
 */
export const apiContextInterceptor: HttpInterceptorFn = (req, next) => {
  const base = inject(API_BASE_URL);
  if (!req.url.startsWith(base)) return next(req);
  const auth = inject(AuthService);
  const session = auth.session();
  if (!session) return next(req);
  return next(req.clone({ setHeaders: { Authorization: `Bearer demo.${session.userId}`, 'X-Tenant-Id': session.tenantId ?? '' } }));
};

export const apiErrorInterceptor: HttpInterceptorFn = (req, next) => next(req);
