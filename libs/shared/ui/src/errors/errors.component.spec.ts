import '@angular/compiler';
import { signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AUTH_GATEWAY, type AuthGateway } from '@nalunpos/shared/util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenComponent } from './forbidden.component';
import { NotFoundComponent } from './not-found.component';

describe('Errors Components', () => {
  let hasValidAppSession: WritableSignal<boolean>;
  let authGatewayMock: Partial<AuthGateway>;

  beforeEach(async () => {
    hasValidAppSession = signal(false);
    authGatewayMock = {
      hasValidAppSession: hasValidAppSession.asReadonly(),
      logout: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ForbiddenComponent],
      providers: [provideRouter([]), { provide: AUTH_GATEWAY, useValue: authGatewayMock }],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('muestra "Cerrar sesión", oculta "Volver al Dashboard" sin sesión válida para la app y lo muestra cuando sí existe', () => {
    const fixture = TestBed.createComponent(ForbiddenComponent);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const logoutButton = element.querySelector('button[type="button"]') as HTMLButtonElement | null;
    expect(logoutButton?.textContent?.trim()).toBe('Cerrar sesión');
    expect(element.querySelector('a[href="/dashboard"]')).toBeNull();

    logoutButton?.click();
    expect(authGatewayMock.logout).toHaveBeenCalledTimes(1);

    hasValidAppSession.set(true);
    fixture.detectChanges();

    const dashboardLink = element.querySelector('a[href="/dashboard"]');
    expect(dashboardLink?.textContent?.trim()).toBe('Volver al Dashboard');
  });

  it('debe instanciar NotFoundComponent correctamente', () => {
    const comp = new NotFoundComponent();
    expect(comp).toBeDefined();
  });
});
