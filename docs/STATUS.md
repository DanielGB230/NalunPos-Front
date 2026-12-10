# Estado Vivo del Monorepo (STATUS)

**Fecha de Actualización:** 2026-12-09  
**Rama Base:** `main`  
**Estado de Auditoría:** Vigente en rama `main` (SLICE T: gestión de tenants en `NalunPos-Admin-Web`; SLICE 1: catálogo de productos + stock inicial; DOC-1: entrega por vertical slices, medición de pruebas y registro de deuda heredada)

Este documento refleja el estado real, empírico y verificable del frontend de NalunPos (`NalunPos-Front`). Toda métrica, cifra de cobertura, tamaño de bundle y resultado de seguridad proviene de ejecuciones directas realizadas en el entorno de integración continua y desarrollo.

---

## 1. Resumen Ejecutivo: Hecho / Deuda / Pendiente

| Dimensión                                   | Estado Actual | Detalle Técnico                                                                                                                                                      |
| :------------------------------------------ | :-----------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Arquitectura de Monorepo (Nx)**           |   Completo    | Angular 22 (zoneless), Tailwind CSS v4, Signals y Signal Forms, Nx 24.1.1, ESLint 10.16.0 Flat Config.                                                               |
| **Políticas de Seguridad y CSP**            |   Completo    | Estrategia fail-closed, `verify:csp` en CI, SHA-256 en Beasties, segregación de entornos.                                                                            |
| **Pruebas Unitarias (Vitest)**              |    Parcial    | 359 tests pasando en 39 archivos (100% éxito); `libs/shared/*` con 90.90% líneas (`libs/shared/auth` 100.00%), `apps/*` en 29.47%.                                   |
| **Pruebas End-to-End (Playwright)**         |   Completo    | 15 tests E2E con mocks en CI + smoke real manual (`NalunPos-Web` con TenantAdmin en 4200 y `NalunPos-Admin-Web` con SuperAdmin en 4201) contra `NalunPos-Api` local. |
| **Budgets de Producción**                   |   Completo    | `NalunPos-Admin-Web`: 458.60 kB; `NalunPos-Web`: 463.58 kB (ambos bajo el budget de 500 kB).                                                                         |
| **Auditoría de Vulnerabilidades**           |  Controlado   | 0 vulnerabilidades altas/críticas; 12 bajas en devDependencies de tooling (`minimatch`, Nx).                                                                         |
| **Contrato de Roles (Backend ↔ Frontend)** | **RESUELTO**  | **100% Cerrado (2026-11-12):** Roles canónicos + fail-closed (`ADR 0023` backend / `ADR 0015` frontend).                                                             |
| **Contrato OpenAPI v1 y Tipos Tipados**     | **RESUELTO**  | **100% Cerrado (2026-11-13):** Snapshot determinista `openapi.v1.json` sincronizado con la API `d332c9e`, tipos generados sin deriva (`api:types:check`), ADR 0016.  |
| **Modo de Entrega**                         |  **VIGENTE**  | **Adoptado (2026-12-09):** Vertical slices, sin sub-fases ni micro-bloques (`ADR 0019` frontend / `ADR 0040` backend). Cambia el ritmo, no la arquitectura.          |

---

## 2. Métricas Reales Verificadas

### 2.1 Pruebas Unitarias y Cobertura V8 (`npx vitest run --coverage`)

- **Archivos de Prueba:** 39 archivos contabilizados por `nx run-many -t test` (incluye 1 archivo de aserciones de tipo `auth-openapi-contract.test-d.ts`), todos en verde.
- **Pruebas Unitarias:** 359 pruebas contabilizadas por `nx run-many -t test` (350 pruebas de runtime + 9 aserciones de tipo), 100% de éxito.
- **Medición raíz (`npx vitest run --coverage`, 2026-12-09 tras SLICE T):** 38 archivos y 350 pruebas de runtime; la cobertura V8 corresponde a esta corrida.
- **Cobertura Global del Monorepo:** 54.72% Líneas (921/1683), 54.39% Sentencias (1015/1866), 58.78% Ramas (505/859), 44.50% Funciones (227/510).

#### Desglose de Cobertura por Zona:

| Zona del Monorepo               | Cobertura de Líneas (%) | Líneas Cubiertas / Totales |
| :------------------------------ | :---------------------: | :------------------------: |
| `libs/shared/util`              |       **100.00%**       |          32 / 32           |
| `libs/shared/auth`              |       **100.00%**       |         194 / 194          |
| `libs/shared/data-access`       |       **73.61%**        |         106 / 144          |
| `libs/shared/ui`                |       **92.23%**        |         297 / 322          |
| **Consolidado `libs/shared/*`** |       **90.90%**        |       **629 / 692**        |
| **Consolidado `apps/*`**        |       **29.47%**        |       **292 / 991**        |

Desglose de `apps/*`: `NalunPos-Admin-Web` 44.29% (66/149) y `NalunPos-Web` 26.84% (226/842). La caída consolidada respecto a la medición previa corresponde a los nuevos componentes de SLICE T (`tenant-edit`, sin spec propio) y al feature `productos` (lista y formulario) incorporado sin specs de componente.

#### Desglose de Pruebas por Proyecto (`npx nx run-many -t test --skip-nx-cache`):

| Proyecto             | Archivos | Pruebas |
| :------------------- | :------: | :-----: |
| `shared-util`        |    2     |   14    |
| `shared-data-access` |    8     |   63    |
| `shared-ui`          |    15    |   51    |
| `shared-auth`        |    10    |   193   |
| `NalunPos-Admin-Web` |    2     |   18    |
| `NalunPos-Web`       |    2     |   20    |
| **Total**            |  **39**  | **359** |

> **Nota de Trazabilidad Histórica sobre la Base de Cobertura:**  
> A partir del commit `d14aeb1` (Paso 2A), la exclusión en `vitest.config.ts` se restringió de `'**/*.model.ts'` (que excluía indiscriminadamente todos los modelos) a `'libs/shared/data-access/src/models/**/*.model.ts'` (modelos que son interfaces puras sin código ejecutable). Esto incorporó a la medición de cobertura real los archivos `user-role.model.ts` y `user-session.model.ts` de `libs/shared/auth`, los cuales albergan la lógica ejecutable de validación de contratos fail-closed con 100% de cobertura.

### 2.2 Pruebas End-to-End (`e2e/*.smoke.spec.ts`)

- **Total de Tests E2E en CI:** 15 pasados.
  - `e2e/nalunpos-web.smoke.spec.ts`: 10 tests (carga de login sin errores, verificación de CSP, validación de formulario vacío, autenticación `Cajero` mock con redirección a `/dashboard`, restauración de sesión tras F5 con `POST /auth/refresh`, logout real con `POST /auth/logout` y retorno a `/login`, rechazo fail-closed en `/login` ante rol no canónico sin crear sesión, redirección a `/forbidden` cuando `SuperAdmin` accede al layout de `NalunPos-Web`, reintento único tras un 401 protegido y redirección a `/login` cuando el refresh falla).
  - `e2e/nalunpos-admin-web.smoke.spec.ts`: 5 tests (carga sin errores, verificación estricta de CSP, validación de campos, autenticación `SuperAdmin` mock con redirección a `/dashboard`, y redirección a `/forbidden` cuando un rol de tenant accede al layout de `NalunPos-Admin-Web`).
  - Los E2E inspeccionan `sessionStorage`/`localStorage` únicamente para **afirmar su ausencia** de tokens; nunca los usan para persistir la sesión.
- **Smoke real manual (fuera de CI):** sin mocks de red contra `NalunPos-Api` local:
  - `e2e/real/web-session-real.smoke.spec.ts` (1 prueba, `NalunPos-Web` en `4200`): el fixture `tenant-admin-real.fixture.ts` crea y activa un tenant con datos únicos mediante los endpoints reales de plataforma; secuencia login `TenantAdmin` → recarga con refresh (cookie rotada) → ruta protegida `/categorias` → logout 204 → recarga posterior con refresh 401. La contraseña generada nunca se imprime ni se persiste.
  - `e2e/real/session-real.smoke.spec.ts` (3 pruebas, `NalunPos-Admin-Web` en `4201`): conserva la secuencia SuperAdmin login → recarga con refresh → ruta protegida `/tenants` → logout 204 → refresh 401, el reintento único tras un 401 protegido, y el alta real de un tenant desde el formulario del diálogo con verificación en la lista y limpieza (`activar → suspender`).
  - Medición verificada en ambos: **1 `POST /api/v1/auth/refresh` por recarga** y **0 respuestas 429** (AuthPolicy 10/min por IP).

### 2.3 Tamaños de Bundles de Producción (`npx nx run-many -t build -c production --skip-nx-cache`)

| Aplicación           | Tamaño Raw Inicial | Transferencia Estimada | Budget Inicial Configurado | Margen Disponible |
| :------------------- | :----------------: | :--------------------: | :------------------------: | :---------------: |
| `NalunPos-Admin-Web` |   **458.60 kB**    |       103.48 kB        |         500.00 kB          |     +41.40 kB     |
| `NalunPos-Web`       |   **463.58 kB**    |       106.25 kB        |         500.00 kB          |     +36.42 kB     |

- Medición del 2026-12-09 (tras SLICE T) con `--skip-nx-cache`; los hashes de archivo cambian en cada build y no se citan como métrica estable.

### 2.4 Auditoría de Seguridad de Dependencias (`npm audit`)

- **`npm audit --audit-level=high`:** **0 vulnerabilidades** de severidad alta o crítica (código de salida: 0).
- **`npm audit` (completo, 2026-12-08):** 12 vulnerabilidades de severidad baja, todas transitivas de `minimatch 11.0.6 – 11.0.9` (`GHSA-3924-r96c-gp9w`: bypass de la ponderación de claves del caché de matchers) a través de la línea de tooling de Nx (`@nx/devkit`, `@nx/js`, `@nx/eslint`, `@nx/playwright`, `@nx/vite`, `@nx/web`, `@nx/workspace`, `nx`).
  - Árbol afectado: exclusivamente herramientas de desarrollo.
  - Presencia en producción: **Cero**. `npm audit --omit=dev` devuelve 0 vulnerabilidades y los bundles de `dist/apps/*/browser/` no incluyen `minimatch` ni `@nx/*`.
  - Deuda externa documentada en la sección 3.9, sin ocultarla ni relajar el umbral (`--audit-level=high`).

---

## 3. Registro de Deuda Técnica y Riesgos Conocidos

### 1. Cobertura de Pruebas Unitarias en Pantallas Operativas (`apps/*`)

- **Estado:** Las librerías compartidas cuentan con **90.90%** de cobertura (629/692), pero las páginas operativas de `apps/NalunPos-Web` y `apps/NalunPos-Admin-Web` presentan un **29.47%** de cobertura de líneas (292/991; `NalunPos-Admin-Web` 44.29% y `NalunPos-Web` 26.84%).
- **Alcance Afectado:** `category-list`, `category-form`, `product-list`, `product-form`, `kardex`, `stock-adjustment-form`, `stock-list`, `purchase-order-create`, `purchase-order-receive`, `supplier-form`, `supplier-list`, `warehouse-form`.
- **Plan de Acción:** Extender specs unitarios con los 4 estados de componente (`loading`, `empty`, `error`, `success`) por vertical slices, no por fases ni micro-bloques (reemplazado por el ADR 0019).

### 2. Fase F1: Refresh Token en Cookie HttpOnly y Permisos Efectivos — **RESUELTO (2026-11-26)**

- **Estado:** **RESUELTO.** La sesión vive solo en memoria y el refresh token en la cookie `HttpOnly` `nalunpos_rt` con `SameSite=Strict`, `Path=/api/v1/auth` y `Secure` siempre salvo en `Development` (mismo criterio que el backend). El arranque se restaura con `POST /api/v1/auth/refresh` mediante `SessionRefreshCoordinator` (single-flight + Web Locks), sin `/auth/me` y sin storage local.
- **Pendiente separado:** el endpoint de permisos efectivos `GET /api/v1/auth/permissions` no forma parte de F1.H.4 y queda sujeto a nueva planificación.
- **Evidencia:** smoke real manual de `NalunPos-Web` con TenantAdmin aprovisionado por API en `e2e/real/web-session-real.smoke.spec.ts` (`4200`) y de `NalunPos-Admin-Web` con SuperAdmin en `e2e/real/session-real.smoke.spec.ts` (`4201`), contra la API local.

### 3. Aplicación `NalunPos-Landing`

- **Estado:** La arquitectura y etiquetas de límites (`scope:landing`, vetando acceso a `type:data-access` y `type:feature`) están preparadas en `eslint.config.js`. La aplicación aún no ha sido generada en `apps/`.

### 4. Conteo de Usos de `any` en Tests de UI

- **Estado:** Existen **38 usos de `any`** en el repositorio (**37 ocurrencias de `as any`** y **1 ocurrencia de `: any`** en `libs/shared/ui/src/layout/header/header.component.spec.ts:17`), concentrados exclusivamente en los specs de `libs/shared/ui/src/**/*.spec.ts`. Cero usos en código de producción (`apps/` o `libs/*/src/lib/`), verificado por grep.

### 5. Endpoints de Modificación en `WarehouseApiService`

- **Estado:** `WarehouseApiService` (`libs/shared/data-access/src/services/warehouse-api.service.ts`) implementa operativamente `getWarehouses` y `createWarehouse`. Los métodos de modificación (`updateWarehouse` [PUT], `changeWarehouseStatus` [PATCH status] y `setDefaultWarehouse` [PATCH default]) sí están declarados en el servicio y lanzan errores descriptivos en espera de la activación de sus endpoints en el backend.

### 6. Normalización de Encabezados en ADRs Históricos

- **Estado:** De los 19 ADRs (`0001` a `0019`), **9 ADRs** (`0003`, `0004`, `0009`, `0012`, `0015`, `0016`, `0017`, `0018` y `0019`) cuentan con la estructura completa de encabezados estándar (`## Contexto`, `## Decisión`, `## Consecuencias`). Los 10 ADRs históricos restantes (`0001`, `0002`, `0005`, `0006`, `0007`, `0008`, `0010`, `0011`, `0013` y `0014`) están catalogados para normalización de encabezados en una tarea futura de limpieza documental.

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
  - `libs/shared/data-access/openapi/openapi.v1.json`: Snapshot sincronizado desde `NalunPos-Api` en SLICE T el **2026-12-09** (con `GET`/`PATCH /api/v1/platform/tenants/{id}` y `UpdateTenantRequest`); SHA256 `556179B6DC3B45CCCD9F89D422CE6D6EE6216AA999AB84214E50E521CA4DDA1E`.
  - `tools/generate-api-types.mjs`: Script generador con verificación fail-closed (0 `any`, 0 `eslint-disable`, formato Prettier con `endOfLine: 'lf'`).
  - `libs/shared/data-access/src/generated/openapi.types.ts`: Tipos exportados vía `@nalunpos/shared/data-access` (excluido de cobertura V8 al ser 100% definiciones de tipos sin sentencias runtime).
  - `libs/shared/auth/src/interfaces/auth-openapi-contract.test-d.ts`: Suite de pruebas estáticas con `expectTypeOf` de Vitest Typecheck (`npm run test:types`) garantizando compatibilidad de `LoginRequest`, `AuthResponse`, `WarehouseDto` y `CreateWarehouseRequest`.
  - Scripts `api:types` y `api:types:check` en `package.json` integrados en el pipeline de CI (`.github/workflows/ci.yml`).

### 9. Avisos Bajos de `minimatch` en Tooling — **DEUDA EXTERNA (2026-12-09)**

- **Estado:** 12 avisos de severidad baja (`GHSA-3924-r96c-gp9w`, rango `>=11.0.6 <=11.0.9`) re-medidos el **2026-12-09**; `npm audit --audit-level=high` y `npm audit --omit=dev` pasan con código de salida 0.
- **Causa raíz:** `minimatch` es transitiva de la línea actual de Nx 24.1.1 (`@nx/devkit`, `@nx/js`, `@nx/eslint`, `@nx/playwright`, `@nx/vite`, `@nx/web`, `@nx/workspace`, `nx`). La corrección exige una versión de `minimatch` fuera del rango que fija el tooling actual.
- **Impacto:** exclusivamente tooling de desarrollo; no se distribuye en los bundles de producción ni en runtime.
- **Acción de seguimiento:** planificar la actualización coordinada de Nx (sin `--force` y con la suite completa como red de seguridad) en un slice propio. Mientras tanto, la deuda permanece documentada y visible en CI, sin ocultarla ni relajar el umbral de auditoría.

### 10. Deudas Heredadas Registradas en DOC-1 — **SIN RESOLVER (2026-12-09)**

Este apartado deja constancia de deudas heredadas para que no se pierdan. DOC-1 es una tarea de documentación: **no resuelve ninguna de ellas**.

#### 10.1 Avisos bajos de `npm audit` (abierta)

- **Estado:** 12 vulnerabilidades de severidad baja, todas transitivas de `minimatch 11.0.6 – 11.0.9` en la línea de tooling de Nx. Re-medidas el **2026-12-09**.
- **Evidencia:** `npm audit --audit-level=high` devuelve código de salida 0; `npm audit --omit=dev` devuelve 0 vulnerabilidades.
- **Registro:** el detalle, causa raíz y condición de salida están en el apartado 9 de este documento. No se resuelve en DOC-1.

#### 10.2 Handlers con `err?.error?.detail` (cerrada, no es deuda abierta)

- **Estado:** **cerrada** en el commit `4c40b83` (2026-12-08), dentro del cierre de mensajes seguros 5xx. La búsqueda ejecutada el **2026-12-09** sobre `apps/**/*.ts` y `libs/**/*.ts` devuelve **0 ocurrencias** de `err?.error?.detail`.
- **Qué se hizo:** los handlers tipados usan `AppError` y `getSafeMessage`; los 5xx no exponen `detail` ni `title` del `ProblemDetails` original.
- **Registro:** se conserva como deuda heredada **histórica** para trazabilidad. No se lista como pendiente porque no quedan ocurrencias verificables.

#### 10.3 Nota de medición de pruebas

La cifra de **359 pruebas en 39 archivos** proviene de `npx nx run-many -t test --skip-nx-cache` e incluye 9 aserciones de tipo del archivo `auth-openapi-contract.test-d.ts`. La corrida raíz `npx vitest run --coverage` ejecuta **350 pruebas de runtime en 38 archivos**, que es la base de las cifras de cobertura de este documento. Ambas mediciones se realizaron el **2026-12-09** sobre el mismo árbol de código.

### 11. Deuda UI/UX de SLICE 1 (Catálogo de Productos) — **ABIERTA (2026-12-09)**

- **Estado:** la capacidad principal (listar/buscar/crear/editar productos y registrar stock inicial vía Inventario) está entregada. Queda deuda absorbible para el siguiente slice:
  - La lista de productos no muestra stock: `ProductDto.StockQuantity` está fijado en `0` en el backend y el catálogo no debe mutar stock. Se resolverá con una consulta de stock por producto o una vista de Inventario dedicada.
  - El filtro por categoría no está cableado en la barra rápida (solo búsqueda y estado); el contrato `GetProductsRequest.CategoryId` ya lo soporta.
  - `product-list` y `product-form` no tienen specs de componente (los cuatro estados `loading/empty/error/success`); se cubrirán en el slice de endurecimiento de UI.
  - El formulario de edición no permite modificar costo ni SKU (el contrato `UpdateProductRequest` no los expone); solo nombre, descripción, código de barras, categoría y precio.
  - El stock inicial usa el almacén por defecto del tenant (no hay selector de almacén) para no exigir permisos de Inventario al abrir el catálogo.
- **Condición de salida:** cada punto se cierra con su prueba o con la consulta/contrato correspondiente, sin micro-fases (ADR 0019).

### 12. Deuda de SLICE T (Gestión de Tenants) — **ABIERTA (2026-12-09)**

- **Estado:** editar nombre, ver por ID y suspender/activar tenants está entregado en la consola Admin.
- `tenant-edit` no tiene spec de componente propio; su comportamiento queda cubierto de forma indirecta por `tenant-list.component.spec.ts` y por las 2 pruebas de integración de la API. Se cerrará en el slice de endurecimiento de UI.
- La suspensión no es optimista: la lista se recarga desde el servidor tras confirmar, priorizando consistencia sobre latencia percibida.
- El cambio de estado no revoca tokens en vuelo; el bloqueo se aplica en la siguiente petición autenticada (deuda ya cubierta por ADR 0027/0028 y su enforcement).
- El documento fiscal permanece de solo lectura en UI y no se acepta en `UpdateTenantRequest`; un cambio de RUC exigirá un caso de uso propio con validaciones fiscales.
- **Condición de salida:** specs de los cuatro estados del modal de edición y, si el negocio lo pide, un caso de uso explícito de corrección fiscal con ADR.
