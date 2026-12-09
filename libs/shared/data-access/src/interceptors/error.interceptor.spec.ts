// =============================================================================
// errorInterceptor.spec.ts — Unit Tests (Vitest + jsdom)
// =============================================================================

import '@angular/compiler';
import { describe, it, expect, vi } from 'vitest';
import { HttpRequest, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { errorInterceptor } from './error.interceptor';
import { throwError } from 'rxjs';
import type { AppError } from '../models/app-error.model';

describe('errorInterceptor', () => {
  it('debe capturar un error HTTP 400 ProblemDetails y convertirlo a AppError', () => {
    const req = new HttpRequest('GET', '/api/v1/error-test');
    const mockHttpError = new HttpErrorResponse({
      status: 400,
      statusText: 'Bad Request',
      error: {
        type: 'https://tools.ietf.org/html/rfc7231#section-6.5.1',
        title: 'Bad Request',
        status: 400,
        detail: 'El correo electronico ya existe.',
        errors: { Email: ['Email ya registrado'] },
      },
    });

    const nextFn = () => throwError(() => mockHttpError);

    let capturedError: AppError | undefined;

    errorInterceptor(req, nextFn).subscribe({
      next: () => expect.fail('Deberia haber fallado con error HTTP'),
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError).toBeDefined();
    expect(capturedError?.status).toBe(400);
    expect(capturedError?.message).toBe('El correo electronico ya existe.');
    expect(capturedError?.details).toEqual({ Email: ['Email ya registrado'] });
  });

  it('debe retornar mensaje de fallback para 400 cuando no trae ProblemDetails', () => {
    const req = new HttpRequest('GET', '/api/v1/bad-req');
    const mockHttpError = new HttpErrorResponse({
      status: 400,
      statusText: 'Bad Request',
      error: null,
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.status).toBe(400);
    expect(capturedError?.message).toContain('datos inválidos');
  });

  it('debe retornar mensaje amigable de fallback cuando la respuesta de error 500 no trae ProblemDetails', () => {
    const req = new HttpRequest('GET', '/api/v1/server-error');
    const mockHttpError = new HttpErrorResponse({
      status: 500,
      statusText: 'Internal Server Error',
      error: 'Raw server error',
    });

    const nextFn = () => throwError(() => mockHttpError);

    let capturedError: AppError | undefined;

    errorInterceptor(req, nextFn).subscribe({
      next: () => expect.fail('Deberia haber fallado con 500'),
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError).toBeDefined();
    expect(capturedError?.status).toBe(500);
    expect(capturedError?.message).toContain('Error interno del servidor');
  });

  it('debe mapear un error 401 a mensaje de sesion expirada', () => {
    const req = new HttpRequest('GET', '/api/v1/secure');
    const mockHttpError = new HttpErrorResponse({
      status: 401,
      statusText: 'Unauthorized',
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.status).toBe(401);
  });

  it('debe mapear un error 403 a mensaje de acceso no autorizado', () => {
    const req = new HttpRequest('GET', '/api/v1/admin');
    const mockHttpError = new HttpErrorResponse({
      status: 403,
      statusText: 'Forbidden',
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.status).toBe(403);
  });

  it('debe mapear un error 404 a mensaje de recurso no encontrado', () => {
    const req = new HttpRequest('GET', '/api/v1/not-found');
    const mockHttpError = new HttpErrorResponse({
      status: 404,
      statusText: 'Not Found',
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.status).toBe(404);
    expect(capturedError?.message).toContain('no fue encontrado');
  });

  it('debe mapear status 0 a error de conexion de red', () => {
    const req = new HttpRequest('GET', '/api/v1/offline');
    const mockHttpError = new HttpErrorResponse({
      status: 0,
      statusText: 'Unknown Error',
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.status).toBe(0);
  });

  it('debe mapear otros status HTTP a mensaje de error por defecto', () => {
    const req = new HttpRequest('GET', '/api/v1/other');
    const mockHttpError = new HttpErrorResponse({
      status: 503,
      statusText: 'Service Unavailable',
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.status).toBe(503);
    expect(capturedError?.message).toContain('error inesperado');
  });

  it('debe usar HTTP_status cuando problem.code no está presente y usar title cuando detail está vacío', () => {
    const req = new HttpRequest('GET', '/api/v1/no-type');
    const mockHttpError = new HttpErrorResponse({
      status: 422,
      error: {
        title: 'Unprocessable Entity Title',
      },
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.code).toBe('HTTP_422');
    expect(capturedError?.message).toBe('Unprocessable Entity Title');
  });

  it('debe recurrir a getFallbackMessage cuando problem no tiene detail ni title', () => {
    const req = new HttpRequest('GET', '/api/v1/empty-problem');
    const mockHttpError = new HttpErrorResponse({
      status: 400,
      error: {},
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.code).toBe('HTTP_400');
    expect(capturedError?.message).toContain('datos inválidos');
  });

  it('debe usar problem.code "Auth.RefreshTokenInvalid" en un 401 cuando el backend lo expone', () => {
    const req = new HttpRequest('POST', '/api/v1/auth/refresh');
    const mockHttpError = new HttpErrorResponse({
      status: 401,
      statusText: 'Unauthorized',
      error: {
        type: 'https://nalunpos.com/errors/refresh-token-invalid',
        title: 'Unauthorized',
        status: 401,
        code: 'Auth.RefreshTokenInvalid',
      },
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.code).toBe('Auth.RefreshTokenInvalid');
  });

  it('debe usar problem.code "Auth.RefreshConcurrent" en un 409', () => {
    const req = new HttpRequest('POST', '/api/v1/auth/refresh');
    const mockHttpError = new HttpErrorResponse({
      status: 409,
      statusText: 'Conflict',
      error: {
        title: 'Conflict',
        status: 409,
        code: 'Auth.RefreshConcurrent',
      },
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.code).toBe('Auth.RefreshConcurrent');
    expect(capturedError?.status).toBe(409);
  });

  it('debe usar problem.code en un 403 de tenant suspendido', () => {
    const req = new HttpRequest('GET', '/api/v1/warehouses');
    const mockHttpError = new HttpErrorResponse({
      status: 403,
      statusText: 'Forbidden',
      error: {
        title: 'Forbidden',
        status: 403,
        code: 'Tenant.Suspended',
      },
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.code).toBe('Tenant.Suspended');
    expect(capturedError?.status).toBe(403);
  });

  it('no debe exponer el detail del backend en un 403 y debe conservar el code estable', () => {
    const req = new HttpRequest('GET', '/api/v1/warehouses');
    const backendDetail =
      'El tenant se encuentra suspendido. El acceso está denegado hasta que sea reactivado por un SuperAdmin.';
    const mockHttpError = new HttpErrorResponse({
      status: 403,
      statusText: 'Forbidden',
      error: {
        title: 'Forbidden',
        status: 403,
        detail: backendDetail,
        code: 'Tenant.Suspended',
      },
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.status).toBe(403);
    expect(capturedError?.code).toBe('Tenant.Suspended');
    expect(capturedError?.message).toBe('No tienes permisos para realizar esta acción.');
    expect(capturedError?.message).not.toContain('SuperAdmin');
    expect(capturedError?.message).not.toContain(backendDetail);
  });

  it('no debe exponer el detail del backend en un 409 y debe conservar el code estable', () => {
    const req = new HttpRequest('POST', '/api/v1/platform/tenants');
    const backendDetail =
      'Ya existe un tenant con el documento fiscal 20601234567 en el clúster principal.';
    const mockHttpError = new HttpErrorResponse({
      status: 409,
      statusText: 'Conflict',
      error: {
        title: 'Conflict',
        status: 409,
        detail: backendDetail,
        code: 'Tenant.AlreadyExists',
      },
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.status).toBe(409);
    expect(capturedError?.code).toBe('Tenant.AlreadyExists');
    expect(capturedError?.message).toBe(
      'La operación entra en conflicto con el estado actual del recurso.',
    );
    expect(capturedError?.message).not.toContain('20601234567');
    expect(capturedError?.message).not.toContain(backendDetail);
  });

  it('no debe exponer detail ni title del backend en un 500 y debe usar mensaje fijo', () => {
    const req = new HttpRequest('GET', '/api/v1/server-error');
    const backendDetail =
      'System.Data.SqlClient.SqlException: Invalid object name dbo.Tenants at Pos.Infrastructure.';
    const mockHttpError = new HttpErrorResponse({
      status: 500,
      statusText: 'Internal Server Error',
      error: {
        title: 'An unhandled exception occurred while processing the request.',
        status: 500,
        detail: backendDetail,
        code: 'Server.Unhandled',
      },
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.status).toBe(500);
    expect(capturedError?.code).toBe('Server.Unhandled');
    expect(capturedError?.message).toBe('Error interno del servidor. Por favor intenta más tarde.');
    expect(capturedError?.message).not.toContain('SqlException');
    expect(capturedError?.message).not.toContain(backendDetail);
    expect(capturedError?.message).not.toContain('unhandled exception');
  });

  it('no debe exponer detail del backend en un 503 y debe usar el fallback fijo', () => {
    const req = new HttpRequest('GET', '/api/v1/service-unavailable');
    const backendDetail = 'The connection pool for tenant shard 07 is exhausted.';
    const mockHttpError = new HttpErrorResponse({
      status: 503,
      statusText: 'Service Unavailable',
      error: {
        title: 'Service Unavailable',
        status: 503,
        detail: backendDetail,
      },
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.code).toBe('HTTP_503');
    expect(capturedError?.message).toBe('Ocurrió un error inesperado al procesar la solicitud.');
    expect(capturedError?.message).not.toContain('shard 07');
    expect(capturedError?.message).not.toContain(backendDetail);
  });

  it('debe ignorar problem.type y recurrir a HTTP_status cuando problem.code no está presente', () => {
    const req = new HttpRequest('GET', '/api/v1/public');
    const mockHttpError = new HttpErrorResponse({
      status: 400,
      statusText: 'Bad Request',
      error: {
        type: 'https://tools.ietf.org/html/rfc7231#section-6.5.1',
        title: 'Bad Request',
        status: 400,
        detail: 'Solicitud inválida.',
      },
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.code).toBe('HTTP_400');
  });

  it('debe usar HTTP_status cuando la respuesta de error no tiene cuerpo', () => {
    const req = new HttpRequest('GET', '/api/v1/no-body');
    const mockHttpError = new HttpErrorResponse({
      status: 503,
      statusText: 'Service Unavailable',
      error: null,
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.code).toBe('HTTP_503');
    expect(capturedError?.status).toBe(503);
  });

  it('debe propagar Retry-After de un 429 en segundos', () => {
    const req = new HttpRequest('POST', '/api/v1/auth/login');
    const mockHttpError = new HttpErrorResponse({
      status: 429,
      statusText: 'Too Many Requests',
      headers: new HttpHeaders({ 'Retry-After': '45' }),
      error: {
        title: 'Demasiadas solicitudes',
        status: 429,
        detail: 'Se ha superado el límite de peticiones permitido.',
      },
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.status).toBe(429);
    expect(capturedError?.retryAfterSeconds).toBe(45);
  });

  it('debe calcular Retry-After cuando llega como fecha HTTP', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    try {
      const req = new HttpRequest('POST', '/api/v1/auth/login');
      const mockHttpError = new HttpErrorResponse({
        status: 429,
        statusText: 'Too Many Requests',
        headers: new HttpHeaders({ 'Retry-After': 'Thu, 01 Jan 2026 00:01:00 GMT' }),
        error: null,
      });

      let capturedError: AppError | undefined;
      errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
        error: (err: AppError) => {
          capturedError = err;
        },
      });

      expect(capturedError?.retryAfterSeconds).toBe(60);
    } finally {
      vi.useRealTimers();
    }
  });

  it('debe ignorar un Retry-After invalido', () => {
    const req = new HttpRequest('POST', '/api/v1/auth/login');
    const mockHttpError = new HttpErrorResponse({
      status: 429,
      statusText: 'Too Many Requests',
      headers: new HttpHeaders({ 'Retry-After': 'no-es-un-numero' }),
      error: null,
    });

    let capturedError: AppError | undefined;
    errorInterceptor(req, () => throwError(() => mockHttpError)).subscribe({
      error: (err: AppError) => {
        capturedError = err;
      },
    });

    expect(capturedError?.retryAfterSeconds).toBeUndefined();
  });
});
