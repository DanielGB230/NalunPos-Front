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
      let tenantId: string | undefined;
      let authorization: { Authorization: string } | undefined;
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
        authorization = { Authorization: `Bearer ${token}` };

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

        const createdTenantId = (await createResponse.json()) as string;
        if (createdTenantId.length === 0) {
          throw new Error('POST /platform/tenants no devolvió un TenantId válido.');
        }
        tenantId = createdTenantId;

        const activateResponse = await api.patch(
          `/api/v1/platform/tenants/${createdTenantId}/status`,
          {
            headers: authorization,
            data: { isActive: true },
          },
        );
        if (activateResponse.status() !== 200) {
          throw new Error(
            `Activación del tenant ${createdTenantId} falló (${activateResponse.status()}): ${await activateResponse.text()}`,
          );
        }

        console.log(
          `[real-setup] TenantAdmin aprovisionado: ${adminEmail}; tenantId=${createdTenantId}; password=(no registrada)`,
        );
        await use({ email: adminEmail, password: adminPassword, tenantId: createdTenantId });
      } finally {
        if (tenantId !== undefined && authorization !== undefined) {
          try {
            const deactivateResponse = await api.patch(
              `/api/v1/platform/tenants/${tenantId}/status`,
              { headers: authorization, data: { isActive: false } },
            );
            if (deactivateResponse.status() !== 200) {
              console.warn(
                `[real-setup] No se pudo desactivar el tenant ${tenantId} (${deactivateResponse.status()}): ${await deactivateResponse.text()}`,
              );
            } else {
              console.log(`[real-setup] Tenant desactivado: tenantId=${tenantId}`);
            }
          } catch (error) {
            console.warn(
              `[real-setup] Error al desactivar el tenant ${tenantId}: ${error instanceof Error ? error.message : String(error)}`,
            );
          }
        }
        await api.dispose();
      }
    },
    { scope: 'worker' },
  ],
});

export { expect } from '@playwright/test';
