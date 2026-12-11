// =============================================================================
// AuthService — Librería Compartida: libs/shared/auth
// Responsabilidad: estado de autenticación (Signal-First) y orquestación del
// ciclo de sesión contra AuthApiClient. La sesión vive SOLO en memoria.
// ADR-0002: Signals nativos en lugar de NgRx.
// ADR-0012: Access token en memoria + refresh token en cookie HttpOnly.
// =============================================================================

import { Injectable, computed, inject, signal, type Signal } from '@angular/core';
import { Router } from '@angular/router';
import type { AppError } from '@nalunpos/shared/data-access';
import { AUTH_ERROR_CODES } from '@nalunpos/shared/util';
import { EMPTY, catchError, map, of, switchMap, throwError, type Observable } from 'rxjs';
import type { AuthResponse, LoginRequest } from '../interfaces/auth.interfaces';
import { isRoleTenantCoherent, isUserRole, type UserRole } from '../models/user-role.model';
import { UserSession } from '../models/user-session.model';
import { APP_ALLOWED_ROLES } from '../tokens/app-allowed-roles.token';
import { AuthApiClient } from './auth-api.client';
import { SessionRefreshCoordinator } from './session-refresh.coordinator';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly authApi = inject(AuthApiClient);
  private readonly sessionRefresh = inject(SessionRefreshCoordinator);
  private readonly router = inject(Router);
  private readonly allowedRoles = inject(APP_ALLOWED_ROLES, { optional: true });

  // ─── Estado de la sesión (Signal-First, solo memoria) ─────────────────────
  private readonly _currentUser = signal<UserSession | null>(null);

  readonly currentUser: Signal<UserSession | null> = this._currentUser.asReadonly();
  readonly isAuthenticated: Signal<boolean> = computed(() => {
    const user = this._currentUser();
    return user !== null && !user.isExpired;
  });
  readonly hasValidAppSession: Signal<boolean> = computed(() => {
    if (!this.isAuthenticated()) {
      return false;
    }

    const user = this._currentUser();
    if (
      user === null ||
      !isUserRole(user.role) ||
      !isRoleTenantCoherent(user.role, user.tenantId)
    ) {
      return false;
    }

    if (this.allowedRoles === null) {
      return true;
    }

    return this.allowedRoles.includes(user.role);
  });
  readonly userRole: Signal<UserRole | null> = computed(() => this._currentUser()?.role ?? null);
  readonly tenantId: Signal<string | null> = computed(() => this._currentUser()?.tenantId ?? null);
  readonly token: Signal<string | null> = computed(() => this._currentUser()?.token ?? null);

  /**
   * Retorna el token de autenticación en memoria de la sesión activa, o null si no existe.
   * La fuente de verdad reactiva es el Signal en memoria.
   */
  getToken(): string | null {
    return this._currentUser()?.token ?? null;
  }

  // ─── Login ─────────────────────────────────────────────────────────────────
  login(credentials: LoginRequest): Observable<AuthResponse> {
    return this.authApi.login(credentials).pipe(
      switchMap((response) => {
        const session = UserSession.fromAuthResponse(response);
        if (!session) {
          return throwError(() => this.createInvalidSessionError());
        }

        this._currentUser.set(session);
        return of(response);
      }),
    );
  }

  // ─── Inicialización de sesión al arranque ──────────────────────────────────
  initializeSession(): Observable<void> {
    return this.refreshSession().pipe(
      catchError(() => {
        this._currentUser.set(null);
        return of(undefined);
      }),
    );
  }

  // ─── Refresh de sesión ─────────────────────────────────────────────────────
  /**
   * Renueva la sesión contra el backend validando la respuesta de forma fail-closed.
   * Los errores se propagan al llamador; quien decide limpiar la sesión es el consumidor.
   */
  refreshSession(): Observable<void> {
    return this.sessionRefresh.refresh().pipe(
      switchMap((response) => {
        const session = UserSession.fromAuthResponse(response);
        if (!session) {
          return throwError(() => this.createInvalidSessionError());
        }

        this._currentUser.set(session);
        return of(undefined);
      }),
    );
  }

  /**
   * Garantiza una sesión vigente antes de activar una ruta protegida.
   * - Sesión vigente: true sin refresh.
   * - Sesión presente con token vencido: refresh; éxito → true, fallo → limpia y false.
   * - Sin sesión: false.
   */
  ensureValidSession(): Observable<boolean> {
    if (this.isAuthenticated()) {
      return of(true);
    }

    if (this._currentUser() === null) {
      return of(false);
    }

    return this.refreshSession().pipe(
      map(() => true),
      catchError(() => {
        this._currentUser.set(null);
        return of(false);
      }),
    );
  }

  // ─── Logout ────────────────────────────────────────────────────────────────
  logout(): void {
    this._currentUser.set(null);
    this.router.navigate(['/login']);
    this.authApi
      .logout()
      .pipe(catchError(() => EMPTY))
      .subscribe();
  }

  // ─── Privados ──────────────────────────────────────────────────────────────
  private createInvalidSessionError(): AppError {
    return {
      code: AUTH_ERROR_CODES.INVALID_SESSION,
      message: 'No fue posible iniciar sesión. Verifica tus credenciales e intenta de nuevo.',
      status: 401,
    };
  }
}
