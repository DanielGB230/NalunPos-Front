import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { BaseLoginComponent } from './base-login.component';
import {
  AUTH_ERROR_CODES,
  AUTH_GATEWAY,
  LOGIN_CONFIG,
  type AppError,
  type AuthGateway,
  type LoginConfig,
} from '@nalunpos/shared/util';

interface LoginHarness {
  readonly config: LoginConfig;
  readonly showPassword: () => boolean;
  togglePasswordVisibility(): void;
  readonly formModel: { set(value: { email: string; password: string }): void };
  readonly isLoading: () => boolean;
  readonly errorMessage: () => string | null;
  readonly isSubmitDisabled: () => boolean;
  readonly retrySecondsRemaining: () => number;
  onSubmit(): Promise<void>;
}

describe('BaseLoginComponent', () => {
  let routerMock: { navigate: ReturnType<typeof vi.fn> };
  let authGatewayMock: Partial<AuthGateway>;

  const mockLoginConfig: LoginConfig = {
    portalTitle: 'Portal Test',
    portalIcon: 'lock',
    editorialSubtitle: 'Subtitle',
    editorialDescription: 'Description',
    emailLabel: 'Email',
    emailPlaceholder: 'test@example.com',
    redirectRoute: '/dashboard',
  };

  function createComponent(): LoginHarness {
    return TestBed.inject(BaseLoginComponent) as unknown as LoginHarness;
  }

  function createFocusTarget(id: string): HTMLElement {
    const element = document.createElement(
      id.startsWith('email') || id.startsWith('password') ? 'input' : 'div',
    );
    element.id = id;
    element.tabIndex = -1;
    document.body.appendChild(element);
    return element;
  }

  beforeEach(() => {
    routerMock = {
      navigate: vi.fn(),
    };

    authGatewayMock = {
      login: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        BaseLoginComponent,
        { provide: Router, useValue: routerMock },
        { provide: AUTH_GATEWAY, useValue: authGatewayMock },
        { provide: LOGIN_CONFIG, useValue: mockLoginConfig },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('debe inicializarse con configuracion y alternar visibilidad de contraseña', () => {
    const comp = createComponent();
    expect(comp.config).toBe(mockLoginConfig);
    expect(comp.showPassword()).toBe(false);

    comp.togglePasswordVisibility();
    expect(comp.showPassword()).toBe(true);
  });

  it('debe enviar credenciales y navegar en login exitoso', async () => {
    authGatewayMock.login = vi.fn().mockReturnValue(of({ token: 'abc' }));
    const comp = createComponent();

    comp.formModel.set({
      email: 'user@example.com',
      password: 'password123',
    });

    await comp.onSubmit();

    expect(authGatewayMock.login).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'password123',
    });
    expect(routerMock.navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it('debe mostrar un mensaje generico ante 401 sin revelar estado de la cuenta', async () => {
    authGatewayMock.login = vi.fn().mockReturnValue(
      throwError(() => ({
        status: 401,
        code: 'Auth.InvalidCredentials',
        message: 'Credenciales de acceso invalidas.',
      })),
    );
    const comp = createComponent();
    comp.formModel.set({ email: 'user@example.com', password: 'password123' });

    await comp.onSubmit();

    expect(comp.errorMessage()).toBe(
      'El correo o la contraseña no son correctos. Verifica tus datos e inténtalo de nuevo.',
    );
  });

  it('debe explicar el 403 de tenant suspendido o inactivo sin jerga interna', async () => {
    authGatewayMock.login = vi.fn().mockReturnValue(
      throwError(() => ({
        status: 403,
        code: 'Tenant.Suspended',
        message:
          'El tenant se encuentra suspendido. El acceso está denegado hasta que sea reactivado por un SuperAdmin.',
      })),
    );
    const comp = createComponent();
    comp.formModel.set({ email: 'user@example.com', password: 'password123' });

    await comp.onSubmit();

    expect(comp.errorMessage()).toContain('empresa');
    expect(comp.errorMessage()).not.toContain('SuperAdmin');
    expect(comp.errorMessage()).not.toContain('tenant');
  });

  it('debe mostrar el mensaje de audiencia cuando el login falla por Auth.AudienceMismatch', async () => {
    const audienceError: AppError = {
      status: 403,
      code: AUTH_ERROR_CODES.AUDIENCE_MISMATCH,
      message: 'No tienes permisos para realizar esta acción.',
    };
    authGatewayMock.login = vi.fn().mockReturnValue(throwError(() => audienceError));
    const comp = createComponent();
    comp.formModel.set({ email: 'user@example.com', password: 'password123' });

    await comp.onSubmit();

    expect(comp.errorMessage()).toBe('Esta cuenta no pertenece a este panel');
  });

  it('debe respetar Retry-After en 429, bloquear el envio y reactivarlo al agotarse', async () => {
    vi.useFakeTimers();
    authGatewayMock.login = vi.fn().mockReturnValue(
      throwError(() => ({
        status: 429,
        code: 'HTTP_429',
        message: 'Se ha superado el límite de peticiones permitido.',
        retryAfterSeconds: 30,
      })),
    );
    const comp = createComponent();
    comp.formModel.set({ email: 'user@example.com', password: 'password123' });

    await comp.onSubmit();

    expect(comp.errorMessage()).toContain('Demasiados intentos');
    expect(comp.retrySecondsRemaining()).toBe(30);
    expect(comp.isSubmitDisabled()).toBe(true);

    vi.advanceTimersByTime(30_000);

    expect(comp.retrySecondsRemaining()).toBe(0);
    expect(comp.isSubmitDisabled()).toBe(false);
    expect(comp.errorMessage()).toBeNull();
  });

  it('no debe enviar dos veces mientras la primera peticion sigue en curso', async () => {
    const pending = new Subject<unknown>();
    authGatewayMock.login = vi.fn().mockReturnValue(pending.asObservable());
    const comp = createComponent();
    comp.formModel.set({ email: 'user@example.com', password: 'password123' });

    await comp.onSubmit();
    await comp.onSubmit();

    expect(authGatewayMock.login).toHaveBeenCalledTimes(1);
  });

  it('debe mover el foco al primer campo invalido cuando la validacion falla', async () => {
    const email = createFocusTarget('email-input');
    createFocusTarget('password-input');
    const comp = createComponent();

    await comp.onSubmit();

    expect(document.activeElement).toBe(email);
  });

  it('debe mover el foco al resumen de error cuando el servidor rechaza el login', async () => {
    const errorSummary = createFocusTarget('login-error');
    authGatewayMock.login = vi
      .fn()
      .mockReturnValue(throwError(() => ({ status: 401, code: 'Auth.InvalidCredentials' })));
    const comp = createComponent();
    comp.formModel.set({ email: 'user@example.com', password: 'password123' });

    await comp.onSubmit();

    expect(document.activeElement).toBe(errorSummary);
  });
});
