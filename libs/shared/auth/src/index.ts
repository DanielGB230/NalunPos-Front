// =============================================================================
// @nalunpos/shared/auth — Public API
// Exportaciones públicas de la librería de autenticación compartida.
// =============================================================================

// Roles canónicos y validadores de identidad
export {
  EMPTY_GUID,
  USER_ROLES,
  PLATFORM_ROLES,
  TENANT_ROLES,
  isNonEmptyIdentifier,
  isUserRole,
  isRoleTenantCoherent,
} from './models/user-role.model';
export type { UserRole, PlatformRole, TenantRole } from './models/user-role.model';
export { APP_ALLOWED_ROLES } from './tokens/app-allowed-roles.token';
export { SESSION_CHANGED } from './tokens/session-changed.token';
export type { SessionChangedListener } from './tokens/session-changed.token';

// Contratos de autenticación
export type { LoginRequest, AuthResponse } from './interfaces/auth.interfaces';

// Modelos de dominio de sesión
export { UserSession } from './models/user-session.model';
export { TENANT_PERMISSION_CODES, roleHasPermission } from './models/tenant-permission.model';
export type { TenantPermissionCode } from './models/tenant-permission.model';

// Servicios de autenticación y coordinación de sesión
export { AuthService } from './services/auth.service';
export { AuthApiClient } from './services/auth-api.client';
export { SessionRefreshCoordinator } from './services/session-refresh.coordinator';

// Interceptores HTTP funcionales
export { authTokenInterceptor } from './interceptors/auth-token.interceptor';
export { sessionExpiredInterceptor } from './interceptors/session-expired.interceptor';
export {
  SESSION_RETRIED,
  sessionRefreshInterceptor,
} from './interceptors/session-refresh.interceptor';

// Guards de rutas
export { authGuard, roleGuard } from './guards/auth.guards';
