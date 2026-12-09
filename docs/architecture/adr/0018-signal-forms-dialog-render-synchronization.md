# ADR 0018 — Sincronización Determinista de Signal Forms en Diálogos MatDialog bajo Zoneless

- **Estado:** Aceptado
- **Fecha:** 2026-12-08
- **Ámbito:** Signal Forms, MatDialog y smoke E2E real (`apps/NalunPos-Admin-Web`, `e2e/real`)

---

## Contexto

El alta de tenant desde la consola administrativa usa un `MatDialog` cuyo formulario se declara con Signal Forms (`form()`) y se enlaza a los `<input>` mediante la directiva `FormField` (`[formField]`). Durante el smoke real contra la API viva se observó que una escritura de Playwright ejecutada inmediatamente después de que el campo fuera visible se perdía: el valor del `<input>` y el modelo quedaban vacíos.

La instrumentación del fallo produjo dos evidencias:

1. **Excepción `NG0950`** (`Input "field" is required but no value is available yet`) lanzada desde `FormField.state()` y disparada por `HTMLInputElement.onInput`. Es decir, existía un `<input>` ya montado en el DOM cuyo evento `input` se atendía antes de que el enlace `[formField]` hubiera surtido efecto.
2. **Ventana temporal medible:** rellenar el campo inmediatamente después de `waitFor` dejaba modelo `""` y valor `""`; rellenarlo tras esperar 600 ms conservaba `"Delayed"` en ambos. La pérdida no es un fallo del formulario ni de la validación: el valor se escribe, y acto seguido el primer ciclo de renderizado de Signal Forms vuelca el modelo vacío sobre el control.

La causa raíz es una carrera de arranque entre dos piezas del framework:

- `MatDialog.open()` monta el componente en el overlay y programa su primera detección de cambios en el planificador zoneless; el nodo `<input>` queda visible antes de que terminen los efectos de renderizado asociados al control.
- Signal Forms crea el control de forma diferida (`controlCreate`) y sincroniza modelo → DOM en sus efectos de renderizado. Mientras esa sincronización no ha corrido, el evento `input` del usuario se aplica a un control aún no inicializado.

La ventana es inferior a un frame de renderizado y a la animación de entrada del diálogo, por lo que un usuario humano no puede teclear dentro de ella. No es, por tanto, un defecto alcanzable del producto: es una condición de carrera de la que solo puede aprovecharse un automatizador que escribe en el mismo instante en que el nodo aparece.

---

## Decisión

1. **No se altera el código de producción.** El formulario conserva `[formField]`, el diálogo conserva su apertura estándar y no se añaden retrasos artificiales, banderas de “listo” ni sincronizaciones manuales de detección de cambios. Hacerlo añadiría complejidad permanente para una ventana inalcanzable por el usuario.
2. **El smoke E2E sincroniza con el ciclo de renderizado, no con el reloj.** `waitForDialogFormBinding(page)` espera dos `requestAnimationFrame` encadenados más una macrotarea (`setTimeout(0)`), lo que garantiza que los efectos de renderizado de Signal Forms ya se ejecutaron antes de escribir. Después se afirma `toHaveValue(...)` para comprobar que el enlace tomó el valor en lugar de sobrescribirlo.
3. **El helper referencia este ADR** en su comentario, de modo que la espera queda documentada como sincronización de framework y no como un `sleep` arbitrario.
4. **La aserción del identificador fiscal compara en mayúsculas** (`documentNumber.toUpperCase()`) porque la tabla de tenants aplica `text-transform: uppercase`; el valor enviado a la API no se transforma.

---

## Alternativas evaluadas

| Alternativa                                             | Motivo de rechazo                                                                   |
| :------------------------------------------------------ | :---------------------------------------------------------------------------------- |
| `waitForTimeout(600)` antes de rellenar                 | Depende del reloj y de la máquina; frágil en CI y encubre la causa.                 |
| Reintentar el `fill` hasta que el valor persista        | Puede ocultar regresiones reales del enlace y duplica escrituras.                   |
| Banderas `isFormReady` / `inert` hasta el primer render | Complejidad de producción permanente para una ventana inalcanzable por una persona. |
| Sustituir Signal Forms por Reactive Forms               | Viola el ADR 0006 y no resuelve la carrera de montaje del overlay.                  |

---

## Consecuencias

- El smoke real de alta de tenant es determinista: 3/3 pruebas verdes sobre el mismo commit, sin esperas fijas.
- La espera es reutilizable por cualquier diálogo con Signal Forms y debe conservarse mientras `MatDialog` monte el componente antes de que Signal Forms complete su primer renderizado.
- Si una versión futura de Angular Material/Angular garantiza el enlace antes de exponer el nodo, el helper puede reducirse a una espera de visibilidad; la aserción `toHaveValue` seguirá detectando una regresión.
- No hay impacto en usuarios, en el bundle ni en la CSP: el cambio vive exclusivamente en `e2e/real`.

---

## Evidencia

| Comprobación                                  | Resultado medido                                                    |
| :-------------------------------------------- | :------------------------------------------------------------------ |
| Escritura inmediata tras ser visible el campo | Modelo `""` · `<input>` `""`                                        |
| Escritura tras 600 ms                         | Modelo `"Delayed"` · `<input>` `"Delayed"`                          |
| Origen de la excepción                        | `NG0950` en `FormField.state()` desde `HTMLInputElement.onInput`    |
| Smoke Admin tras el helper                    | 3/3 pruebas verdes; alta real `POST /api/v1/platform/tenants → 201` |
| Cambios en producción                         | Ninguno                                                             |

Archivos implicados:

- `apps/NalunPos-Admin-Web/src/app/features/tenants/components/tenant-create/tenant-create-form.component.ts`
- `apps/NalunPos-Admin-Web/src/app/features/tenants/components/tenant-create/tenant-create-form.component.html`
- `e2e/real/session-real.smoke.spec.ts`
