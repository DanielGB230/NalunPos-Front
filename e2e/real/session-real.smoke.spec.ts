// =============================================================================
// Smoke REAL de sesión contra NalunPos-Api local (sin mocks de red).
// Solo se ejecuta con E2E_REAL=1 y credenciales por variables de entorno.
// La suite por defecto (npm run e2e) no incluye este proyecto ni este archivo.
//
// Se ejecuta desde 4201 sirviendo NalunPos-Admin-Web con el SuperAdmin existente.
// El origen 4200 queda reservado para NalunPos-Web y su TenantAdmin aprovisionado
// por API en e2e/real/web-session-real.smoke.spec.ts.
//
// Se agrupan los casos en dos pruebas porque NalunPos-Api limita login/refresh/
// logout a 10 peticiones por minuto y por IP (AuthPolicy): cuatro pruebas
// independientes agotan la cuota y devuelven 429. Cada prueba deja constancia
// cruda (con secretos enmascarados) de las peticiones y respuestas observadas.
// =============================================================================

import { randomBytes } from 'node:crypto';
import {
  test,
  expect,
  type BrowserContext,
  type Page,
  type Request,
  type Response,
} from '@playwright/test';

const REAL_EMAIL = process.env['E2E_REAL_EMAIL'] ?? '';
const REAL_PASSWORD = process.env['E2E_REAL_PASSWORD'] ?? '';
const REAL_API_URL = process.env['E2E_REAL_API_URL'] ?? '';
const HAS_REAL_CREDENTIALS = REAL_EMAIL !== '' && REAL_PASSWORD !== '' && REAL_API_URL !== '';

const MISSING_ENV_MESSAGE =
  'Smoke real omitido: define E2E_REAL_EMAIL, E2E_REAL_PASSWORD y E2E_REAL_API_URL. ' +
  'Procedimiento: docs/guides/e2e-real-smoke.md';

type RealWindow = Window & { __nalunposRealCorruptTenants?: boolean };

interface TrafficEntry {
  readonly method: string;
  readonly url: string;
  readonly status: number;
  readonly requestCookie: string;
  readonly requestAuthorization: string;
  readonly responseSetCookie: string;
}

interface TrafficRecorder {
  readonly entries: TrafficEntry[];
  readonly flush: () => Promise<void>;
  readonly resetRefreshCount: () => void;
  readonly refreshCount: () => number;
  readonly rateLimitCount: () => number;
  readonly print: (label: string) => Promise<void>;
}

test.describe('Sesión real contra NalunPos-Api (cookie HttpOnly cross-origin)', () => {
  test.skip(!HAS_REAL_CREDENTIALS, MISSING_ENV_MESSAGE);

  test.beforeEach(async ({ page }) => {
    // El build de desarrollo no incluye /config.json: se inyecta la configuración
    // de runtime para apuntar a la API local. No se intercepta ningún endpoint.
    await page.route('**/config.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          apiUrl: REAL_API_URL,
          appName: 'NalunPos — Smoke Real',
          production: false,
        }),
      });
    });

    // Permite manipular el Authorization de una única petición protegida para
    // simular un access token inválido sin tocar el código de producción.
    await page.addInitScript(() => {
      const realWindow = window as RealWindow;
      const originalFetch = realWindow.fetch.bind(realWindow);

      realWindow.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof Request
              ? input.url
              : input.toString();

        if (
          realWindow.__nalunposRealCorruptTenants === true &&
          url.includes('/api/v1/platform/tenants')
        ) {
          realWindow.__nalunposRealCorruptTenants = false;
          const headers = new Headers(
            init?.headers ?? (input instanceof Request ? input.headers : undefined),
          );
          headers.set('Authorization', 'Bearer token-manipulado-e2e');
          return originalFetch(input, { ...init, headers });
        }

        return originalFetch(input, init);
      };
    });
  });

  test('a) login real emite cookie HttpOnly sin storage y c) logout la revoca', async ({
    page,
    context,
  }) => {
    const recorder = createTrafficRecorder(page);

    await test.step('a) login real: cookie HttpOnly, SameSite=Strict y Path del contrato', async () => {
      await loginReal(page);

      await expect
        .poll(async () => (await context.cookies()).some((cookie) => cookie.name === 'nalunpos_rt'))
        .toBe(true);

      const refreshCookie = await readRefreshCookie(context);
      expect(refreshCookie.httpOnly).toBe(true);
      expect(refreshCookie.sameSite).toBe('Strict');
      expect(refreshCookie.path).toBe('/api/v1/auth');

      const documentCookie = await page.evaluate(() => document.cookie);
      expect(documentCookie).not.toContain('nalunpos_rt');

      // Se inspecciona el storage únicamente para AFIRMAR que no contiene tokens.
      const tokenKeys = await page.evaluate(() => {
        const isTokenKey = (key: string): boolean => key.toLowerCase().includes('token');
        return [...Object.keys(window.sessionStorage), ...Object.keys(window.localStorage)].filter(
          isTokenKey,
        );
      });
      expect(tokenKeys).toEqual([]);
    });

    await test.step('recarga real: exactamente un POST /auth/refresh y cookie rotada', async () => {
      const cookieBefore = (await readRefreshCookie(context)).value;
      recorder.resetRefreshCount();

      const refreshResponse = page.waitForResponse(
        (response) =>
          response.url().includes('/api/v1/auth/refresh') && response.request().method() === 'POST',
      );

      await page.reload();

      expect((await refreshResponse).status()).toBe(200);
      expect(recorder.refreshCount()).toBe(1);
      await expect(page).toHaveURL(/\/dashboard/);
      await expect(page.getByText(REAL_EMAIL).first()).toBeVisible();

      const cookieAfter = (await readRefreshCookie(context)).value;
      expect(cookieAfter).not.toBe(cookieBefore);
    });

    await test.step('ruta protegida real accesible con el access token restaurado', async () => {
      const tenantsResponse = page.waitForResponse(
        (response) =>
          response.url().includes('/api/v1/platform/tenants') && response.status() === 200,
      );

      await page.locator('a[href="/tenants"]:visible').first().click();

      expect((await tenantsResponse).status()).toBe(200);
      await expect(page).toHaveURL(/\/tenants/);
      await expect(page).not.toHaveURL(/\/login/);
    });

    await test.step('c) logout real 204, cookie eliminada y refresh posterior falla', async () => {
      await page.waitForLoadState('networkidle');

      const logoutResponse = page.waitForResponse(
        (response) =>
          response.url().includes('/api/v1/auth/logout') && response.request().method() === 'POST',
      );

      await page.locator('header button').filter({ hasText: REAL_EMAIL }).first().click();
      await page.getByRole('button', { name: 'Cerrar Sesión' }).click();

      expect((await logoutResponse).status()).toBe(204);
      await expect(page).toHaveURL(/\/login/);

      await expect
        .poll(async () => (await context.cookies()).some((cookie) => cookie.name === 'nalunpos_rt'))
        .toBe(false);

      recorder.resetRefreshCount();
      const failedRefresh = page.waitForResponse(
        (response) =>
          response.url().includes('/api/v1/auth/refresh') && response.request().method() === 'POST',
      );

      await page.reload();

      expect((await failedRefresh).status()).toBe(401);
      expect(recorder.refreshCount()).toBe(1);
      await expect(page).toHaveURL(/\/login/);
      await expect(page.locator('#email-input')).toBeVisible();
    });

    await recorder.print(
      'Admin-Web 4201 · login → recarga → ruta protegida → logout → refresh fallido',
    );
    expect(recorder.rateLimitCount()).toBe(0);
  });

  test('b) F5 restaura la sesión con refresh real 200 y d) 401 protegido reintenta 200', async ({
    page,
    context,
  }) => {
    const recorder = createTrafficRecorder(page);

    await loginReal(page);
    await page.waitForLoadState('networkidle');

    await test.step('b) F5 en ruta protegida restaura la sesión con POST /auth/refresh 200', async () => {
      const cookieBefore = (await readRefreshCookie(context)).value;
      recorder.resetRefreshCount();

      const refreshResponse = page.waitForResponse(
        (response) =>
          response.url().includes('/api/v1/auth/refresh') && response.request().method() === 'POST',
      );

      await page.reload();

      expect((await refreshResponse).status()).toBe(200);
      expect(recorder.refreshCount()).toBe(1);
      await expect(page).toHaveURL(/\/dashboard/);
      await expect(page).not.toHaveURL(/\/login/);
      await expect(page.getByText(REAL_EMAIL).first()).toBeVisible();

      const cookieAfter = (await readRefreshCookie(context)).value;
      expect(cookieAfter).not.toBe(cookieBefore);
    });

    await test.step('d) 401 protegido dispara refresh real y un único reintento 200', async () => {
      recorder.resetRefreshCount();

      const firstAttempt = page.waitForResponse(
        (response) =>
          response.url().includes('/api/v1/platform/tenants') && response.status() === 401,
      );
      const refreshResponse = page.waitForResponse(
        (response) =>
          response.url().includes('/api/v1/auth/refresh') && response.request().method() === 'POST',
      );

      await page.evaluate(() => {
        (window as RealWindow).__nalunposRealCorruptTenants = true;
      });

      await page.locator('a[href="/tenants"]:visible').first().click();

      expect((await firstAttempt).status()).toBe(401);
      expect((await refreshResponse).status()).toBe(200);
      expect(recorder.refreshCount()).toBe(1);

      const retriedAttempt = page.waitForResponse(
        (response) =>
          response.url().includes('/api/v1/platform/tenants') && response.status() === 200,
      );
      expect((await retriedAttempt).status()).toBe(200);

      await expect(page).toHaveURL(/\/tenants/);
      await expect(page).not.toHaveURL(/\/login/);
    });

    await recorder.print('Admin-Web 4201 · F5 con refresh y 401 protegido con reintento único');
    expect(recorder.rateLimitCount()).toBe(0);
  });
});

test.describe('Admin-Web · Alta real de tenant desde formulario', () => {
  test.skip(!HAS_REAL_CREDENTIALS, MISSING_ENV_MESSAGE);

  test.beforeEach(async ({ page }) => {
    // Configuración runtime del build de desarrollo; no se intercepta ningún endpoint real.
    await page.route('**/config.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          apiUrl: REAL_API_URL,
          appName: 'NalunPos — Smoke Real Admin',
          production: false,
        }),
      });
    });
  });

  test('login SuperAdmin → formulario → verificación en lista → limpieza', async ({
    page,
    context,
    request,
  }) => {
    const recorder = createTrafficRecorder(page);

    const suffix = randomBytes(6).toString('hex');
    const tenantName = `E2E Tenant Admin ${suffix}`;
    const documentNumber = `E2E-${suffix}`;
    const adminEmail = `tenant-admin-${suffix}@e2e.local`;
    const adminPassword = `T${randomBytes(12).toString('base64url')}9!`;
    let tenantId: string | undefined;

    try {
      await test.step('login real SuperAdmin con cookie HttpOnly y sin tokens en storage', async () => {
        await loginReal(page);

        await expect
          .poll(async () =>
            (await context.cookies()).some((cookie) => cookie.name === 'nalunpos_rt'),
          )
          .toBe(true);

        const refreshCookie = await readRefreshCookie(context);
        expect(refreshCookie.httpOnly).toBe(true);
        expect(refreshCookie.sameSite).toBe('Strict');
        expect(refreshCookie.path).toBe('/api/v1/auth');

        const documentCookie = await page.evaluate(() => document.cookie);
        expect(documentCookie).not.toContain('nalunpos_rt');

        // Se inspecciona el storage únicamente para AFIRMAR que no contiene tokens.
        const tokenKeys = await page.evaluate(() => {
          const isTokenKey = (key: string): boolean => key.toLowerCase().includes('token');
          return [
            ...Object.keys(window.sessionStorage),
            ...Object.keys(window.localStorage),
          ].filter(isTokenKey);
        });
        expect(tokenKeys).toEqual([]);
      });

      await test.step('abrir el modal real de alta de tenant', async () => {
        await page.locator('a[href="/tenants"]:visible').first().click();
        await expect(page).toHaveURL(/\/tenants/);
        await expect(page.locator('table')).toBeVisible();

        await page.getByRole('button', { name: 'Nuevo Tenant' }).click();
        await expect(page.locator('mat-dialog-container #tenant-name')).toBeVisible();
        await waitForDialogFormBinding(page);
      });

      await test.step('llenar y enviar el formulario contra la API viva', async () => {
        await page.fill('#tenant-name', tenantName);
        // Si el enlace [formField] ya está activo, el modelo conserva el valor;
        // un desenlace tardío lo sobrescribiría con la cadena vacía.
        await expect(page.locator('#tenant-name')).toHaveValue(tenantName);
        await page.fill('#tenant-document-number', documentNumber);
        await page.selectOption('#tenant-base-currency', 'PEN');
        await expect(page.locator('#tenant-base-currency')).toHaveValue('PEN');
        await page.fill('#tenant-admin-email', adminEmail);
        await page.fill('#tenant-admin-password', adminPassword);

        const createResponsePromise = page.waitForResponse(
          (response) =>
            response.url().includes('/api/v1/platform/tenants') &&
            response.request().method() === 'POST',
        );
        await page.locator('mat-dialog-container form button[type="submit"]').click();
        const createResponse = await createResponsePromise;
        expect(createResponse.status()).toBe(201);

        const createdBody = (await createResponse.json()) as unknown;
        expect(typeof createdBody).toBe('string');
        tenantId = createdBody as string;
        expect(tenantId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

        await expect(
          page.getByText(`El tenant ${tenantName} fue aprovisionado exitosamente.`),
        ).toBeVisible({ timeout: 10000 });
      });

      await test.step('verificar el tenant creado en la lista real', async () => {
        const row = page.locator('table tbody tr').filter({ hasText: tenantName });
        await expect(row).toHaveCount(1, { timeout: 10000 });
        // La tabla aplica `text-transform: uppercase` al identificador fiscal,
        // por lo que `innerText` (base de las aserciones de texto de Playwright)
        // lo devuelve en mayúsculas aunque el dato se envíe en minúsculas.
        await expect(row).toContainText(documentNumber.toUpperCase());
        await expect(row).toContainText('Aprovisionando');
      });
    } finally {
      await test.step('limpieza: activar y suspender el tenant creado vía API real', async () => {
        if (tenantId === undefined) {
          return;
        }

        const loginResponse = await request.post(`${REAL_API_URL}/api/v1/auth/login`, {
          data: { email: REAL_EMAIL, password: REAL_PASSWORD },
        });
        expect(loginResponse.status()).toBe(200);
        const { token } = (await loginResponse.json()) as { token: string };
        const headers = { Authorization: `Bearer ${token}` };

        // PendingProvisioning → Suspended no es una transición válida:
        // se activa primero y se suspende después para dejar el tenant inoperativo.
        const activateResponse = await request.patch(
          `${REAL_API_URL}/api/v1/platform/tenants/${tenantId}/status`,
          { headers, data: { isActive: true } },
        );
        expect(activateResponse.status()).toBe(200);

        const suspendResponse = await request.patch(
          `${REAL_API_URL}/api/v1/platform/tenants/${tenantId}/status`,
          { headers, data: { isActive: false } },
        );
        expect(suspendResponse.status()).toBe(200);

        console.log(`[real] Limpieza completada: tenantId=${tenantId} (activado y suspendido)`);
      });
    }

    await recorder.print('Admin-Web 4201 · alta de tenant desde formulario + limpieza');
    expect(recorder.rateLimitCount()).toBe(0);
  });
});

async function loginReal(page: Page): Promise<void> {
  await page.goto('/login');
  await page.fill('#email-input', REAL_EMAIL);
  await page.fill('#password-input', REAL_PASSWORD);

  const loginResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/auth/login') && response.request().method() === 'POST',
  );
  await page.click('button[type="submit"]');

  expect((await loginResponse).status()).toBe(200);
  await expect(page).toHaveURL(/\/dashboard/);
}

/**
 * Espera a que la aplicación zoneless complete el primer ciclo de detección de
 * cambios posterior a la apertura de un diálogo.
 *
 * Angular Material crea el componente del modal y su DOM queda visible antes de
 * que el planificador zoneless ejecute el tick en el que Signal Forms enlaza el
 * control de cada `[formField]` (creación diferida vía `controlCreate`). Si se
 * escribe dentro de esa ventana, el evento `input` alcanza un `FormField` cuyo
 * input obligatorio `field` todavía no tiene valor (NG0950) y la pulsación se
 * pierde; el tick posterior además reescribe el control con el modelo vacío.
 * El planificador agenda ese tick con `requestAnimationFrame`, de modo que dos
 * frames más un macrotask garantizan que ya se ejecutó.
 */
/**
 * Espera a que Signal Forms complete su primer renderizado dentro del overlay.
 * `MatDialog` expone el `<input>` antes de que `[formField]` aplique su efecto
 * modelo → DOM; escribir en esa ventana dispara NG0950 y el tick posterior
 * sobrescribe el valor. Es una limitación de framework, no un defecto de
 * producto: ver ADR 0018. Dos rAF más una macrotarea garantizan que los efectos
 * de renderizado ya corrieron, sin `sleep` dependientes del reloj.
 */
async function waitForDialogFormBinding(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)));
      }),
  );
}

async function readRefreshCookie(context: BrowserContext) {
  const refreshCookie = (await context.cookies()).find((cookie) => cookie.name === 'nalunpos_rt');
  expect(refreshCookie).toBeDefined();
  if (refreshCookie === undefined) {
    throw new Error('La cookie nalunpos_rt no está presente en el contexto.');
  }
  return refreshCookie;
}

/**
 * Registra el tráfico crudo de autenticación (y de la ruta protegida usada en
 * el smoke) enmascarando todo secreto salvo sus primeros 6 caracteres.
 */
function createTrafficRecorder(page: Page): TrafficRecorder {
  const entries: TrafficEntry[] = [];
  const pending: Promise<void>[] = [];
  let refreshRequests = 0;
  let rateLimited = 0;

  const isAuthUrl = (url: string): boolean => url.includes('/api/v1/auth/');
  const isRelevantUrl = (url: string): boolean =>
    isAuthUrl(url) || url.includes('/api/v1/platform/tenants');

  page.on('response', (response: Response) => {
    const request: Request = response.request();
    const url = response.url();
    if (!isRelevantUrl(url)) {
      return;
    }

    if (isAuthUrl(url) && request.method() === 'POST' && url.includes('/auth/refresh')) {
      refreshRequests += 1;
    }
    if (isAuthUrl(url) && response.status() === 429) {
      rateLimited += 1;
    }

    pending.push(
      (async () => {
        const requestHeaders = await request.allHeaders();
        const responseHeaders = await response.allHeaders();
        entries.push({
          method: request.method(),
          url,
          status: response.status(),
          requestCookie: maskCookieHeader(requestHeaders['cookie']),
          requestAuthorization: maskAuthorization(requestHeaders['authorization']),
          responseSetCookie: maskSetCookieHeader(responseHeaders['set-cookie']),
        });
      })(),
    );
  });

  return {
    entries,
    flush: async () => {
      await Promise.all(pending);
    },
    resetRefreshCount: () => {
      refreshRequests = 0;
    },
    refreshCount: () => refreshRequests,
    rateLimitCount: () => rateLimited,
    print: async (label: string) => {
      await Promise.all(pending);
      console.log(`[real] Evidencia cruda (secretos enmascarados) — ${label}`);
      for (const entry of entries) {
        console.log(`[real] ${entry.method} ${entry.url} -> ${entry.status}`);
        console.log(`[real]   request.cookie: ${entry.requestCookie}`);
        console.log(`[real]   request.authorization: ${entry.requestAuthorization}`);
        console.log(`[real]   response.set-cookie: ${entry.responseSetCookie}`);
      }
      console.log(`[real] POST /auth/refresh contabilizados: ${refreshRequests}`);
      console.log(`[real] Respuestas 429: ${rateLimited}`);
    },
  };
}

function maskSecret(value: string): string {
  return value.length === 0 ? '(vacío)' : `${value.slice(0, 6)}***`;
}

function maskCookieHeader(header: string | undefined): string {
  if (header === undefined || header === '') {
    return '(ausente)';
  }
  return header
    .split(/;\s*/)
    .map((part) => {
      const separator = part.indexOf('=');
      if (separator === -1) {
        return part;
      }
      return `${part.slice(0, separator + 1)}${maskSecret(part.slice(separator + 1))}`;
    })
    .join('; ');
}

function maskSetCookieHeader(header: string | undefined): string {
  if (header === undefined || header === '') {
    return '(ausente)';
  }
  return header
    .split('\n')
    .map((line) => {
      const separator = line.indexOf('=');
      const terminator = line.indexOf(';');
      const valueEnd = terminator === -1 ? line.length : terminator;
      if (separator === -1 || separator > valueEnd) {
        return line;
      }
      return `${line.slice(0, separator + 1)}${maskSecret(line.slice(separator + 1, valueEnd))}${line.slice(valueEnd)}`;
    })
    .join('\n');
}

function maskAuthorization(header: string | undefined): string {
  if (header === undefined || header === '') {
    return '(ausente)';
  }
  const [scheme, ...rest] = header.split(' ');
  return rest.length === 0 ? maskSecret(header) : `${scheme} ${maskSecret(rest.join(' '))}`;
}
