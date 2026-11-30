# Guía: Smoke Real de Sesión (E2E sin mocks)

Procedimiento manual para validar el ciclo de sesión del frontend contra una API local real, sin intercepción de endpoints. No forma parte de CI ni de `npm run e2e`: se ejecuta solo cuando se solicita explícitamente con `E2E_REAL=1`.

## 1. Qué valida

`e2e/real/session-real.smoke.spec.ts` ejecuta dos pruebas agrupadas:

1. Login real → recarga con `POST /api/v1/auth/refresh` (cookie `nalunpos_rt` rotada) → navegación a una ruta protegida → logout `204` → recarga posterior cuyo refresh devuelve `401`.
2. Recarga en ruta protegida con refresh `200` → `401` protegido que dispara un refresh real y un único reintento `200`.

Además comprueba que:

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

## 3. Variables de entorno

| Variable            | Ejemplo                 | Obligatoria |
| :------------------ | :---------------------- | :---------- |
| `E2E_REAL`          | `1`                     | Sí          |
| `E2E_REAL_EMAIL`    | `admin@nalunpos.com`    | Sí          |
| `E2E_REAL_PASSWORD` | contraseña local        | Sí          |
| `E2E_REAL_API_URL`  | `http://localhost:5073` | Sí          |

Sin las tres credenciales/variables el proyecto real se omite con un mensaje explícito.

## 4. Ejecución

```powershell
cd D:\NalunPosApp\NalunPos-Front
$env:E2E_REAL='1'
$env:E2E_REAL_EMAIL='admin@nalunpos.com'
$env:E2E_REAL_PASSWORD='<contraseña-local>'
$env:E2E_REAL_API_URL='http://localhost:5073'

npx playwright test --project=NalunPos-Admin-Real-4201
npx playwright test --project=NalunPos-Admin-Real-4200
```

Playwright levanta (o reutiliza) `NalunPos-Admin-Web` en modo desarrollo en los puertos `4200` y `4201`. El build de desarrollo se usa porque el CSP de producción solo permite el origen canónico y bloquearía la API local.

### 4.1 Por qué ambos orígenes sirven `NalunPos-Admin-Web`

El único usuario sembrado en la base de desarrollo es `SuperAdmin` (`TenantId NULL`). `NalunPos-Web` (4200) aplica `roleGuard(TENANT_ROLES)` y redirigiría a `/forbidden`, por lo que no permitiría completar el ciclo de sesión. Servir la misma aplicación administrativa en `4200` y `4201` permite verificar la cookie cross-origin desde ambos orígenes permitidos sin inventar usuarios ni tocar la API.

### 4.2 Límite de peticiones de autenticación

`NalunPos-Api` aplica `AuthPolicy` con **10 peticiones por minuto y por IP** a login, refresh y logout. Cada prueba consume entre 3 y 5 peticiones. Por eso:

- Las pruebas están agrupadas y no se paralelizan (`workers: 1`).
- Los dos proyectos se ejecutan en invocaciones separadas, con al menos un minuto de diferencia, para no agotar la ventana.
- Si aparece un `429`, espera a que expire la ventana y vuelve a ejecutar. **No se modifica el rate limit** para hacer pasar el smoke.

## 5. Evidencia esperada

La salida incluye, por cada petición relevante, método, URL, estado, `Cookie` de la petición, `Authorization` y `Set-Cookie` de la respuesta. Todos los secretos se enmascaran salvo sus primeros 6 caracteres. Ejemplo:

```text
[real] POST http://localhost:5073/api/v1/auth/login -> 200
[real]   request.cookie: (ausente)
[real]   response.set-cookie: nalunpos_rt=5c56ec***; max-age=604801; path=/api/v1/auth; samesite=strict; httponly
[real] POST http://localhost:5073/api/v1/auth/refresh -> 200
[real]   request.cookie: nalunpos_rt=5c56ec***
[real]   response.set-cookie: nalunpos_rt=bf6a46***; max-age=604801; path=/api/v1/auth; samesite=strict; httponly
[real] POST /auth/refresh contabilizados: 1
[real] Respuestas 429: 0
```

La rotación se verifica comparando el valor completo de la cookie antes y después del refresh; en la evidencia solo se muestran los primeros 6 caracteres.

## 6. Alcance y límites

- El smoke real es **manual y fuera de CI**; CI conserva los 15 E2E con mocks.
- No modifica `package.json` ni el lockfile.
- No altera la API, la base de datos ni el rate limit.
- Los E2E no usan storage para persistir sesión: solo lo leen para afirmar que no contiene tokens.
