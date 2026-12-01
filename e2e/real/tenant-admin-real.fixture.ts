import { randomBytes } from 'node:crypto';
import { request as apiRequest, test as base } from '@playwright/test';

const REAL_EMAIL = process.env['E2E_REAL_EMAIL'] ?? '';
const REAL_PASSWORD = process.env['E2E_REAL_PASSWORD'] ?? '';

export const REAL_API_URL = process.env['E2E_REAL_API_URL'] ?? '';
export const HAS_REAL_CREDENTIALS =
  REAL_EMAIL !== '' && REAL_PASSWORD !== '' && REAL_API_URL !== '';
export const MISSING_REAL_CREDENTIALS_MESSAGE =
  'Smoke real omitido: define E2E_REAL_EMAIL, E2E_REAL_PASSWORD y E2E_REAL_API_URL. ' +
  'Procedimiento: docs/guides/e2e-real-smoke.md';

export interface TenantAdminCredentials {
  readonly email: string;
  readonly password: string;
  readonly tenantId: string;
}

interface SuperAdminLoginResponse {
  readonly token: string;
}

/**
 * Aprovisiona un TenantAdmin real por worker. La contraseña generada vive solo
 * en memoria: nunca se registra ni se escribe en disco.
 */
export const test = base.extend<Record<string, never>, { tenantAdmin: TenantAdminCredentials }>({
  tenantAdmin: [
    async ({}, use) => {
      const api = await apiRequest.newContext({ baseURL: REAL_API_URL });
      try {
        const suffix = randomBytes(8).toString('hex');
        const adminEmail = `tenant-admin-${suffix}@e2e.local`;
        const adminPassword = `T${randomBytes(18).toString('base64url')}9!`;

        const loginResponse = await api.post('/api/v1/auth/login', {
          data: { email: REAL_EMAIL, password: REAL_PASSWORD },
        });
        if (loginResponse.status() !== 200) {
          throw new Error(
            `Login SuperAdmin del setup falló (${loginResponse.status()}): ${await loginResponse.text()}`,
          );
        }

        const { token } = (await loginResponse.json()) as SuperAdminLoginResponse;
        const authorization = { Authorization: `Bearer ${token}` };

        const createResponse = await api.post('/api/v1/platform/tenants', {
          headers: authorization,
          data: {
            name: `E2E Tenant ${suffix}`,
            documentNumber: `E2E-${suffix}`,
            adminEmail,
            adminPassword,
          },
        });
        if (createResponse.status() === 409) {
          throw new Error(
            `Conflicto 409 al aprovisionar el tenant E2E-${suffix}; no se ignora: ${await createResponse.text()}`,
          );
        }
        if (createResponse.status() !== 201) {
          throw new Error(
            `POST /platform/tenants del setup falló (${createResponse.status()}): ${await createResponse.text()}`,
          );
        }

        const tenantId = (await createResponse.json()) as string;
        if (tenantId.length === 0) {
          throw new Error('POST /platform/tenants no devolvió un TenantId válido.');
        }

        const activateResponse = await api.patch(`/api/v1/platform/tenants/${tenantId}/status`, {
          headers: authorization,
          data: { isActive: true },
        });
        if (activateResponse.status() !== 200) {
          throw new Error(
            `Activación del tenant ${tenantId} falló (${activateResponse.status()}): ${await activateResponse.text()}`,
          );
        }

        console.log(
          `[real-setup] TenantAdmin aprovisionado: ${adminEmail}; tenantId=${tenantId}; password=(no registrada)`,
        );
        await use({ email: adminEmail, password: adminPassword, tenantId });
      } finally {
        await api.dispose();
      }
    },
    { scope: 'worker' },
  ],
});

export { expect } from '@playwright/test';
