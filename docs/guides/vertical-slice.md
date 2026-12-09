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

Un slice se aprueba solo si cumple **todos** estos criterios:

| #   | Criterio                   | Evidencia exigible                                                                                                                                         |
| :-- | :------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Valor observable           | Un actor real puede ejecutar la capacidad de principio a fin en el entorno local o de CI.                                                                  |
| 2   | Alcance cerrado            | El slice tiene un límite explícito; lo que queda fuera está identificado y no bloquea el uso de la capacidad.                                              |
| 3   | Contrato primero           | Si cambia la API, el snapshot OpenAPI v1 y los tipos generados se actualizan en el mismo slice (`api:types:check` en verde).                               |
| 4   | Dominio con invariantes    | Las reglas de negocio viven en dominio/aplicación, no en controladores ni componentes; los casos inválidos tienen prueba.                                  |
| 5   | Multi-tenant fail-closed   | Toda consulta y escritura de negocio pasa por el aislamiento de tenant vigente (RLS, filtros y contexto); no hay `TenantId` desde el cliente.              |
| 6   | Límites de módulo intactos | No hay imports cruzados entre features ni dependencias prohibidas por `eslint.config.js` o por los tests de arquitectura.                                  |
| 7   | Reutilización verificada   | Se buscó una capacidad equivalente antes de crear una nueva y se documenta por qué se reutiliza o por qué se extiende.                                     |
| 8   | Pruebas proporcionales     | Unitarias de dominio/aplicación, integración cuando hay persistencia o RLS, y E2E o smoke cuando hay flujo de usuario.                                     |
| 9   | CI en verde                | Lint, formato, tipos, pruebas, build, CSP, auditoría y verificación documental pasan sin anotaciones nuevas.                                               |
| 10  | Documentación sincronizada | Se actualizan guía, ADR, contrato o `docs/STATUS.md` solo cuando el cambio lo exige; no se copian cifras sin medirlas.                                     |
| 11  | Desplegable o reversible   | El slice no deja migraciones a medias ni endpoints sin consumidor que rompan el arranque; si es riesgoso, se despliega detrás de una bandera ya existente. |
| 12  | Sin deuda oculta           | La deuda absorbible se registra con fecha, motivo y condición de salida; los invariantes del apartado 3 nunca se registran como deuda.                     |

**Regla de oro:** un slice no se aprueba por «compilar y pasar tests», sino por **demostrar la capacidad** y **no degradar ninguna guarda**.

---

## 3. (b) Invariantes que nunca pasan como deuda

Estos puntos **no se negocian** y no pueden diferirse a un slice posterior:

1. **Arquitectura y límites:** monolito modular, dependencias permitidas, un handler por archivo, una responsabilidad por archivo y ausencia de imports cruzados entre features.
2. **Multi-tenancy:** resolución del tenant desde el token, RLS y filtros globales activos, `TenantId` nunca aceptado desde el cliente.
3. **Autenticación y autorización:** contrato canónico de roles, fail-closed, guards y políticas de autorización vigentes. No se toca Auth/Roles/Sesión sin un slice y un ADR propios.
4. **Contrato público:** snapshot OpenAPI v1 determinista, tipos generados sin deriva, versionado de eventos de integración y compatibilidad de errores.
5. **Persistencia e integridad:** migraciones versionadas, concurrencia optimista donde aplique, ledger/stock sin escrituras fuera de su handler y outbox transaccional cuando cruza módulos.
6. **Tiempo y dinero:** instantes UTC con sufijo `Z`, `TimeProvider` en lugar de relojes estáticos, importes y cantidades con precisión explícita.
7. **Seguridad:** sin secretos en el repositorio, sin tokens en storage web, CSP estricta, sin `innerHTML` ni `bypassSecurityTrust*`.
8. **Tipado y calidad:** cero `any` y cero `eslint-disable` en producción, cero `console.*`, warnings de compilación tratados como errores.
9. **Guardas de CI:** lint, formato, pruebas, build, presupuestos, CSP, auditoría de dependencias y `verify:docs`. Una guarda roja no se silencia ni se excluye para «desbloquear» el slice.
10. **Reutilización:** no se duplica una capacidad existente; si se extiende, se hace en su ubicación canónica y con pruebas de regresión.

> Si un requisito obliga a romper cualquiera de estos invariantes, **no es un slice**: es un cambio arquitectónico que exige ADR, revisión y un plan propio.

---

## 4. (c) Deuda absorbible

Es deuda que **puede absorberse dentro de un slice** siempre que se registre y no afecte la capacidad principal:

- ramas de error poco probables o mensajes de UI mejorables;
- cobertura de pantallas secundarias cuando la ruta principal ya está probada;
- optimizaciones de rendimiento dentro del presupuesto vigente;
- normalización de encabezados o estilo en documentos históricos;
- refactors internos sin cambio de contrato ni de comportamiento;
- pruebas E2E de casos extremos que ya están cubiertas por unitarias/integración.

La deuda absorbible debe anotarse en el PR o en `docs/STATUS.md` con **fecha, motivo y condición de salida**. No se acepta «lo vemos luego» sin registro. La deuda que toca un invariante del apartado 3 **no es absorbible**.

---

## 5. (d) Plantilla de slice

Usar esta plantilla como checklist del PR. Los pasos se ejecutan en orden, pero el slice se corta por capacidad, no por paso.

### Paso 0 — Búsqueda y encuadre

- Buscar capacidades equivalentes en API (`src/Pos.Application`, `src/Pos.Domain`, controladores) y en Front (`libs/shared`, `apps/*/src/app/features`).
- Escribir en el PR: capacidad, actor, resultado observable, límites y dependencias.
- Identificar si el cambio exige ADR (estructura, dependencia, seguridad o contrato nuevo).

### Paso 1 — Contrato y modelo

- Definir o ajustar el contrato HTTP (request/response, errores, códigos) y los eventos de integración si cruza módulos.
- Actualizar el snapshot OpenAPI y regenerar tipos; no escribir DTO a mano en el frontend.
- Definir el modelo de dominio y sus invariantes antes de la persistencia.

### Paso 2 — Dominio

- Implementar entidades, value objects y reglas en `Pos.Domain` (API) o modelos/servicios puros (Front), sin dependencias de infraestructura.
- Añadir pruebas de las reglas válidas e inválidas.

### Paso 3 — Aplicación y persistencia

- Un handler/query por archivo, con validación de entrada y autorización.
- Persistencia a través del repositorio y del contexto tenant-aware; migración versionada si cambia el esquema.
- Pruebas de handler y, si hay SQL/RLS/concurrencia, prueba de integración.

### Paso 4 — API

- Exponer el endpoint bajo `/api/v1/...`, con el controlador delgado y el contrato ya definido.
- Verificar autorización, tenant y errores tipados.
- Actualizar la matriz de autorización si el endpoint lo requiere.

### Paso 5 — Frontend

- Servicio de acceso a datos en la ubicación canónica (`libs/shared/data-access` si es transversal; `features/<feature>/data-access` si es exclusivo).
- Componente contenedor con los cuatro estados (`loading`, `empty`, `error`, `success`) y componente de presentación sin HTTP.
- Signal Forms, Signals, `OnPush`, control flow nativo y estilos según los ADRs vigentes.

### Paso 6 — Pruebas y smoke

- Unitarias de servicios y componentes (incluidos los cuatro estados).
- Integración/E2E del flujo principal; smoke real solo si el cambio toca sesión, CSP o integración con la API viva.
- Verificar que no se degrada la cobertura existente.

### Paso 7 — Cierre

- Ejecutar las guardas completas (`lint`, `format`, `api:types:check`, pruebas, build, `verify:csp`, `verify:docs`, auditoría).
- Actualizar documentación y `docs/STATUS.md` con cifras **medidas**.
- Registrar deuda absorbible y confirmar que ningún invariante quedó pendiente.

### Checklist de aprobación

- [ ] Capacidad demostrable de punta a punta.
- [ ] Contrato y tipos sincronizados.
- [ ] Dominio con invariantes probados.
- [ ] Tenant/RLS/autorización verificados.
- [ ] Sin duplicación de capacidades.
- [ ] Pruebas unitarias, integración y E2E según aplique.
- [ ] Guardas de CI en verde.
- [ ] Deuda absorbible registrada; invariantes intactos.

---

## 6. (e) Orden de módulos

El orden es de **dependencia**, no un calendario. Un módulo empieza cuando su contrato de entrada está cerrado y probado.

1. **Plataforma y tenants** — cerrado (API `d332c9e`, Front `4c40b83`).
2. **Auth, roles y usuarios** — cerrado; cualquier cambio vuelve a ser un slice con ADR propio.
3. **Estructura operativa:** sucursales, almacenes, cajas y dispositivos POS.
4. **Catálogo:** categorías, productos, proveedores y clientes.
5. **Inventario:** ledger/stock, ajustes y transferencias (respetando `inventory-001` a `inventory-003`).
6. **Compras:** órdenes de compra y recepción.
7. **Ventas/POS:** venta, carrito y cierre operativo.
8. **Cobros y facturación:** pagos, facturas y numeración.
9. **Notificaciones y gobierno de IA:** solo cuando exista un consumidor real y contrato cerrado.
10. **Reportes y previsión:** sobre datos ya estables, nunca antes de cerrar su fuente.

Reglas:

- No se abre un módulo si su dependencia aguas arriba sigue en deuda de contrato.
- No se ejecutan dos slices que escriban la misma entidad sin coordinar concurrencia y migraciones.
- Un módulo transversal (notificaciones, IA) no bloquea un slice de negocio; se integra cuando aporta valor observable.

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
| Backend     | `dotnet build`, pruebas unitarias/arquitectura/integración, verificación del snapshot OpenAPI, workflow de CI con SQL Server                                                         |

El slice termina cuando la capacidad está demostrada y las guardas están verdes. **No se empuja con CI rojo** y no se usa `--amend` ni `--force` sobre ramas sincronizadas.

---

## 9. Relación con otros documentos

- [ADR 0019 — Entrega por vertical slices](../architecture/adr/0019-entrega-por-vertical-slices.md) (Frontend).
- [ADR 0040 — Entrega por vertical slices](https://github.com/DanielGB230/NalunPos-Api/blob/main/docs/architecture/adr/0040-entrega-por-vertical-slices.md) (Backend).
- [Guía de nuevas features](./new-feature.md): detalle de estructura de una feature ya existente; la secuencia por fases/micro-bloques queda reemplazada por el ADR 0019.
- [STATUS](../STATUS.md): cifras medidas y deuda vigente.
- ADRs de arquitectura vigentes: `docs/architecture/adr/README.md`.
