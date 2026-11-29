# Gestión de Trámites — Backend

API REST para gestionar trámites internos. Es un monolito modular TypeScript
ejecutado en Cloudflare Workers con Hono, validación Zod, OpenAPI y PostgreSQL
de Supabase. El acceso a datos usa `pg` y SQL nativo parametrizado; no se usa
ORM ni query builder.

## Stack

- Cloudflare Workers, Wrangler y `nodejs_compat`.
- Hono y `@hono/zod-openapi`.
- PostgreSQL/Supabase mediante `pg`.
- Vitest con el plugin de Cloudflare.
- ESLint, Prettier y dependency-cruiser.

El pool se crea de forma lazy por solicitud, se comparte entre los repositorios
que atienden esa solicitud y se cierra al terminar. Las credenciales no se
guardan en Git.

## Cómo ejecutar localmente

Requisitos: Node.js 22.13+ y npm 11+.

```bash
npm install
cp .env.test.example .env.test
cp .dev.vars.test.example .dev.vars.test
# Completa las credenciales de la base Supabase de prueba en ambos archivos.
npm run types:bindings
npm run db:check:test
npm run dev
```

La API queda disponible normalmente en `http://localhost:8787`. Para comprobar
que el Worker responde:

```bash
curl http://localhost:8787/openapi.json
curl http://localhost:8787/api/v1/catalogos/health
```

Detén el proceso con `Ctrl + C`.

El desarrollo local usa la base de prueba por defecto. La base de producción
solo se selecciona explícitamente:

```bash
cp .env.production.example .env.production
cp .dev.vars.production.example .dev.vars.production
npm run db:check:production
npm run dev:production
```

Convención de ambientes:

- `.env.test`: scripts Node como verificaciones y migraciones contra prueba.
- `.dev.vars.test`: secretos que Wrangler inyecta al Worker local de prueba.
- `.env.production`: scripts Node contra producción.
- `.dev.vars.production`: secretos para ejecutar Wrangler explícitamente contra producción.

Los archivos con credenciales están ignorados por Git. No reutilices el `.env`
antiguo para probar cambios: déjalo fuera del flujo normal o úsalo solo como
respaldo local de producción.

El Worker queda normalmente en `http://localhost:8787`. La configuración de
Supabase está en [docs/supabase-migration.md](./docs/supabase-migration.md).

## Migraciones y datos de prueba

Las migraciones operacionales deben ejecutarse después de `docs/data/schema.sql`
y antes de cargar o crear gestiones:

```text
20261113_antecedente-niveles.sql
20261113_normalizacion-operacional.sql
20261113_bitacora-snapshot.sql
20261113_borrado-agregado-gestion.sql
20261113_indices-operacionales.sql
```

Con `psql` se pueden ejecutar todas mediante el runner:

```bash
PG_CONN_STRING="$(node --env-file=.env.test -e 'process.stdout.write(process.env.DATABASE_URL)')"
psql "$PG_CONN_STRING" -v ON_ERROR_STOP=1 \
  -f docs/data/migrations/20261113_apply-all.sql
unset PG_CONN_STRING
```

Desde el editor SQL de Supabase, ejecutar los cinco archivos individualmente
en el orden anterior; el editor no interpreta los comandos `\\ir` de `psql`.

Luego cargar el catálogo:

```bash
PG_CONN_STRING="$(node --env-file=.env.test -e 'process.stdout.write(process.env.DATABASE_URL)')"
psql "$PG_CONN_STRING" -v ON_ERROR_STOP=1 \
  -f docs/data/seed-catalogo-tramites.sql
psql "$PG_CONN_STRING" -v ON_ERROR_STOP=1 \
  -f docs/data/migrations/20261113_verificar-normalizacion.sql
unset PG_CONN_STRING
```

Los datos ficticios `00000`, `PRUEBA-00000` y `PRUEBA-00001` son opcionales y
solo deben crearse en entornos de prueba.

## Comandos

| Comando                       | Descripción                                    |
| ----------------------------- | ---------------------------------------------- |
| `npm run dev`                 | Desarrollo local contra la base de prueba.     |
| `npm run dev:test`            | Desarrollo local contra la base de prueba.     |
| `npm run dev:production`      | Desarrollo local explícito contra producción.  |
| `npm run db:check:test`       | Verifica la conexión de prueba.                |
| `npm run db:check:production` | Verifica la conexión de producción.            |
| `npm run typecheck`           | TypeScript estricto.                           |
| `npm run lint`                | ESLint.                                        |
| `npm run boundaries`          | Límites y ciclos entre módulos.                |
| `npm run format`              | Verificación Prettier.                         |
| `npm test`                    | Pruebas dentro de `workerd`.                   |
| `npm run build`               | Dry-run del despliegue.                        |
| `npm run openapi:generate`    | Regenera `openapi/openapi.json`.               |
| `npm run openapi:watch`       | Regenera OpenAPI al guardar cambios de la API. |
| `npm run check`               | Ejecuta todas las comprobaciones anteriores.   |

Al hacer commit de cambios en `src/` o en el generador OpenAPI, Husky regenera
`openapi/openapi.json` y lo añade al commit. Para que el archivo corresponda
exactamente al código que se va a guardar, el hook pide stagear todos los cambios
de API antes de continuar. La CI vuelve a generar el contrato y verifica que no
queden diferencias.

## Estructura de un módulo

```text
src/modules/<modulo>/
  domain/           modelos y tipos
  application/      servicios y puertos de repositorio
  http/             rutas, esquemas y controladores
  infrastructure/   repositorios PostgreSQL
  factory.ts        composición de dependencias
  module.ts         ensamblaje Hono
  index.ts          API pública
```

La conexión común está en
[`src/infrastructure/persistence/postgres`](./src/infrastructure/persistence/postgres):
`config.ts` valida URL/TLS, `connection.ts` crea sesiones de pool y `errors.ts`
traduce códigos SQLSTATE a errores HTTP seguros.

## Módulos y servicios

### `identidad`

Autentica usuarios de `usuario` mediante RUT y contraseña. `login.ts` coordina
la búsqueda, `password-hasher.ts` verifica PBKDF2 y `session-issuer.ts` emite
la sesión firmada con `AUTH_TOKEN_SECRET`. El repositorio PostgreSQL está en
`infrastructure/postgres-user-repository.ts`.

Rutas: `POST /api/v1/identidad/login` y
`GET /api/v1/identidad/health`.

### `estaciones`

Administra `estacion`: listado, detalle, alta y edición optimista usando `xmin`.
Rutas: `GET/POST /api/v1/estaciones/items` y
`GET/PUT /api/v1/estaciones/items/{id}`.

La fachada antigua también las expone en `/api/v1/catalogos/items`. Como la BD
no tiene `name` ni `status`, se devuelve `name=null` y `status=active`; otros
valores se rechazan.

### `ambitos`

Consulta `ambito_gestion` con código y nombre. Ruta nueva:
`GET /api/v1/ambitos/items`. Compatibilidad: `/api/v1/catalogos/scopes`.

### `tipos-gestion`

Consulta `tipo_gestion`, incluyendo etiqueta y configuración del segundo nivel.
Ruta nueva: `GET /api/v1/tipos-gestion/items`. Compatibilidad:
`/api/v1/catalogos/management-types`.

### `gestiones-especificas`

Consulta `gestion_especifica`, que reemplaza la relación padre-hijo anterior
entre tipos. Ruta: `GET /api/v1/gestiones-especificas/items`, con filtro opcional
`managementTypeId`. La ruta antigua `/api/v1/catalogos/type-relations` fue
retirada porque no existe una tabla equivalente.

### `antecedentes`

Consulta el catálogo `antecedente`. Ruta nueva:
`GET /api/v1/antecedentes/items`. Compatibilidad: `/api/v1/catalogos/backgrounds`.

### `campos-adicionales`

Consulta `campo_adicional_tipo` y sus opciones de
`opcion_campo_adicional`, filtrables por tipo de gestión:
`GET /api/v1/campos-adicionales/items?managementTypeId=...`.

### `etapas`

Consulta el catálogo ordenado `etapa`, con nombre, porcentaje y orden. Ruta
nueva: `GET /api/v1/etapas/items`. Compatibilidad: `/api/v1/catalogos/stages`.

### `catalogos`

Es una fachada de compatibilidad para las rutas antiguas de estaciones, ámbitos,
tipos, antecedentes y etapas. La lógica nueva pertenece a los módulos separados.
También conserva `GET /api/v1/catalogos/health`.

### `gestiones`

Administra `gestion`. El identificador público es `gestion.codigo`; el identity
`id_gestion` es interno. El servicio valida fechas, estado, prioridad, nivel,
responsable y concurrencia mediante `xmin`. En altas usa
`modalidad_creacion='principal'` y deriva datos legales desde la estación y el
nombre del responsable desde `usuario`.

Rutas: `GET/POST /api/v1/gestiones/items`,
`GET/PUT /api/v1/gestiones/items/{id}` y
`GET /api/v1/gestiones/health`.

### `bitacora`

Administra `entrada_bitacora`. Usa `codigo_externo` como ID público, relaciona
la entrada con `gestion` y `usuario`, convierte fecha/hora desde
`America/Santiago` y deriva `autor_nombre` e iniciales desde el usuario.

Rutas: `GET /api/v1/bitacora/items?managementId=...`,
`POST /api/v1/bitacora/items`, `GET /api/v1/bitacora/items/{id}` y
`GET /api/v1/bitacora/health`.

### `archivos`

Actualmente expone sólo `GET /api/v1/archivos/health`. Sus tipos reservan el
contrato de metadatos; el esquema guarda referencias, no bytes. El almacenamiento
de objetos y las operaciones upload/download aún deben definirse.

### `consultas`

Actualmente expone sólo `GET /api/v1/consultas/health`. Sus modelos de lectura
reservan futuros listados, indicadores y resúmenes.

## Contrato HTTP

OpenAPI se publica en `/openapi.json` y se versiona en
[openapi/openapi.json](./openapi/openapi.json). Las respuestas de negocio usan:

```json
{ "data": {}, "meta": { "requestId": "..." } }
```

Los errores usan:

```json
{ "error": { "code": "...", "message": "..." }, "meta": { "requestId": "..." } }
```

## Configuración

```env
DATABASE_URL=postgresql://...
DATABASE_SSL_MODE=verify-full
DATABASE_SSL_CA="-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----"
DATABASE_POOL_MAX=5
DATABASE_CONNECTION_TIMEOUT_MS=10000
DATABASE_IDLE_TIMEOUT_MS=30000
AUTH_TOKEN_SECRET=...
```

`.env` y `.dev.vars` están excluidos de Git. En Cloudflare, configura secretos
con Wrangler:

```bash
npx wrangler secret put DATABASE_URL --env production
npx wrangler secret put DATABASE_SSL_CA --env production
npx wrangler secret put AUTH_TOKEN_SECRET --env production
```

Para PostgreSQL se usa la cadena de conexión de Supabase, no las claves `anon` o
`service_role`.

## Health checks

Las carpetas `health` se conservan porque tienen imports, documentación y tests.
El frontend revisado no las consume, pero pueden existir sondas externas.

## Documentación adicional

- [Migración y conexión Supabase](./docs/supabase-migration.md)
- [Auditoría de integración con frontend](./docs/frontend-supabase-audit.md)
- [Arquitectura](./docs/architecture.md)
- [Convenciones del API](./docs/api-conventions.md)
- [ERD provisional](./docs/erd-provisional.md)
- [Despliegue](./docs/deployment.md)
- [Integración Angular](./docs/frontend-integration.md)
- [Microsoft Graph y Excel](./docs/microsoft-graph-excel.md)
- [ADRs](./docs/adr/)

## Inventario de endpoints

Este inventario refleja las rutas montadas actualmente por `src/app.ts`. La
documentación detallada de cada endpoint se irá agregando junto al router del
módulo, en `src/modules/<modulo>/http/README.md`. Para probar una ruta, usa la
base local `http://localhost:8787` (o la URL del ambiente correspondiente) y
añade la ruta indicada. `{id}` es un parámetro de ruta; los filtros se envían
como query params.

| Módulo                     | Tipo      | Ruta                                                    | Implementación                                                         |
| -------------------------- | --------- | ------------------------------------------------------- | ---------------------------------------------------------------------- |
| identidad                  | POST      | `/api/v1/identidad/login`                               | [`http/router.ts`](./src/modules/identidad/http/router.ts)             |
| identidad                  | GET       | `/api/v1/identidad/profile`                             | [`http/router.ts`](./src/modules/identidad/http/router.ts)             |
| identidad                  | PUT       | `/api/v1/identidad/profile`                             | [`http/router.ts`](./src/modules/identidad/http/router.ts)             |
| identidad                  | GET       | `/api/v1/identidad/users`                               | [`http/router.ts`](./src/modules/identidad/http/router.ts)             |
| identidad                  | GET       | `/api/v1/identidad/health`                              | [`health/router.ts`](./src/modules/identidad/health/router.ts)         |
| estaciones                 | GET, POST | `/api/v1/estaciones/items`                              | [`http/router.ts`](./src/modules/estaciones/http/router.ts)            |
| estaciones                 | GET, PUT  | `/api/v1/estaciones/items/{id}`                         | [`http/router.ts`](./src/modules/estaciones/http/router.ts)            |
| ámbitos                    | GET       | `/api/v1/ambitos/items`                                 | [`http/router.ts`](./src/modules/ambitos/http/router.ts)               |
| tipos de gestión           | GET       | `/api/v1/tipos-gestion/items`                           | [`http/router.ts`](./src/modules/tipos-gestion/http/router.ts)         |
| etapas                     | GET       | `/api/v1/etapas/items`                                  | [`http/router.ts`](./src/modules/etapas/http/router.ts)                |
| gestiones específicas      | GET       | `/api/v1/gestiones-especificas/items?managementId={id}` | [`http/router.ts`](./src/modules/gestiones-especificas/http/router.ts) |
| gestiones                  | GET, POST | `/api/v1/gestiones/items`                               | [`http/router.ts`](./src/modules/gestiones/http/router.ts)             |
| gestiones                  | GET, PUT  | `/api/v1/gestiones/items/{id}`                          | [`http/router.ts`](./src/modules/gestiones/http/router.ts)             |
| gestiones                  | GET, POST | `/api/v1/gestiones/items/{id}/stages`                   | [`http/router.ts`](./src/modules/gestiones/http/router.ts)             |
| gestiones                  | PUT       | `/api/v1/gestiones/stages/{id}`                         | [`http/router.ts`](./src/modules/gestiones/http/router.ts)             |
| gestiones                  | GET, POST | `/api/v1/gestiones/items/{id}/backgrounds`              | [`http/router.ts`](./src/modules/gestiones/http/router.ts)             |
| gestiones                  | PUT       | `/api/v1/gestiones/backgrounds/{id}`                    | [`http/router.ts`](./src/modules/gestiones/http/router.ts)             |
| gestiones                  | GET       | `/api/v1/gestiones/health`                              | [`health/router.ts`](./src/modules/gestiones/health/router.ts)         |
| bitácora                   | GET       | `/api/v1/bitacora/items?managementId={id}`              | [`http/router.ts`](./src/modules/bitacora/http/router.ts)              |
| bitácora                   | POST      | `/api/v1/bitacora/items`                                | [`http/router.ts`](./src/modules/bitacora/http/router.ts)              |
| bitácora                   | GET       | `/api/v1/bitacora/items/{id}`                           | [`http/router.ts`](./src/modules/bitacora/http/router.ts)              |
| bitácora                   | GET       | `/api/v1/bitacora/health`                               | [`health/router.ts`](./src/modules/bitacora/health/router.ts)          |
| archivos                   | GET       | `/api/v1/archivos/items`                                | [`http/router.ts`](./src/modules/archivos/http/router.ts)              |
| archivos                   | POST      | `/api/v1/archivos/items`                                | [`http/router.ts`](./src/modules/archivos/http/router.ts)              |
| archivos                   | GET       | `/api/v1/archivos/items/{id}`                           | [`http/router.ts`](./src/modules/archivos/http/router.ts)              |
| archivos                   | GET       | `/api/v1/archivos/items/{id}/download`                  | [`http/router.ts`](./src/modules/archivos/http/router.ts)              |
| archivos                   | GET       | `/api/v1/archivos/health`                               | [`health/router.ts`](./src/modules/archivos/health/router.ts)          |
| consultas                  | GET       | `/api/v1/consultas/stations/summary`                    | [`http/router.ts`](./src/modules/consultas/http/router.ts)             |
| consultas                  | GET       | `/api/v1/consultas/stations`                            | [`http/router.ts`](./src/modules/consultas/http/router.ts)             |
| consultas                  | POST      | `/api/v1/consultas/stations/import`                     | [`http/router.ts`](./src/modules/consultas/http/router.ts)             |
| consultas                  | GET       | `/api/v1/consultas/health`                              | [`health/router.ts`](./src/modules/consultas/health/router.ts)         |
| catálogos (compatibilidad) | GET, POST | `/api/v1/catalogos/items`                               | [`http/router.ts`](./src/modules/catalogos/http/router.ts)             |
| catálogos (compatibilidad) | GET, PUT  | `/api/v1/catalogos/items/{id}`                          | [`http/router.ts`](./src/modules/catalogos/http/router.ts)             |
| catálogos (compatibilidad) | GET       | `/api/v1/catalogos/scopes`                              | [`http/router.ts`](./src/modules/catalogos/http/router.ts)             |
| catálogos (compatibilidad) | GET       | `/api/v1/catalogos/management-types`                    | [`http/router.ts`](./src/modules/catalogos/http/router.ts)             |
| catálogos (compatibilidad) | GET       | `/api/v1/catalogos/stages`                              | [`http/router.ts`](./src/modules/catalogos/http/router.ts)             |
| catálogos (compatibilidad) | GET       | `/api/v1/catalogos/health`                              | [`health/router.ts`](./src/modules/catalogos/health/router.ts)         |
| API                        | GET       | `/openapi.json`                                         | [`app.ts`](./src/app.ts)                                               |

Las rutas bajo `/api/v1/catalogos` son alias de compatibilidad. Para nuevas
integraciones, usa los módulos dedicados (`estaciones`, `ambitos`,
`tipos-gestion` y `etapas`). El contrato generado en
[`openapi/openapi.json`](./openapi/openapi.json) debe regenerarse cuando cambien
las rutas; si no coincide con este inventario, prevalecen los routers fuente.

### Esquema para documentar cada endpoint

Al detallar una ruta, agregar la ficha en el `README.md` de su módulo, dentro de
`src/modules/<modulo>/http/`. La ficha incluirá método y URL, propósito,
autenticación/permisos, parámetros de ruta y query, cuerpo de entrada, ejemplo
de llamada, respuestas esperadas y códigos de error. Así la prueba del backend
queda documentada junto al código que implementa la ruta.
