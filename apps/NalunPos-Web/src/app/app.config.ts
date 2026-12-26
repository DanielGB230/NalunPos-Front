// =============================================================================
// app.config.ts — NalunPos-Web
// Configuración central de la aplicación (bootstrap).
// Registra: Router, HttpClient, Interceptores, Signal Forms.
// La configuración de runtime (APP_CONFIG) se provee ya resuelta en main.ts.
// =============================================================================

import type { ApplicationConfig } from '@angular/core';
import {
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter, withComponentInputBinding, withViewTransitions } from '@angular/router';
import { provideHttpClient, withInterceptors, withFetch } from '@angular/common/http';
import { appRoutes } from './app.routes';
import {
  APP_ALLOWED_ROLES,
  TENANT_ROLES,
  authTokenInterceptor,
  sessionExpiredInterceptor,
  sessionRefreshInterceptor,
  AuthService,
  SESSION_CHANGED,
} from '@nalunpos/shared/auth';
import {
  correlationIdInterceptor,
  errorInterceptor,
  TenantSettingsApiService,
} from '@nalunpos/shared/data-access';
import { APP_NAV_CONFIG, AUTH_GATEWAY, LOGIN_CONFIG } from '@nalunpos/shared/util';
import { WEB_NAV_CONFIG } from './core/config/nav.config';
import { WEB_LOGIN_CONFIG } from './core/config/login.config';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    // Error handling global
    provideBrowserGlobalErrorListeners(),

    // Router con View Transitions API y binding de inputs en rutas
    provideRouter(appRoutes, withViewTransitions(), withComponentInputBinding()),

    // HTTP Client con Fetch API + interceptores funcionales (orden estricto)
    provideHttpClient(
      withFetch(),
      withInterceptors([
        correlationIdInterceptor, // 1° — Agrega X-Correlation-Id
        sessionExpiredInterceptor, // 2° — 401 de sesión (logout) y 403 (/forbidden)
        sessionRefreshInterceptor, // 3° — 401 protegido: refresh único + reintento
        authTokenInterceptor, // 4° — Agrega Authorization: Bearer <token>
        errorInterceptor, // 5° — Traduce HttpErrorResponse → AppError
      ]),
    ),

    // Configuración compartida de Layout, Navegación y Autenticación
    { provide: APP_NAV_CONFIG, useValue: WEB_NAV_CONFIG },
    { provide: LOGIN_CONFIG, useValue: WEB_LOGIN_CONFIG },
    { provide: APP_ALLOWED_ROLES, useValue: TENANT_ROLES },
    { provide: AUTH_GATEWAY, useExisting: AuthService },

    // Al cambiar la sesión se invalida la caché compartida de configuración del tenant.
    {
      provide: SESSION_CHANGED,
      multi: true,
      useFactory: () => {
        const tenantSettingsApi = inject(TenantSettingsApiService);
        return () => tenantSettingsApi.invalidateCache();
      },
    },

    // Refresh de arranque: restaura la sesión en memoria desde la cookie HttpOnly.
    // Nunca bloquea el arranque si falla (initializeSession completa sin lanzar).
    provideAppInitializer(() => inject(AuthService).initializeSession()),
  ],
};
