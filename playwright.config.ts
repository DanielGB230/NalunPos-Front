import { defineConfig, devices } from '@playwright/test';

// El smoke real solo existe cuando se solicita explícitamente con E2E_REAL=1.
// Por defecto la suite conserva sus dos proyectos y sus 15 pruebas intactas.
const isRealSmokeRun = process.env['E2E_REAL'] === '1';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  workers: 1,
  reporter: 'list',
  use: {
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'NalunPos-Web',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://localhost:4200',
      },
      testMatch: /.*nalunpos-web\.smoke\.spec\.ts/,
    },
    {
      name: 'NalunPos-Admin-Web',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://localhost:4201',
      },
      testMatch: /.*nalunpos-admin-web\.smoke\.spec\.ts/,
    },
    ...(isRealSmokeRun
      ? [
          {
            name: 'NalunPos-Admin-Real-4200',
            use: {
              ...devices['Desktop Chrome'],
              baseURL: 'http://localhost:4200',
            },
            testMatch: /real\/.*\.smoke\.spec\.ts/,
          },
          {
            name: 'NalunPos-Admin-Real-4201',
            use: {
              ...devices['Desktop Chrome'],
              baseURL: 'http://localhost:4201',
            },
            testMatch: /real\/.*\.smoke\.spec\.ts/,
          },
        ]
      : []),
  ],
  // El smoke real usa el build de desarrollo: el CSP de producción solo permite
  // el origen canónico y bloquearía la API local. El CSP de index.dev.html admite
  // http://localhost:* y https://localhost:*.
  // Ambos orígenes permitidos (4200 y 4201) sirven NalunPos-Admin-Web: el único
  // usuario sembrado en la API de desarrollo es SuperAdmin y NalunPos-Web exige
  // un rol de tenant, por lo que allí el login terminaría en /forbidden.
  webServer: isRealSmokeRun
    ? [
        {
          command: 'npx nx run NalunPos-Admin-Web:serve --port=4200',
          url: 'http://localhost:4200',
          reuseExistingServer: !process.env['CI'],
          timeout: 180 * 1000,
        },
        {
          command: 'npx nx run NalunPos-Admin-Web:serve --port=4201',
          url: 'http://localhost:4201',
          reuseExistingServer: !process.env['CI'],
          timeout: 180 * 1000,
        },
      ]
    : [
        {
          command: 'npx nx run NalunPos-Web:serve-static',
          url: 'http://localhost:4200',
          reuseExistingServer: !process.env['CI'],
          timeout: 120 * 1000,
        },
        {
          command: 'npx nx run NalunPos-Admin-Web:serve-static',
          url: 'http://localhost:4201',
          reuseExistingServer: !process.env['CI'],
          timeout: 120 * 1000,
        },
      ],
});
