import type { BrowserContext, Page, Request, Response } from '@playwright/test';
import {
  expect,
  HAS_REAL_CREDENTIALS,
  MISSING_REAL_CREDENTIALS_MESSAGE,
  REAL_API_URL,
  test,
  type TenantAdminCredentials,
} from './tenant-admin-real.fixture';

interface TrafficEntry {
  readonly method: string;
  readonly url: string;
  readonly status: number;
  readonly requestCookie: string;
  readonly requestAuthorization: string;
  readonly responseSetCookie: string;
}

interface TrafficRecorder {
  readonly resetRefreshCount: () => void;
  readonly refreshCount: () => number;
  readonly rateLimitCount: () => number;
  readonly print: (label: string) => Promise<void>;
}

test.describe('NalunPos-Web real con TenantAdmin aprovisionado por API', () => {
  test.skip(!HAS_REAL_CREDENTIALS, MISSING_REAL_CREDENTIALS_MESSAGE);

  test.beforeEach(async ({ page }) => {
    // Configuración runtime del build de desarrollo; no se intercepta ningún endpoint real.
    await page.route('**/config.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          apiUrl: REAL_API_URL,
          appName: 'NalunPos — Smoke Real Tenant',
          production: false,
        }),
      });
    });
  });

  test('login → recarga con refresh → categorías → logout 204 → refresh 401', async ({
    page,
    context,
    tenantAdmin,
  }) => {
    const recorder = createTrafficRecorder(page);

    await test.step('login real TenantAdmin con cookie HttpOnly y sin tokens en storage', async () => {
      await loginReal(page, tenantAdmin);

      await expect
        .poll(async () => (await context.cookies()).some((cookie) => cookie.name === 'nalunpos_rt'))
        .toBe(true);

      const refreshCookie = await readRefreshCookie(context);
      expect(refreshCookie.httpOnly).toBe(true);
      expect(refreshCookie.sameSite).toBe('Strict');
      expect(refreshCookie.path).toBe('/api/v1/auth');
      expect(await page.evaluate(() => document.cookie)).not.toContain('nalunpos_rt');

      // Se inspecciona el storage únicamente para AFIRMAR que no contiene tokens.
      const tokenKeys = await page.evaluate(() => {
        const isTokenKey = (key: string): boolean => key.toLowerCase().includes('token');
        return [...Object.keys(window.sessionStorage), ...Object.keys(window.localStorage)].filter(
          isTokenKey,
        );
      });
      expect(tokenKeys).toEqual([]);
    });

    await test.step('recarga: exactamente un POST /auth/refresh y cookie rotada', async () => {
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
      await expect(page.getByText(tenantAdmin.email).first()).toBeVisible();
      expect((await readRefreshCookie(context)).value).not.toBe(cookieBefore);
    });

    await test.step('ruta protegida del tenant responde 200 con el token restaurado', async () => {
      const categoriesResponse = page.waitForResponse(
        (response) =>
          response.url().includes('/api/v1/categories') &&
          response.request().method() === 'GET' &&
          response.status() === 200,
      );

      await page.getByRole('button', { name: 'INVENTARIO & RECETAS' }).click();
      await page.locator('a[href="/categorias"]:visible').first().click();

      expect((await categoriesResponse).status()).toBe(200);
      await expect(page).toHaveURL(/\/categorias/);
      await expect(page.locator('body')).toContainText('Categorías');
      await expect(page).not.toHaveURL(/\/login|\/forbidden/);
    });

    await test.step('logout 204, cookie eliminada y refresh posterior 401', async () => {
      await page.waitForLoadState('networkidle');

      const logoutResponse = page.waitForResponse(
        (response) =>
          response.url().includes('/api/v1/auth/logout') && response.request().method() === 'POST',
      );

      await page.locator('header button').filter({ hasText: tenantAdmin.email }).first().click();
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
      `NalunPos-Web 4200 · ${tenantAdmin.email} · login → recarga → categorías → logout → refresh 401`,
    );
    expect(recorder.rateLimitCount()).toBe(0);
  });
});

async function loginReal(page: Page, credentials: TenantAdminCredentials): Promise<void> {
  await page.goto('/login');
  await page.fill('#email-input', credentials.email);
  await page.fill('#password-input', credentials.password);

  const loginResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/auth/login') && response.request().method() === 'POST',
  );
  await page.click('button[type="submit"]');

  expect((await loginResponse).status()).toBe(200);
  await expect(page).toHaveURL(/\/dashboard/);
}

async function readRefreshCookie(context: BrowserContext) {
  const refreshCookie = (await context.cookies()).find((cookie) => cookie.name === 'nalunpos_rt');
  expect(refreshCookie).toBeDefined();
  if (refreshCookie === undefined) {
    throw new Error('La cookie nalunpos_rt no está presente en el contexto.');
  }
  return refreshCookie;
}

/** Registra tráfico crudo de autenticación y categorías con secretos enmascarados. */
function createTrafficRecorder(page: Page): TrafficRecorder {
  const entries: TrafficEntry[] = [];
  const pending: Promise<void>[] = [];
  let refreshRequests = 0;
  let rateLimited = 0;

  const isAuthUrl = (url: string): boolean => url.includes('/api/v1/auth/');
  const isRelevantUrl = (url: string): boolean =>
    isAuthUrl(url) || url.includes('/api/v1/categories');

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
