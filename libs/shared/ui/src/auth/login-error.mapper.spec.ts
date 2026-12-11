import { AUTH_ERROR_CODES, type AppError } from '@nalunpos/shared/util';
import { describe, expect, it } from 'vitest';
import {
  LOGIN_AUDIENCE_MISMATCH_MESSAGE,
  LOGIN_AUDIENCE_UNRESOLVED_MESSAGE,
  mapLoginError,
} from './login-error.mapper';

describe('login-error.mapper', () => {
  it('mapea un 401 generico sin exponer el detalle del backend', () => {
    const view = mapLoginError({
      status: 401,
      code: 'Auth.InvalidCredentials',
      message: 'Credenciales de acceso invalidas.',
    });

    expect(view.kind).toBe('invalid-credentials');
    expect(view.message).toBe(
      'El correo o la contraseña no son correctos. Verifica tus datos e inténtalo de nuevo.',
    );
    expect(view.message).not.toContain('Credenciales de acceso invalidas');
  });

  it('mapea cualquier 401 al mismo mensaje (usuario inexistente, inactivo o bloqueado)', () => {
    const messages = ['Usuario bloqueado', 'Usuario inactivo', 'No existe'];

    for (const message of messages) {
      expect(mapLoginError({ status: 401, message }).message).toBe(
        'El correo o la contraseña no son correctos. Verifica tus datos e inténtalo de nuevo.',
      );
    }
  });

  it('mapea el fallo local de sesion invalida sin confundirlo con credenciales', () => {
    const view = mapLoginError({
      status: 401,
      code: 'AUTH_INVALID_SESSION',
      message: 'No fue posible iniciar sesión. Verifica tus credenciales e intenta de nuevo.',
    });

    expect(view.kind).toBe('invalid-session');
    expect(view.message).toBe(
      'No fue posible iniciar sesión. Verifica tus credenciales e intenta de nuevo.',
    );
  });

  it('mapea el 403 de tenant a un mensaje comprensible y sin jerga interna', () => {
    const view = mapLoginError({
      status: 403,
      code: 'Tenant.Suspended',
      message:
        'El tenant se encuentra suspendido. El acceso está denegado hasta que sea reactivado por un SuperAdmin.',
    });

    expect(view.kind).toBe('tenant-access');
    expect(view.message).toBe(
      'El acceso de tu empresa está suspendido o pendiente de activación. Contacta al administrador de tu organización.',
    );
    expect(view.message).not.toContain('SuperAdmin');
    expect(view.message).not.toContain('tenant');
  });

  it('mapea el 403 tenant not active igual que el suspendido', () => {
    const view = mapLoginError({ status: 403, code: AUTH_ERROR_CODES.TENANT_NOT_ACTIVE });

    expect(view.kind).toBe('tenant-access');
    expect(view.message).toContain('suspendido o pendiente de activación');
  });

  it('mapea Auth.AudienceMismatch (403) y Auth.AudienceUnresolved (400) vía AppError tipado', () => {
    const mismatchError: AppError = {
      status: 403,
      code: AUTH_ERROR_CODES.AUDIENCE_MISMATCH,
      message: 'No tienes permisos para realizar esta acción.',
    };
    const unresolvedError: AppError = {
      status: 400,
      code: AUTH_ERROR_CODES.AUDIENCE_UNRESOLVED,
      message: 'Origin inválido.',
    };

    const mismatchView = mapLoginError(mismatchError);
    expect(mismatchView.kind).toBe('audience-mismatch');
    expect(mismatchView.message).toBe(LOGIN_AUDIENCE_MISMATCH_MESSAGE);

    const unresolvedView = mapLoginError(unresolvedError);
    expect(unresolvedView.kind).toBe('audience-unresolved');
    expect(unresolvedView.message).toBe(LOGIN_AUDIENCE_UNRESOLVED_MESSAGE);
  });

  it('mapea el 429 con Retry-After del servidor', () => {
    const view = mapLoginError({
      status: 429,
      code: 'HTTP_429',
      message: 'Se ha superado el límite de peticiones permitido.',
      retryAfterSeconds: 42,
    });

    expect(view.kind).toBe('rate-limited');
    expect(view.retryAfterSeconds).toBe(42);
    expect(view.message).toContain('Demasiados intentos');
    expect(view.message).not.toContain('límite de peticiones permitido');
  });

  it('usa 60 segundos por defecto si el 429 no trae Retry-After', () => {
    const view = mapLoginError({ status: 429 });

    expect(view.retryAfterSeconds).toBe(60);
    expect(view.message).toContain('Demasiados intentos');
  });

  it('mapea el fallo de red y los errores desconocidos a mensajes propios', () => {
    expect(mapLoginError({ status: 0 }).kind).toBe('network');
    expect(mapLoginError({ status: 500 }).kind).toBe('unknown');
    expect(mapLoginError(null).kind).toBe('unknown');
  });
});
