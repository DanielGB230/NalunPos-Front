# Estado Vivo del Monorepo (STATUS)

**Fecha de Actualización:** 2026-12-01  
**Rama Base:** `main`  
**Estado de Auditoría:** Vigente en rama `main` (Cierre de Contrato de Roles, Tipos OpenAPI v1, Prevención de Deriva, Smoke Real de Sesión F1.H.5 y Corrección del Advisory `cross-spawn` F1.H.6)

Este documento refleja el estado real, empírico y verificable del frontend de NalunPos (`NalunPos-Front`). Toda métrica, cifra de cobertura, tamaño de bundle y resultado de seguridad proviene de ejecuciones directas realizadas en el entorno de integración continua y desarrollo.

---

## 1. Resumen Ejecutivo: Hecho / Deuda / Pendiente

| Dimensión                                   | Estado Actual | Detalle Técnico                                                                                                                                                      |
| :------------------------------------------ | :-----------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Arquitectura de Monorepo (Nx)**           |   Completo    | Angular 22, Tailwind CSS v4, Signals y Signal Forms, ESLint 9 Flat Config.                                                                                           |
| **Políticas de Seguridad y CSP**            |   Completo    | Estrategia fail-closed, `verify:csp` en CI, SHA-256 en Beasties, segregación de entornos.                                                                            |
| **Pruebas Unitarias (Vitest)**              |    Parcial    | 308 tests pasando en 35 suites (100% éxito); `libs/shared/*` con 95.75% líneas (`libs/shared/auth` 100.00%), `apps/*` en 13.35%.                                     |
| **Pruebas End-to-End (Playwright)**         |   Completo    | 15 tests E2E con mocks en CI + smoke real manual (`NalunPos-Web` con TenantAdmin en 4200 y `NalunPos-Admin-Web` con SuperAdmin en 4201) contra `NalunPos-Api` local. |
| **Budgets de Producción**                   |   Completo    | `NalunPos-Admin-Web`: 455.45 kB; `NalunPos-Web`: 460.26 kB (ambos bajo el budget de 500 kB).                                                                         |
| **Auditoría de Vulnerabilidades**           |  Controlado   | 0 vulnerabilidades altas/críticas; 18 moderadas en devDependencies de tooling.                                                                                       |
| **Contrato de Roles (Backend ↔ Frontend)** | **RESUELTO**  | **100% Cerrado (2026-11-12):** Roles canónicos + fail-closed (`ADR 0023` backend / `ADR 0015` frontend).                                                             |
| **Contrato OpenAPI v1 y Tipos Tipados**     | **RESUELTO**  | **100% Cerrado (2026-11-13):** Snapshot determinista `openapi.v1.json`, tipos generados sin deriva (`api:types:check`), ADR 0016.                                    |

---

## 2. Métricas Reales Verificadas

### 2.1 Pruebas Unitarias y Cobertura V8 (`npx vitest run --coverage`)

- **Suites de Pruebas:** 35 pasadas de 35 ejecutadas.
- **Pruebas Unitarias:** 308 pasadas de 308 ejecutadas (100% de éxito).
- **Cobertura Global del Monorepo:** 46.86% Líneas (651/1389), 47.03% Sentencias (730/1552), 47.28% Ramas (339/717), 43.91% Funciones (184/419).

#### Desglose de Cobertura por Zona:

| Zona del Monorepo               | Cobertura de Líneas (%) | Líneas Cubiertas / Totales |
| :------------------------------ | :---------------------: | :------------------------: |
| `libs/shared/util`              |       **100.00%**       |          32 / 32           |
| `libs/shared/auth`              |       **100.00%**       |         194 / 194          |
| `libs/shared/data-access`       |       **97.78%**        |          88 / 90           |
| `libs/shared/ui`                |       **91.16%**        |         227 / 249          |
| **Consolidado `libs/shared/*`** |       **95.75%**        |       **541 / 565**        |
| **Consolidado `apps/*`**        |       **13.35%**        |       **110 / 824**        |

> **Nota de Trazabilidad Histórica sobre la Base de Cobertura:**  
> A partir del commit `d14aeb1` (Paso 2A), la exclusión en `vitest.config.ts` se restringió de `'**/*.model.ts'` (que excluía indiscriminadamente todos los modelos) a `'libs/shared/data-access/src/models/**/*.model.ts'` (modelos que son interfaces puras sin código ejecutable). Esto incorporó a la medición de cobertura real los archivos `user-role.model.ts` y `user-session.model.ts` de `libs/shared/auth`, los cuales albergan la lógica ejecutable de validación de contratos fail-closed con 100% de cobertura. Esta inclusión explica la variación formal respecto a la base histórica previa (43.95% global / 94.75% shared), situando la métrica real verificada en **46.86% global** y **95.75% en librerías compartidas**.

### 2.2 Pruebas End-to-End (`e2e/*.smoke.spec.ts`)

- **Total de Tests E2E en CI:** 15 pasados.
  - `e2e/nalunpos-web.smoke.spec.ts`: 10 tests (carga de login sin errores, verificación de CSP, validación de formulario vacío, autenticación `Cajero` mock con redirección a `/dashboard`, restauración de sesión tras F5 con `POST /auth/refresh`, logout real con `POST /auth/logout` y retorno a `/login`, rechazo fail-closed en `/login` ante rol no canónico sin crear sesión, redirección a `/forbidden` cuando `SuperAdmin` accede al layout de `NalunPos-Web`, reintento único tras un 401 protegido y redirección a `/login` cuando el refresh falla).
  - `e2e/nalunpos-admin-web.smoke.spec.ts`: 5 tests (carga sin errores, verificación estricta de CSP, validación de campos, autenticación `SuperAdmin` mock con redirección a `/dashboard`, y redirección a `/forbidden` cuando un rol de tenant accede al layout de `NalunPos-Admin-Web`).
  - Los E2E inspeccionan `sessionStorage`/`localStorage` únicamente para **afirmar su ausencia** de tokens; nunca los usan para persistir la sesión.
- **Smoke real manual (fuera de CI):** sin mocks de red contra `NalunPos-Api` local:
  - `e2e/real/web-session-real.smoke.spec.ts` (1 prueba, `NalunPos-Web` en `4200`): el fixture `tenant-admin-real.fixture.ts` crea y activa un tenant con datos únicos mediante los endpoints reales de plataforma; secuencia login `TenantAdmin` → recarga con refresh (cookie rotada) → ruta protegida `/categorias` → logout 204 → recarga posterior con refresh 401. La contraseña generada nunca se imprime ni se persiste.
  - `e2e/real/session-real.smoke.spec.ts` (2 pruebas, `NalunPos-Admin-Web` en `4201`): conserva la secuencia SuperAdmin login → recarga con refresh → ruta protegida `/tenants` → logout 204 → refresh 401, más el reintento único tras un 401 protegido.
  - Medición verificada en ambos: **1 `POST /api/v1/auth/refresh` por recarga** y **0 respuestas 429** (AuthPolicy 10/min por IP).

### 2.3 Tamaños de Bundles de Producción (`npx nx run-many -t build -c production --skip-nx-cache`)

| Aplicación           | Tamaño Raw Inicial | Transferencia Estimada | Budget Inicial Configurado | Margen Disponible |
| :------------------- | :----------------: | :--------------------: | :------------------------: | :---------------: |
| `NalunPos-Admin-Web` |   **455.45 kB**    |       103.07 kB        |         500.00 kB          |     +44.55 kB     |
| `NalunPos-Web`       |   **460.26 kB**    |       105.73 kB        |         500.00 kB          |     +39.74 kB     |

- Desglose `NalunPos-Admin-Web`: `main-3O5FLX3A.js` (12.08 kB raw / 4.16 kB transfer), `styles-KXE6FAA7.css` (138.15 kB raw / 15.76 kB transfer).
- Desglose `NalunPos-Web`: `main-ELISCKQJ.js` (13.29 kB raw / 4.44 kB transfer), `styles-43E7SDZH.css` (137.32 kB raw / 15.56 kB transfer).

### 2.4 Auditoría de Seguridad de Dependencias (`npm audit`)

- **`npm audit --audit-level=high`:** **0 vulnerabilidades** de severidad alta o crítica (código de salida: 0).
- **`cross-spawn` (GHSA-ghv9-86vm-4v8m) — RESUELTO:** actualizado de `7.0.6` a `7.1.2` el **2026-12-01**. El diff del lockfile es una única entrada (`version`, `resolved` e `integrity`); dependencias y `engines` son idénticos. No se modificó `package.json` ni se elevaron Nx, ESLint o Angular.
- **`npm audit` (completo):** 18 vulnerabilidades de severidad moderada asociadas a `minimatch 7.0.0 - 11.0.0` (GHSA-g3hv-75wg-m249: potencial DoS por amplificación de globparts). Deuda consciente documentada en la sección 3.9.
  - Árbol de dependencias afectado: exclusivamente herramientas de desarrollo (`@nx/devkit`, `@nx/angular`, `@nx/eslint`, `@nx/playwright`, `@typescript-eslint/*`, `nx`).
  - Presencia en producción: **Cero**. Ni `minimatch` ni `@nx/*` se incluyen en los bundles de producción distribuidos en `dist/apps/*/browser/`; `npm audit --omit=dev` devuelve 0 vulnerabilidades.

---

## 3. Registro de Deuda Técnica y Riesgos Conocidos

### 1. Cobertura de Pruebas Unitarias en Pantallas Operativas (`apps/*`)

- **Estado:** Las librerías compartidas cuentan con **95.75%** de cobertura (541/565), pero las páginas operativas de `apps/NalunPos-Web` y `apps/NalunPos-Admin-Web` presentan un **13.35%** de cobertura de líneas (110/824).
- **Alcance Afectado:** `category-list`, `category-form`, `kardex`, `stock-adjustment-form`, `stock-list`, `purchase-order-create`, `purchase-order-receive`, `supplier-form`, `supplier-list`, `warehouse-form`.
- **Plan de Acción:** Extender specs unitarios con los 4 estados de componente (`loading`, `empty`, `error`, `success`) en las siguientes fases.

### 2. Fase F1: Refresh Token en Cookie HttpOnly y Permisos Efectivos — **RESUELTO (2026-11-26)**

- **Estado:** **RESUELTO.** La sesión vive solo en memoria y el refresh token en la cookie `HttpOnly` `nalunpos_rt` con `SameSite=Strict`, `Path=/api/v1/auth` y `Secure` siempre salvo en `Development` (mismo criterio que el backend). El arranque se restaura con `POST /api/v1/auth/refresh` mediante `SessionRefreshCoordinator` (single-flight + Web Locks), sin `/auth/me` y sin storage local.
- **Pendiente separado:** el endpoint de permisos efectivos `GET /api/v1/auth/permissions` no forma parte de F1.H.4 y queda sujeto a nueva planificación.
- **Evidencia:** smoke real manual de `NalunPos-Web` con TenantAdmin aprovisionado por API en `e2e/real/web-session-real.smoke.spec.ts` (`4200`) y de `NalunPos-Admin-Web` con SuperAdmin en `e2e/real/session-real.smoke.spec.ts` (`4201`), contra la API local.

### 3. Aplicación `NalunPos-Landing`

- **Estado:** La arquitectura y etiquetas de límites (`scope:landing`, vetando acceso a `type:data-access` y `type:feature`) están preparadas en `eslint.config.js`. La aplicación aún no ha sido generada en `apps/`.

### 4. Conteo de Usos de `any` en Tests de UI

- **Estado:** Existen **47 usos de `any`** en el repositorio (**46 ocurrencias de `as any`** y **1 ocurrencia de `: any`** en `libs/shared/ui/src/layout/header.component.spec.ts:17`), concentrados exclusivamente en los specs de `libs/shared/ui/src/**/*.spec.ts`. Cero usos en código de producción (`apps/` o `libs/*/src/lib/`).

### 5. Endpoints de Modificación en `WarehouseApiService`

- **Estado:** `WarehouseApiService` (`libs/shared/data-access/src/services/warehouse-api.service.ts`) implementa operativamente `getWarehouses` y `createWarehouse`. Los métodos de modificación (`updateWarehouse` [PUT], `changeWarehouseStatus` [PATCH status] y `setDefaultWarehouse` [PATCH default]) sí están declarados en el servicio y lanzan errores descriptivos en espera de la activación de sus endpoints en el backend.

### 6. Normalización de Encabezados en ADRs Históricos

- **Estado:** De los 17 ADRs (`0001` a `0017`), **7 ADRs** (`0003`, `0004`, `0009`, `0012`, `0015`, `0016` y `0017`) cuentan con la estructura completa de encabezados estándar (`## Contexto`, `## Decisión`, `## Consecuencias`). Los 10 ADRs históricos restantes (`0001`, `0002`, `0005`, `0006`, `0007`, `0008`, `0010`, `0011`, `0013` y `0014`) están catalogados para normalización de encabezados en una tarea futura de limpieza documental.

### 7. Contrato de Roles y Sesión Fail-Closed — **RESUELTO (100% Cerrado — 2026-11-12)**

- **Estado:** **RESUELTO (100% Cerrado)** el **2026-11-12**. Eliminado el mapeo _fail-open_ por defecto y formalizado el contrato canónico bidireccional.
- **Evidencia en Backend (`NalunPos-Api` commit `6bc7cb0`, `ADR 0023`):**
  - `docs/architecture/adr/0023-contrato-de-roles-y-sesion-de-autenticacion.md:1-99`: Formaliza los roles canónicos (`PlatformRoles.SuperAdmin`, `TenantRoles`), resolución fail-closed bajo RLS y contrato HTTP/JWT.
  - `src/Pos.Application/Authentication/Commands/Login/LoginResponse.cs:6-15` y `LoginCommandHandler.cs:49-69`: Emiten `Role` canónico plano junto a `RoleId`, `UserId`, `TenantId`, `Token`, `Email`, `FullName` y `ExpiresAtUtc`.
  - `src/Pos.Infrastructure/Authentication/AuthUserLookup.cs:58-83` y `JwtTokenGenerator.cs:27-91`: Exigen `SuperAdmin` ⇔ `(SuperAdminRoleId, TenantId == null)` y rechazan combinaciones inconsistentes o nombres reservados en roles de tenant.
- **Evidencia en Frontend (`NalunPos-Front`, [ADR 0015](./architecture/adr/0015-fail-closed-session-role-contract.md)):**
  - `libs/shared/auth/src/models/user-role.model.ts:6-43`: Define `EMPTY_GUID`, `PLATFORM_ROLES`, `TENANT_ROLES`, `USER_ROLES`, `isNonEmptyIdentifier`, `isUserRole` e `isRoleTenantCoherent` (100% cobertura V8).
  - `libs/shared/auth/src/models/user-session.model.ts:16-112`: Constructor `private` (`L17-25`), `isSuperAdmin` (`L31-33`) y pipeline único _fail-closed_ (`fromAuthResponse` `L40-54`, `validateAndCreate` `L56-111`; 100% cobertura V8).
  - `libs/shared/auth/src/services/auth.service.ts:46-59,61-73,75-93`: Aborta login y refresh con `AUTH_INVALID_SESSION` (401) si `UserSession.fromAuthResponse` devuelve `null`, sin persistir sesión (100% cobertura V8).
  - `libs/shared/auth/src/guards/auth.guards.ts:35-57`: `roleGuard` valida `isUserRole` e `isRoleTenantCoherent` (defensa en profundidad) antes de autorizar rutas (100% cobertura V8).
  - `apps/NalunPos-Admin-Web/src/app/app.routes.ts:23-60` y `apps/NalunPos-Web/src/app/app.routes.ts:25-90`: Aíslan los layouts protegidos con `canActivate: [authGuard, roleGuard(PLATFORM_ROLES)]` y `canActivate: [authGuard, roleGuard(TENANT_ROLES)]`, validado mediante E2E reales en `e2e/nalunpos-web.smoke.spec.ts:75-167` y `e2e/nalunpos-admin-web.smoke.spec.ts:73-128`.

### 8. Generación Determinista de Tipos OpenAPI v1 y Prevención de Deriva — **RESUELTO (100% Cerrado — 2026-11-13)**

- **Estado:** **RESUELTO (100% Cerrado)** el **2026-11-13**. Se adoptó `openapi-typescript` (~7.13.0, MIT) como devDependency para generar tipos estáticos TypeScript nativos desde el snapshot `openapi.v1.json` del backend (ADR 0024).
- **Evidencia en Frontend (`NalunPos-Front`, [ADR 0016](./architecture/adr/0016-openapi-generated-contract-types.md)):**
  - `libs/shared/data-access/openapi/openapi.v1.json`: Snapshot sincronizado desde `NalunPos-Api` `739ca75` el **2026-11-26**; SHA256 `a2827866b75f97d1bc78dc9e587f6a0aa1e23e0e9b6b04fae4f85766e708a342`.
  - `tools/generate-api-types.mjs`: Script generador con verificación fail-closed (0 `any`, 0 `eslint-disable`, formato Prettier con `endOfLine: 'lf'`).
  - `libs/shared/data-access/src/generated/openapi.types.ts`: Tipos exportados vía `@nalunpos/shared/data-access` (excluido de cobertura V8 al ser 100% definiciones de tipos sin sentencias runtime).
  - `libs/shared/auth/src/interfaces/auth-openapi-contract.test-d.ts`: Suite de pruebas estáticas con `expectTypeOf` de Vitest Typecheck (`npm run test:types`) garantizando compatibilidad de `LoginRequest`, `AuthResponse`, `WarehouseDto` y `CreateWarehouseRequest`.
  - Scripts `api:types` y `api:types:check` en `package.json` integrados en el pipeline de CI (`.github/workflows/ci.yml`).

### 9. Avisos Moderados de `minimatch` en Tooling — **DEUDA CONSCIENTE (2026-12-01)**

- **Estado:** 18 avisos moderados (`GHSA-g3hv-75wg-m249`) que `npm audit` mantiene visibles; `npm audit --audit-level=high` y `npm audit --omit=dev` pasan con código de salida 0.
- **Causa raíz:** `minimatch 7.0.0 - 11.0.0` es transitiva de la línea actual de Nx (`@nx/devkit`, `@nx/angular`, `@nx/eslint`, `@nx/playwright`, `nx`) y de `@typescript-eslint/*`. Las versiones que incorporan `minimatch` corregido requieren un salto mayor de Nx/ESLint, fuera del alcance de F1.H.6.
- **Impacto:** exclusivamente tooling de desarrollo; no se distribuye en los bundles de producción ni en runtime.
- **Acción de seguimiento:** planificar la actualización coordinada de Nx/ESLint (sin `--force` y con la suite completa como red de seguridad) en una fase propia. Mientras tanto, la deuda permanece documentada y visible en CI, sin ocultarla ni relajar el umbral de auditoría.
