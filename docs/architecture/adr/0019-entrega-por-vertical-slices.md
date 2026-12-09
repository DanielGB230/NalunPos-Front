# ADR 0019 — Entrega por Vertical Slices

- **Estado:** Aceptado
- **Fecha:** 2026-12-09
- **Ámbito:** Ritmo de entrega de `NalunPos-Front` y `NalunPos-Api`; no altera la arquitectura ni los contratos vigentes

---

## Contexto

Tras cuatro meses de construcción de la base, el bloque de Auth, Roles, Sesión y Tenants quedó cerrado y verificado en ambos repositorios: API en `d332c9e` y Frontend en `4c40b83`. Ese cierre incluyó contrato canónico de roles, refresh rotativo con cookie `HttpOnly`, aislamiento multi-tenant, snapshot OpenAPI y guardas de CI.

La base se construyó con una secuencia horizontal por fases y micro-bloques: primero contratos, después dominio, aplicación, persistencia y finalmente UI. Ese orden fue útil para estabilizar cimientos, pero impone un costo que ya no se justifica:

- una capacidad no se puede demostrar hasta que todas las capas cierran, aunque el valor esté listo en una de ellas;
- los micro-bloques multiplican la coordinación y acumulan integración tardía;
- el trabajo pendiente se percibe como una lista de capas, no como capacidades del negocio;
- la deuda de una capa bloquea capacidades completas de otras capas.

El requisito es cambiar el **ritmo** de entrega sin cambiar la **arquitectura**. El detalle operativo vive en la [Guía de Entrega por Vertical Slices](../../guides/vertical-slice.md).

---

## Decisión

Se adopta la entrega por **vertical slices** para todo trabajo nuevo en ambos repositorios.

> **Principio rector (literal):** el vertical slice cambia el **RITMO** de entrega, **no la ARQUITECTURA**. Se respeta el monolito modular, un handler por archivo, los límites entre módulos, el aislamiento multi-tenant y las guardas de CI. Cada slice se diseña para escalar. Está prohibido construir «a la bolada», saltarse invariantes o duplicar capacidades: **primero se busca y se reutiliza**. Pragmatismo significa **sin sub-fases y sin sobreingeniería (YAGNI)**, no significa **sin diseño**.

Reglas vinculantes:

1. **Un slice es una capacidad observable de punta a punta**, no una capa ni un micro-bloque. Atraviesa solo las capas que la capacidad necesita.
2. **No se permiten sub-fases ni micro-bloques.** Si la capacidad no cabe, se reduce el alcance; no se fragmenta por capa técnica.
3. **Cada slice se diseña para escalar:** contrato primero, tenant y RLS, concurrencia e idempotencia cuando aplique, y pruebas proporcionales al riesgo.
4. **La arquitectura permanece intacta:** monolito modular, un handler por archivo, límites de módulo, multi-tenant, contratos OpenAPI y guardas de CI. Un cambio que rompa cualquiera de estos puntos exige un ADR propio, no una excepción dentro del slice.
5. **Reutilización obligatoria:** antes de crear, se busca en handlers, queries, repositorios, servicios, componentes y tokens existentes. Se reutiliza o se extiende la ubicación canónica; no se duplica una capacidad.
6. **Un slice deja el sistema desplegable o reversible:** sin migraciones a medias, sin endpoints huérfanos que rompan el arranque y sin deuda que oculte un invariante.
7. **La deuda absorbible se registra** con fecha, motivo y condición de salida. Los invariantes de la guía (sección 3) nunca se registran como deuda.
8. **El cierre exige evidencia:** capacidad demostrada, contrato y tipos sincronizados, pruebas verdes y CI en verde. No se empuja con CI rojo.

La [Guía de Entrega por Vertical Slices](../../guides/vertical-slice.md) contiene los criterios de aprobación (a), los invariantes que nunca pasan como deuda (b), la deuda absorbible (c), la plantilla de slice (d), el orden de módulos (e) y la regla de reutilización (f). Es de cumplimiento obligatorio y se actualiza con el mismo ADR cuando cambie el modo de entrega, no cuando cambie una capacidad concreta.

El backend adopta la misma decisión en el [ADR 0040](https://github.com/DanielGB230/NalunPos-Api/blob/main/docs/architecture/adr/0040-entrega-por-vertical-slices.md), con su propio resumen operativo y el enlace a esta guía canónica.

---

## Alternativas evaluadas

| Alternativa                                                | Motivo de rechazo                                                                                                                           |
| :--------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ |
| Mantener la secuencia horizontal por capas y micro-bloques | El valor sigue sin ser demostrable hasta cerrar todas las capas y la coordinación crece con cada micro-bloque.                              |
| Entregar módulos completos «big bang»                      | Aumenta el tamaño del cambio, el riesgo de integración y el tiempo sin retroalimentación; choca con el presupuesto de revisión y CI.        |
| Adoptar «moverse rápido» sin invariantes                   | Duplica capacidades, relaja multi-tenancy y contratos, y traslada el costo a incidentes; contradice los ADRs 0001, 0002, 0007, 0015 y 0016. |
| Crear una fábrica de features sin criterios de cierre      | Produce slices incompletos y deuda no registrada; no hay evidencia de capacidad ni de no regresión.                                         |

---

## Consecuencias

**Positivas**

- Cada entrega demuestra una capacidad real y permite retroalimentación temprana.
- Se reduce la integración tardía y el trabajo en curso por capa.
- La reutilización se vuelve una decisión explícita y verificable en el PR.
- El estado del producto se explica por capacidades, no por porcentajes de capas.
- La arquitectura, los contratos y las guardas de CI se conservan sin cambios.

**Costos y límites**

- Exige disciplina de alcance: un slice grande se reduce, no se subdivide en fases.
- Requiere buscar y documentar reutilización antes de escribir código nuevo.
- Algunas capacidades dependen de contratos aguas arriba y no pueden adelantarse; el orden de módulos de la guía lo hace explícito.
- La deuda absorbible debe registrarse; no desaparece por entregar más rápido.

**Lo que no cambia**

- El monolito modular, la separación por módulos y el handler único por archivo.
- El aislamiento multi-tenant, RLS y la resolución del tenant desde el token.
- El contrato canónico de roles, la sesión fail-closed y las políticas de autorización.
- El snapshot OpenAPI, los tipos generados y la detección de deriva.
- Las guardas de lint, formato, pruebas, build, CSP, auditoría y `verify:docs`.

---

## Evidencia de aplicación

- Guía canónica: `docs/guides/vertical-slice.md`.
- ADR equivalente del backend: `NalunPos-Api/docs/architecture/adr/0040-entrega-por-vertical-slices.md`.
- Punto de partida verificado: Auth/Roles/Tenants cerrado en API `d332c9e` y Front `4c40b83`, con árbol limpio y CI en verde.
- El primer slice posterior a este ADR debe declarar en su PR: capacidad, límites, reutilización encontrada, pruebas y deuda absorbible.

---

## Documentos reemplazados

La planificación por fases y micro-bloques (`F1.x`) queda **reemplazada por este ADR 0019** como modo de entrega. Los documentos históricos que la describen se conservan sin borrar; cuando se citen, deben indicar esta sustitución. La estructura interna de una feature descrita en [`docs/guides/new-feature.md`](../../guides/new-feature.md) sigue vigente; lo reemplazado es la secuencia de entrega, no la arquitectura de carpetas.
