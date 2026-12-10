# Guía: Smoke Real de Sesión (E2E sin mocks)

Procedimiento manual para validar el ciclo de sesión del frontend contra una API local real, sin intercepción de endpoints. No forma parte de CI ni de `npm run e2e`: se ejecuta solo cuando se solicita explícitamente con `E2E_REAL=1`.

## 1. Qué valida

El modo real tiene dos proyectos independientes:

1. **`NalunPos-Web-Real-4200`** (`e2e/real/web-session-real.smoke.spec.ts`): su fixture (`e2e/real/tenant-admin-real.fixture.ts`) inicia sesión como SuperAdmin, crea un tenant con `POST /api/v1/platform/tenants`, lo activa con `PATCH /api/v1/platform/tenants/{id}/status` y usa el `TenantAdmin` resultante. La prueba ejecuta login → recarga con `POST /api/v1/auth/refresh` (cookie `nalunpos_rt` rotada) → ruta protegida `/categorias` → logout `204` → recarga posterior cuyo refresh devuelve `401`.
2. **`NalunPos-Admin-Real-4201`** (`e2e/real/session-real.smoke.spec.ts`): conserva el smoke de SuperAdmin. Login real → recarga con refresh → ruta protegida `/tenants` → logout `204` → refresh posterior `401`; además, un `401` protegido dispara un refresh real y un único reintento `200`.

Ambos comprueban que:

- La cookie `nalunpos_rt` es `HttpOnly`, `SameSite=Strict` y `Path=/api/v1/auth`.
- `document.cookie` no expone la cookie y el storage no contiene tokens (se inspecciona solo para afirmar su ausencia).
- Cada recarga dispara **exactamente 1** `POST /api/v1/auth/refresh`.
- No aparece ninguna respuesta `429`.

## 2. Requisitos previos

1. API local en `http://localhost:5073` con entorno `Development`:

   ```powershell
   cd D:\NalunPosApp\NalunPos-Api
   $env:ASPNETCORE_ENVIRONMENT='Development'
   $env:ConnectionStrings__DefaultConnection='Server=DANI\SQLEXPRESS;Database=NalunPosDb;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=true;'
   dotnet run --project src/Pos.Api -c Release --no-build --launch-profile http
   ```

2. Base de datos de desarrollo con el usuario semilla `admin@nalunpos.com` (`SuperAdmin`).
3. Dependencias del front instaladas (`npm ci`).

### 2.1 Esquema del API local y `SameSite=Strict` (no mezclar `http` y `https`)

El front de desarrollo se sirve en `http://localhost:4200` y `http://localhost:4201`. El fallback de `environment.ts` de ambas aplicaciones apunta al perfil `http` de la API (`http://localhost:5073`), nunca a `https://localhost:7232`.

Chrome aplica _schemeful same-site_: `http://localhost:4201` y `https://localhost:7232` cuentan como sitios distintos aunque compartan host. La cookie `nalunpos_rt` es `SameSite=Strict`, por lo que el navegador **bloquea el `Set-Cookie` del login** con `blockedReasons: ["SchemefulSameSiteStrict"]`; la cookie no se guarda y el `POST /auth/refresh` del F5 devuelve `401`, expulsando al usuario al login aunque CORS esté correctamente configurado.

Reglas para el arranque local:

- API con el perfil `http`: `dotnet run --project src/Pos.Api -c Release --no-build --launch-profile http` (solo `http://localhost:5073`).
- Front en `http://localhost:4200` / `http://localhost:4201` (modo desarrollo).
- No se arranca el front en `http` contra el perfil `https` de la API, ni al revés. Producción no cambia: front y API comparten `https` y el origen canónico.

Verificación manual del arreglo: iniciar sesión, pulsar F5 y confirmar que la ruta protegida se conserva y que en la pestaña Network el `POST /api/v1/auth/refresh` responde `200` con `Set-Cookie` aceptado (`nalunpos_rt`, `HttpOnly`, `SameSite=Strict`). Repetir en `NalunPos-Web` y en `NalunPos-Admin-Web`.

## 3. Variables de entorno

| Variable            | Ejemplo                 | Obligatoria |
| :------------------ | :---------------------- | :---------- |
| `E2E_REAL`          | `1`                     | Sí          |
| `E2E_REAL_EMAIL`    | `admin@nalunpos.com`    | Sí          |
| `E2E_REAL_PASSWORD` | contraseña local        | Sí          |
| `E2E_REAL_API_URL`  | `http://localhost:5073` | Sí          |

Sin las tres credenciales/variables el proyecto real se omite con un mensaje explícito.

El correo, nombre y documento del tenant se generan con un sufijo aleatorio por corrida para evitar `Tenant.AlreadyExists` y `User.EmailAlreadyExists`; un `409` aborta el setup con el cuerpo de la respuesta. La contraseña del `TenantAdmin` se genera en memoria con `node:crypto`, cumple longitud/mayúscula/número/símbolo y **nunca se imprime ni se escribe en disco ni en el repositorio**.

## 4. Ejecución

```powershell
cd D:\NalunPosApp\NalunPos-Front
$env:E2E_REAL='1'
$env:E2E_REAL_EMAIL='admin@nalunpos.com'
$env:E2E_REAL_PASSWORD='<contraseña-local>'
$env:E2E_REAL_API_URL='http://localhost:5073'

npx playwright test --project=NalunPos-Web-Real-4200
npx playwright test --project=NalunPos-Admin-Real-4201
```

En modo real, Playwright levanta (o reutiliza) **`NalunPos-Web` en `4200`** y **`NalunPos-Admin-Web` en `4201`**, ambos en modo desarrollo. El build de desarrollo se usa porque el CSP de producción solo permite el origen canónico y bloquearía la API local; los dos `index.dev.html` ya comparten el mismo CSP con `http://localhost:*` y `https://localhost:*`, por lo que no se requiere ninguna excepción ni se relaja el CSP de producción.

### 4.1 Aprovisionamiento real del TenantAdmin

El fixture usa exclusivamente los endpoints de producción de la API; no agrega seeders ni modifica el repositorio de la API. Tras crear el tenant lo activa con el endpoint real de estado, requisito para que el usuario pueda autenticarse. El fixture es worker-scoped: el tenant se crea una sola vez por ejecución del proyecto y sus credenciales permanecen en memoria. Al finalizar el worker lo desactiva con el mismo endpoint (`isActive: false`) dentro de `finally`; si la desactivación falla, se registra un aviso y nunca se enmascara el resultado de la prueba.

### 4.2 Límite de peticiones de autenticación

`NalunPos-Api` aplica `AuthPolicy` con **10 peticiones por minuto y por IP** a login, refresh y logout. Cada prueba consume entre 3 y 5 peticiones y el setup del tenant añade un login de SuperAdmin. Por eso:

- Las pruebas están agrupadas y no se paralelizan (`workers: 1`).
- Los dos proyectos se ejecutan en invocaciones separadas, con al menos un minuto de diferencia, para no agotar la ventana.
- Si aparece un `429`, espera a que expire la ventana y vuelve a ejecutar. **No se modifica el rate limit** para hacer pasar el smoke.

## 5. Evidencia esperada

La salida incluye, por cada petición relevante, método, URL, estado, `Cookie` de la petición, `Authorization` y `Set-Cookie` de la respuesta. Todos los secretos se enmascaran salvo sus primeros 6 caracteres. Ejemplo:

```text
[real-setup] TenantAdmin aprovisionado: tenant-admin-1a2b3c4d5e6f7890@e2e.local; tenantId=...; password=(no registrada)
[real] POST http://localhost:5073/api/v1/auth/login -> 200
[real]   request.cookie: (ausente)
[real]   response.set-cookie: nalunpos_rt=5c56ec***; max-age=604801; path=/api/v1/auth; samesite=strict; httponly
[real] POST http://localhost:5073/api/v1/auth/refresh -> 200
[real]   request.cookie: nalunpos_rt=5c56ec***
[real]   response.set-cookie: nalunpos_rt=bf6a46***; max-age=604801; path=/api/v1/auth; samesite=strict; httponly
[real] GET http://localhost:5073/api/v1/categories?pageNumber=1&pageSize=10 -> 200
[real] POST /auth/refresh contabilizados: 1
[real] Respuestas 429: 0
```

La rotación se verifica comparando el valor completo de la cookie antes y después del refresh; en la evidencia solo se muestran los primeros 6 caracteres.

## 6. Alcance y límites

- El smoke real es **manual y fuera de CI**; CI conserva los 15 E2E con mocks.
- El smoke no modifica `package.json` ni el lockfile.
- No altera el código ni la configuración de la API ni el rate limit; el único efecto en datos es el tenant de prueba único creado por los endpoints reales, que el fixture desactiva al finalizar el worker.
- Los E2E no usan storage para persistir sesión: solo lo leen para afirmar que no contiene tokens.
