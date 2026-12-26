// =============================================================================
// session-changed.token.ts — @nalunpos/shared/auth
// Token multi-provider para reaccionar cuando cambia la sesión activa.
// =============================================================================

import { InjectionToken } from '@angular/core';

export type SessionChangedListener = () => void;

/**
 * Notificación de que la sesión cambió de identidad (login/restauración,
 * logout, cambio de tenant o de sesión). No se dispara en un refresh de la
 * misma sesión. Los consumidores se registran con `multi: true`.
 */
export const SESSION_CHANGED = new InjectionToken<readonly SessionChangedListener[]>(
  'SESSION_CHANGED',
);
