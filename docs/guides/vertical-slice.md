# Guía de Entrega por Vertical Slices

Esta guía define cómo se planifica, implementa y aprueba un **vertical slice** en NalunPos. Es la referencia operativa del [ADR 0019](../architecture/adr/0019-entrega-por-vertical-slices.md) del frontend y del [ADR 0040](https://github.com/DanielGB230/NalunPos-Api/blob/main/docs/architecture/adr/0040-entrega-por-vertical-slices.md) del backend.

> **Principio rector (literal):** el vertical slice cambia el **RITMO** de entrega, **no la ARQUITECTURA**. Se respeta el monolito modular, un handler por archivo, los límites entre módulos, el aislamiento multi-tenant y las guardas de CI. Cada slice se diseña para escalar. Está prohibido construir «a la bolada», saltarse invariantes o duplicar capacidades: **primero se busca y se reutiliza**. Pragmatismo significa **sin sub-fases y sin sobreingeniería (YAGNI)**, no significa **sin diseño**.

---

## 1. Qué es y qué no es un slice

Un slice es **una capacidad de negocio observable de punta a punta**, entregable en un solo PR (o en una secuencia corta de PRs que no deja el sistema a medias) y demostrable con pruebas. Atraviesa las capas necesarias: contrato, dominio, aplicación, persistencia, API, tipos del frontend, UI y pruebas.

Un slice **no** es:

- una capa horizontal («todos los handlers», «todas las pantallas»);
- una sub-fase o micro-bloque de una capacidad mayor;
- un refactor cosmético sin valor observable;
- una excusa para saltarse un invariante «y arreglarlo después»;
- una reescritura de una capacidad existente sin justificar la duplicación.

Si una capacidad no cabe en un slice razonable, **se reduce el alcance**, no se fragmenta en sub-fases. El corte permitido es por dependencia real (por ejemplo, «crear producto» antes de «ajustar stock de producto»), nunca por capa técnica.

---

## 2. (a) Criterios de aprobación de un slice

Un slice se aprueba solo si cumple **exactamente** estos cuatro criterios:

1. **Commit nuevo + push con SHA y CI en verde en ambos repos (API y Front).** No se usa `--amend` ni `--force`; el SHA del commit y el resultado del CI quedan registrados en el PR.
2. **Mínimo 2 pruebas de integración reales contra SQL Server pasando:** una funcional de punta a punta y una obligatoria de aislamiento cross-tenant. Prohibidas las baterías de unitarias con mocks; solo se añaden pruebas donde hay riesgo.
3. **Flujo funcional completo en NalunPos-Web.** El actor ejecuta la capacidad de principio a fin contra la API real, no solo contra mocks.
4. **Atomicidad estricta en operaciones críticas:** un único `SaveChangesAsync` que incluya `StockLevel` + `InventoryMovement` + `OutboxMessages`.

Las mejoras menores de UI/UX o ergonomía se anotan como deuda técnica y las absorbe el siguiente slice, **sin micro-fases**.

---

## 3. (b) Invariantes que NUNCA pasan como deuda

Estos invariantes **no se negocian** y no pueden diferirse a un slice posterior. Si un requisito obliga a romper uno, **no es un slice**: es un cambio arquitectónico que exige ADR, revisión y un plan propio.

### 3.1 Multi-tenant (pool model)

- Toda entidad de negocio implementa `ITenantOwnedEntity` con `TenantGuard (Guid tenantId)`.
- `Global Query Filters` activos y RLS de SQL Server con `SESSION_CONTEXT`.
- Todo comando lleva `[RequiresTenant]` + `[HasPermission]`.
- Las claves de caché usan el prefijo `cache:{tenantId}:...`.
- El `TenantId` se resuelve del token autenticado; **nunca** se acepta desde el cliente.
- La prueba obligatoria de aislamiento cross-tenant crea datos en un tenant y verifica que otro tenant no los lee ni los modifica (lista vacía o 404/403, según contrato), con RLS activo.

### 3.2 Stock y concurrencia multi-caja

- Toda mutación de stock actualiza `StockLevel` (`RowVersion`, `409 Conflict` ante colisión) e inserta el asiento inmutable en `InventoryMovement` (ledger append-only) más los eventos de integración en `OutboxMessages`.
- `StockLevel` + `InventoryMovement` + `OutboxMessages` se escriben en un **único `SaveChangesAsync`**.
- La operación es atómica: no se acepta un estado intermedio con stock actualizado y ledger o outbox incompletos.

### 3.3 Monolito modular

- Carpetas por módulo, sin referencias cruzadas entre módulos; la comunicación entre módulos se hace vía `IntegrationEvents`.
- `TimeProvider` para el tiempo, propiedades con sufijo `*Utc` y `Guid.CreateVersion7()` para identificadores ordenados por tiempo.
- Un handler por archivo y límites de dependencia verificados por los tests de arquitectura.

### 3.4 OpenAPI v1

- Todo cambio de endpoints o DTOs actualiza `docs/api/openapi.v1.json` y regenera `libs/shared/data-access/src/generated/openapi.types.ts` con `npm run api:types` en el Front **antes** de tocar componentes.
- No se escribe ningún DTO a mano ni se consume un contrato sin regenerar tipos.

### 3.5 Frontend (NalunPos-Web)

- HTTP solo en `@nalunpos/shared/data-access` cuando el servicio es transversal; `features/<feature>/data-access` cuando es exclusivo del feature (Paso 5).
- Componentes `standalone: true` + `OnPush`, con Signals y Signal Forms (cero `ReactiveFormsModule`).
- Tailwind v4 + SCSS (cero archivos `.css`), 0 `any` y 0 `eslint-disable` en producción.
- Los E2E inspeccionan storage únicamente para afirmar ausencia de tokens; nunca para persistir sesión.

### 3.6 Contrato REST

- Las actualizaciones de recursos existentes se exponen con `PATCH` (parcial) y queda prohibido `PUT`.
- No existen endpoints `DELETE` sobre datos de negocio o financieros: se desactivan por estado o soft delete (por ejemplo `TenantStatus` o `IsActive`).
- Cualquier excepción a estas dos reglas exige un ADR aprobado antes de implementarse.

### 3.7 Listado de Tenants: extensión de filtros y deuda de escala

El listado de tenants (`GET /api/v1/platform/tenants`) se diseñó para crecer sin reestructurar la base. Para añadir un filtro nuevo bastan tres puntos, sin tocar el flujo de paginación ni la cancelación de peticiones:

1. **Contrato/estado:** un campo en el objeto de filtro del frontend (`TenantListQuery`, derivado de OpenAPI) y su propiedad equivalente en `GetTenantsRequest`/`GetTenantsQuery` del backend.
2. **Persistencia:** una cláusula `Where` en `TenantRepository.GetPagedAsync`, aplicada solo si el filtro tiene valor, junto con su prueba de integración real contra SQL Server.
3. **UI:** una sección o control en `drawerConfig` del `TenantListComponent` (`checkboxes`, `select`, `range` o `date-range`) y el binding correspondiente a la query.

El rango de fechas es `[createdFrom, createdTo)`: `createdFrom` inclusivo y `createdTo` **EXCLUSIVO**, ambos instantes UTC. El frontend convierte el día local seleccionado al inicio de ese día local (`createdFrom`) y al inicio del día siguiente local (`createdTo`) antes de enviarlo.

**Deuda de escala (no implementada, umbral cuantitativo):** si la plataforma supera **~10 000 tenants**, la búsqueda `LIKE '%x%'` deja de ser adecuada. En ese momento se reemplazará por búsqueda por prefijo (`LIKE 'x%'`) o full-text, y se añadirá un índice compuesto `(Status, CreatedAtUtc)` para sostener los filtros de estado y fecha. Hasta alcanzar el umbral no se añade el índice ni se cambia la semántica de búsqueda.

---

## 4. (c) Deuda absorbible

Es deuda que **puede absorberse dentro de un slice** siempre que se registre y no afecte la capacidad principal:

- ramas de error poco probables o mensajes de UI mejorables;
- cobertura de pantallas secundarias cuando la ruta principal ya está probada;
- optimizaciones de rendimiento dentro del presupuesto vigente;
- normalización de encabezados o estilo en documentos históricos;
- refactors internos sin cambio de contrato ni de comportamiento;
- pruebas E2E de casos extremos que ya están cubiertas por pruebas de integración reales.

La deuda absorbible debe anotarse en el PR o en `docs/STATUS.md` con **fecha, motivo y condición de salida**. No se acepta «lo vemos luego» sin registro. La deuda que toca un invariante del apartado 3 **no es absorbible**.

---

## 5. (d) Plantilla de slice

Usar esta plantilla como checklist del PR. Los pasos se ejecutan en orden, pero el slice se corta por capacidad, no por paso.

### Paso 0 — Búsqueda y plan previo (5 líneas, archivos exactos)

Antes de escribir código, el PR incluye un plan de **exactamente 5 líneas** con archivos exactos:

1. **Capacidad:** `<nombre de la capacidad y valor de negocio>`.
2. **Actor y resultado observable:** `<actor> ejecuta <flujo> y obtiene <resultado verificable en NalunPos-Web>`.
3. **Archivos API exactos:** `<rutas .cs de dominio, comando/query, handler y validador>`.
4. **Archivos de persistencia y contrato exactos:** `docs/api/openapi.v1.json`, `<configuración EF, migración y repositorio .cs>`.
5. **Archivos Front exactos:** `<servicio en libs/shared/data-access o feature, componente, plantilla y spec .ts/.html>`.

Ejemplo real para el slice de stock inicial:

1. **Capacidad:** registrar stock inicial de un producto en un almacén.
2. **Actor y resultado observable:** el operador registra la cantidad inicial y `NalunPos-Web` muestra el stock disponible en el almacén.
3. **Archivos API exactos:** `src/Pos.Application/Inventory/Commands/RecordInventoryMovementCommand.cs`, `src/Pos.Application/Inventory/Commands/RecordInventoryMovementCommandValidator.cs`, `src/Pos.Domain/Entities/StockLevel.cs`, `src/Pos.Domain/Entities/InventoryMovement.cs`.
4. **Archivos de persistencia y contrato exactos:** `docs/api/openapi.v1.json`, `src/Pos.Infrastructure/Persistence/Outbox/OutboxMessage.cs`, `src/Pos.Infrastructure/Persistence/Configurations/StockLevelConfiguration.cs`, `src/Pos.Infrastructure/Persistence/Configurations/InventoryMovementConfiguration.cs` y la migración nueva `src/Pos.Infrastructure/Migrations/<timestamp>_InitialStock.cs`.
5. **Archivos Front exactos:** `apps/NalunPos-Web/src/app/features/inventario/data-access/stock-level-api.service.ts`, `apps/NalunPos-Web/src/app/features/inventario/components/stock-adjustment-form/stock-adjustment-form.component.ts`, `apps/NalunPos-Web/src/app/features/inventario/components/stock-adjustment-form/stock-adjustment-form.component.html` y `libs/shared/data-access/src/generated/openapi.types.ts`.

Buscar capacidades equivalentes en API (`src/Pos.Application`, `src/Pos.Domain`, controladores) y en Front (`libs/shared`, `apps/*/src/app/features`) antes de fijar esos archivos. Identificar si el cambio exige ADR (estructura, dependencia, seguridad o contrato nuevo).

### Paso 1 — Contrato y modelo

- Definir o ajustar el contrato HTTP (request/response, errores, códigos) y los eventos de integración si cruza módulos.
- Actualizar el snapshot OpenAPI y regenerar tipos; no escribir DTO a mano en el frontend.
- Definir el modelo de dominio y sus invariantes antes de la persistencia.

### Paso 2 — Dominio

- Implementar entidades, value objects y reglas en `Pos.Domain` (API) o modelos/servicios puros (Front), sin dependencias de infraestructura.
- **Stock inicial es un caso de uso de Inventario**, no un campo editable de Products: se registra con `StockLevel` + `InventoryMovement` para que Ventas/Caja descuente stock real sin esperar al Slice 3.
- Añadir pruebas solo donde haya riesgo real (invariantes de dominio, concurrencia o límites); no baterías de unitarias con mocks.

### Paso 3 — Aplicación y persistencia

- Un handler/query por archivo, con validación de entrada y autorización `[RequiresTenant]` + `[HasPermission]`.
- Persistencia a través del repositorio y del contexto tenant-aware; migración versionada si cambia el esquema.
- En operaciones críticas, un único `SaveChangesAsync` que incluya `StockLevel` + `InventoryMovement` + `OutboxMessages`.

### Paso 4 — API

- Exponer el endpoint bajo `/api/v1/...`, con el controlador delgado y el contrato ya definido.
- Verificar autorización, tenant y errores tipados.
- Actualizar la matriz de autorización si el endpoint lo requiere.

### Paso 5 — Frontend

- Servicio de acceso a datos en la ubicación canónica (`libs/shared/data-access` si es transversal; `features/<feature>/data-access` si es exclusivo).
- Componente contenedor con los cuatro estados (`loading`, `empty`, `error`, `success`) y componente de presentación sin HTTP.
- Signal Forms, Signals, `OnPush`, control flow nativo y estilos según los ADRs vigentes.

### Paso 6 — Pruebas reales y smoke

- **Mínimo 2 pruebas de integración reales contra SQL Server:** una funcional de punta a punta y una obligatoria de aislamiento cross-tenant.
- Prohibidas las baterías de unitarias con mocks; solo se añaden pruebas donde hay riesgo (invariantes, concurrencia, RLS, contrato).
- Flujo funcional completo en `NalunPos-Web` contra la API real; smoke de sesión/CSP solo si el cambio los toca.
- Verificar que el nuevo slice no degrada las guardas existentes.

### Paso 7 — Cierre

- Ejecutar las guardas completas (`lint`, `format`, `api:types:check`, pruebas, build, `verify:csp`, `verify:docs`, auditoría).
- Actualizar documentación y `docs/STATUS.md` con cifras **medidas**.
- Registrar deuda absorbible (UI/UX o ergonomía) para el siguiente slice y confirmar que ningún invariante quedó pendiente.

### Checklist de aprobación

- [ ] Commit nuevo, push con SHA y CI en verde en API y Front.
- [ ] Mínimo 2 pruebas de integración reales contra SQL Server: funcional y aislamiento cross-tenant.
- [ ] Flujo funcional completo en `NalunPos-Web`.
- [ ] Un único `SaveChangesAsync` con `StockLevel` + `InventoryMovement` + `OutboxMessages` en operaciones críticas.
- [ ] Invariantes de la sección 3 intactos; deuda de UI/UX anotada para el siguiente slice.

---

## 6. (e) Orden de módulos

El orden es de **dependencia**, no un calendario. Un módulo empieza cuando su contrato de entrada está cerrado y probado.

1. **Plataforma y tenants** — cerrado (API `d332c9e`, Front `4c40b83`).
2. **Auth, roles y usuarios** — cerrado; cualquier cambio vuelve a ser un slice con ADR propio.
3. **Estructura operativa:** sucursales, almacenes, cajas y dispositivos POS.
4. **Catálogo:** categorías, productos, proveedores y clientes.
5. **Inventario:** ledger/stock, **stock inicial**, ajustes y transferencias (respetando `inventory-001` a `inventory-003`). El stock inicial se entrega aquí, como caso de uso de Inventario, antes de Ventas/Caja.
6. **Compras:** órdenes de compra y recepción.
7. **Ventas/POS:** venta, carrito y cierre operativo. Descuenta stock real desde el primer flujo de venta porque el stock inicial ya existe como `StockLevel` + `InventoryMovement`, sin esperar al Slice 3.
8. **Cobros y facturación:** pagos, facturas y numeración.
9. **Notificaciones y gobierno de IA:** solo cuando exista un consumidor real y contrato cerrado.
10. **Reportes y previsión:** sobre datos ya estables, nunca antes de cerrar su fuente.

Reglas:

- No se abre un módulo si su dependencia aguas arriba sigue en deuda de contrato.
- No se ejecutan dos slices que escriban la misma entidad sin coordinar concurrencia y migraciones.
- Un módulo transversal (notificaciones, IA) no bloquea un slice de negocio; se integra cuando aporta valor observable.
- **El stock inicial no se escribe desde Products:** es un movimiento de Inventario que produce `StockLevel` y `InventoryMovement`, para que Ventas/Caja descuente stock real sin esperar al Slice 3.

---

## 7. (f) Regla de reutilización

**Primero buscar; luego extender; solo al final crear.**

1. **Buscar** en handlers, queries, repositorios, servicios, componentes, modelos y tokens existentes. La búsqueda se evidencia en el PR (rutas o nombres encontrados).
2. **Reutilizar** la capacidad canónica si cubre el caso, aunque requiera un parámetro adicional o una pequeña generalización.
3. **Extender** la ubicación canónica cuando la variación es legítima: añadir el caso, sus pruebas y, si cambia el contrato, actualizarlo.
4. **Crear** solo si no existe equivalente. Justificar en el PR por qué la capacidad es distinta y dónde vive; si es transversal, ubicarla en `libs/shared` (Front) o en el módulo de aplicación correspondiente (API).
5. **Prohibido duplicar** una capacidad con otro nombre, copiar un handler para «no tocar el existente» o crear un servicio local que replique uno compartido.

Si la reutilización exige cambiar un invariante o el contrato de forma incompatible, se trata como cambio arquitectónico: ADR y slice propio.

---

## 8. Verificación y cierre

| Repositorio | Guardas obligatorias                                                                                                                                                                 |
| :---------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend    | `npm run lint`, `npm run format`, `npm run api:types:check`, pruebas con cobertura, build de producción, `npm run verify:csp`, `npm run verify:docs`, `npm audit --audit-level=high` |
| Backend     | `dotnet build`, pruebas de integración reales contra SQL Server (mínimo 2), pruebas de arquitectura y verificación del snapshot OpenAPI                                              |

El slice termina cuando la capacidad está demostrada y las guardas están verdes. **No se empuja con CI rojo** y no se usa `--amend` ni `--force` sobre ramas sincronizadas.

### 8.1 SQL Server gratuito en local y en CI

La prueba funcional y la de aislamiento cross-tenant corren contra SQL Server real, no contra un proveedor en memoria. SQL Server Developer y Express son gratuitos para desarrollo y pruebas; el contenedor de referencia usa Developer.

**Local (contenedor, Developer):**

```bash
docker run --name nalunpos-sql \
  -e "ACCEPT_EULA=Y" \
  -e "MSSQL_SA_PASSWORD=Your_password123!" \
  -e "MSSQL_PID=Developer" \
  -p 1433:1433 \
  -d mcr.microsoft.com/mssql/server:2022-latest
```

Cadena de conexión local: `Server=localhost,1433;Database=PosIntegrationTests;User Id=sa;Password=Your_password123!;TrustServerCertificate=True;`

**CI (GitHub Actions, servicio contenedor):**

```yaml
services:
  sqlserver:
    image: mcr.microsoft.com/mssql/server:2022-latest
    env:
      ACCEPT_EULA: 'Y'
      MSSQL_SA_PASSWORD: 'Your_password123!'
      MSSQL_PID: 'Developer'
    ports:
      - 1433:1433
```

La contraseña anterior es solo de desarrollo/CI; en entornos reales se usa User Secrets o el gestor de secretos del despliegue. La prueba de aislamiento cross-tenant debe ejecutarse con el mismo SQL Server real y RLS activo, no con mocks.

---

## 9. Relación con otros documentos

- [ADR 0019 — Entrega por vertical slices](../architecture/adr/0019-entrega-por-vertical-slices.md) (Frontend).
- [ADR 0040 — Entrega por vertical slices](https://github.com/DanielGB230/NalunPos-Api/blob/main/docs/architecture/adr/0040-entrega-por-vertical-slices.md) (Backend).
- [Guía de nuevas features](./new-feature.md): detalle de estructura de una feature ya existente; la secuencia por fases/micro-bloques queda reemplazada por el ADR 0019.
- [STATUS](../STATUS.md): cifras medidas y deuda vigente.
- ADRs de arquitectura vigentes: `docs/architecture/adr/README.md`.
