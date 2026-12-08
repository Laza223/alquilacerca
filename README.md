# AlquilaCerca

Clasificado de alquileres publicado solo por dueños, sin inmobiliarias y sin comisión para el inquilino. Arranca en el Corredor Oeste de Buenos Aires: Luján, Jáuregui, Open Door, General Rodríguez, Mercedes, Moreno y Pilar.

<img src="assets/logo-alquilacerca.webp" alt="Logo de AlquilaCerca" width="240">

## Estado

M0 (Fundaciones) construido: proyecto, base, login, sistema de diseño, logo y estructura. M1 (Catálogo público) construido: home, listados por zona, filtros, ficha y buscador, con avisos de prueba. M2 (Publicación) construido: quiz con guardado automático, fotos, datos del dueño, vista previa y controles antes de cobrar; el pago llega con M3. M4 (Contacto y cuenta) construido: contacto por WhatsApp con login, reportes, favoritos, alertas por email y Mi cuenta. M3 (Pagos) construido con Mercado Pago simulado: planes, cupo fundador, declaración jurada, cobro, avisos de pago, conciliación, devoluciones y arrepentimiento; falta la prueba con las credenciales de prueba de Mercado Pago y los precios definitivos. Falta conectarlo a las cuentas de producción (Supabase, Vercel, Cloudflare, Resend, Google, Sentry y PostHog). El resto del MVP se construye en los milestones de [docs/plan](docs/plan/roadmap.md).

## Documentación

En orden de lectura sugerido.

### Producto

| Documento | Qué responde |
|---|---|
| [Visión y modelo de negocio](docs/producto/vision.md) | Qué es, quién paga, qué entra en el MVP y cómo se mide |
| [Benchmark de SoloDueños](docs/producto/benchmark-soloduenos.md) | Qué hace el producto que se toma como modelo, y qué se copia o se cambia |
| [Registro de decisiones](docs/producto/decisiones.md) | Qué se eligió, qué se descartó y por qué |
| [Textos legales y obligaciones](docs/producto/legal.md) | Qué textos hacen falta y qué tiene que revisar un abogado |

### Blueprints

| Documento | Qué define |
|---|---|
| [Arquitectura](docs/designs/mvp-alquilacerca.md) | Piezas, rutas, seguridad y recorridos críticos. Es el documento maestro |
| [Modelo de datos](docs/designs/datos.md) | Tablas, estados y reglas de la base |
| [Flujos](docs/designs/flujos.md) | Qué pasa paso a paso en cada recorrido |
| [Pantallas](docs/designs/pantallas.md) | Pantalla por pantalla |
| [Pagos](docs/designs/pagos.md) | Mercado Pago, cupo fundador y devoluciones |
| [Moderación y privacidad](docs/designs/moderacion-y-privacidad.md) | Anti-inmobiliaria, reportes, teléfono, ubicación y fotos |
| [SEO](docs/designs/seo.md) | Direcciones, indexación e imagen para compartir |
| [Sistema de diseño](DESIGN.md) | Colores, tipografía, componentes, logo y tono |

### Plan de implementación

| Documento | Qué entrega |
|---|---|
| [Roadmap](docs/plan/roadmap.md) | Los ocho milestones, su orden y qué necesita cada uno |
| [M0 Fundaciones](docs/plan/m0-fundaciones.md) | Proyecto, base, login, diseño y deploy |
| [M1 Catálogo público](docs/plan/m1-catalogo.md) | Búsqueda, filtros, ficha y páginas por zona |
| [M2 Publicación](docs/plan/m2-publicacion.md) | Quiz, borrador, fotos y vista previa |
| [M3 Pagos](docs/plan/m3-pagos.md) | Planes, cupo fundador, Mercado Pago y arrepentimiento |
| [M4 Contacto y cuenta](docs/plan/m4-contacto-y-cuenta.md) | WhatsApp con login, reportes, favoritos y alertas |
| [M5 Panel del dueño](docs/plan/m5-panel-dueno.md) | Mis avisos, métricas y acciones |
| [M6 Admin](docs/plan/m6-admin.md) | Moderación, localidades, precios y tablero |
| [M7 Lanzamiento](docs/plan/m7-lanzamiento.md) | Imagen por aviso, medición, legales y pruebas finales |

## Para desarrollar

Las reglas para las sesiones de desarrollo están en [CLAUDE.md](CLAUDE.md).

### Qué necesitás

- Node.js 24 o más nuevo.
- pnpm 12.4.2 (`corepack enable` lo toma del `package.json`). Nunca npm ni npx.
- Docker, para la base local (Postgres 17 con PostGIS, igual que Supabase).

### Levantar el proyecto

1. Instalá las dependencias:

   ```sh
   pnpm install
   ```

2. Copiá `.env.example` a `.env.local` y completalo. Para trabajar en local alcanza con esto (el resto puede quedar vacío):

   | Variable | Valor en local |
   |---|---|
   | `DATABASE_URL` | `postgres://postgres:postgres@localhost:54329/alquilacerca` |
   | `NEXT_PUBLIC_SITE_URL` y `BETTER_AUTH_URL` | `http://localhost:3000` |
   | `BETTER_AUTH_SECRET` y `HASH_SECRET` | Dos textos al azar de 32 caracteres o más (`openssl rand -base64 32`) |
   | `ADMIN_EMAILS` | Tu email, si querés entrar como admin |
   | `EMAIL_TRANSPORT` | `file`: los emails quedan en `.tmp/emails` en vez de mandarse |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | `1x00000000000000000000AA` (clave de prueba pública de Cloudflare, siempre pasa) |
   | `TURNSTILE_SECRET_KEY` | `1x0000000000000000000000000000000AA` (ídem) |
   | `DNI_SECRET_KEY` | Otro texto al azar de 32 caracteres o más. Obligatoria: sin ella el sitio no arranca |
   | `CRON_SECRET` | Opcional en local. Solo hace falta para llamar a mano a `/api/cron/*` (por ejemplo, para probar las alertas) |

   Sin `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_SECRET` se usa Mercado Pago simulado (ver [Pagos con Mercado Pago](#pagos-con-mercado-pago)).

   Sin las variables `R2_*`, las fotos que subas en el quiz quedan en `.tmp/storage` y se ven desde `/api/imagenes` (solo fuera de producción).

   Sin `GOOGLE_CLIENT_ID` el botón de Google no aparece; el código por email funciona igual.

3. Copiá `settings.seed.example.json` a `settings.seed.local.json` y completá los valores de `app_settings`. Ese archivo no se sube: el repo es público y los umbrales anti-abuso no pueden estar acá. Para el login hacen falta al menos `otp_limit_email` y `otp_limit_device`; para publicar, todas las claves de fotos, borradores y controles; para contactar, reportar y crear alertas, las de contactos (`contact_*`), reportes (`report_*`), `max_saved_searches_per_user` y `action_token_days`; para pagar, las de cupo fundador (`founder_*`), y para el arrepentimiento, `withdrawal_limit_ip` y `withdrawal_limit_email`.

4. Levantá la base, aplicá las migraciones y cargá los datos iniciales:

   ```sh
   pnpm db:up
   pnpm db:migrate
   pnpm db:seed
   ```

   `pnpm db:seed` se puede correr las veces que quieras: no duplica nada ni pisa lo que se haya cambiado.

   Para ver el catálogo con avisos inventados, cargá también los datos de prueba (solo local y vistas previas; las fotos se generan en el momento). También cargan precios de prueba evidentemente falsos (11.111, 22.222…) en todas las localidades activas menos Mercedes, que queda sin precios para ver ese estado:

   ```sh
   pnpm db:seed:demo
   ```

   El mismo comando carga casos para el panel de admin: dos avisos en revisión (uno demorado), una orden cobrada y un pedido de arrepentimiento. Con `DNI_SECRET_KEY` cargada, el DNI de prueba se puede ver con "Ver DNI".

5. Levantá el sitio en <http://localhost:3000>:

   ```sh
   pnpm dev
   ```

   Los componentes base se ven en <http://localhost:3000/dev/componentes> (solo en desarrollo).

### Fotos en Cloudflare R2

El quiz sube las fotos directo desde el celular al bucket, con un permiso firmado por el servidor. Para conectarlo:

1. Creá un bucket **privado** en R2 (sin acceso público ni dominio `r2.dev`).
2. Creá un token de API de R2 con permiso de lectura y escritura de objetos, solo para ese bucket.
3. Cargá en Vercel `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` y `R2_BUCKET`.
4. Configurá el CORS del bucket para que el celular pueda subir desde el sitio:

   ```json
   [
     {
       "AllowedOrigins": ["https://<dominio-del-sitio>"],
       "AllowedMethods": ["PUT"],
       "AllowedHeaders": ["Content-Type", "If-None-Match"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

   Sumá el dominio de las vistas previas de Vercel si querés subir fotos desde ahí.

5. Opcional: una regla de ciclo de vida que borre los objetos con prefijo `photos/` que hayan quedado a medio subir (la limpieza diaria ya los borra; la regla es un respaldo).

Las fotos se sirven por el subdominio de imágenes (`NEXT_PUBLIC_IMAGES_URL`), que todavía falta armar con un Worker (ver `src/modules/media/images.ts`).

### Pagos con Mercado Pago

Sin credenciales, fuera de producción se usa **Mercado Pago simulado**: "Pagar con Mercado Pago" lleva a `/dev/mercadopago/checkout`, donde elegís tarjeta aprobada, rechazada, otro monto o pago sin aviso. Cada opción manda un aviso de pago firmado a `/api/webhooks/mercadopago`, igual que el real. En `/dev/mercadopago/pagos` se simulan devoluciones y contracargos y se corren a mano la conciliación y el vencimiento. Los pagos simulados quedan en `.tmp/fake-mercadopago`.

Para usar el Mercado Pago real (primero con credenciales de prueba):

1. En "Tus integraciones" de Mercado Pago, creá la aplicación (Checkout Pro) y copiá el access token.
2. En la misma aplicación, configurá los avisos de pago (webhooks) con el evento "Pagos", apuntando a `https://<dominio>/api/webhooks/mercadopago`, y copiá la clave secreta.
3. Cargá `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_SECRET` en Vercel (o en `.env.local`). Con eso solo, el sitio deja de usar la simulación.

Mercado Pago tiene que poder llegar al sitio para mandar los avisos: para una prueba real hace falta una vista previa desplegada. Lo confirmado de la API está en [pagos](docs/designs/pagos.md#api-de-mercado-pago).

### Panel de admin

Entrá a `/admin` con una cuenta cuyo email esté en `ADMIN_EMAILS` (en local, `admin@alquilacerca.test` con el código que queda en `.tmp/emails`). Desde ahí se modera, se abren localidades, se cargan precios, se atienden órdenes y arrepentimientos y se edita la configuración. Cualquier otra cuenta recibe "no encontrada".

### Barrios desde OpenStreetMap

```sh
pnpm geo:barrios
```

Pide a Overpass los barrios alrededor del centro de cada localidad (un pedido por localidad, con pausa y reintentos, y guardando las respuestas en `.tmp/osm-cache/` para no repetirlas) y deja `data/barrios/barrios-osm.json` y `data/barrios/barrios-osm.md` para revisar. No carga nada en la base: se importan desde `/admin/localidades/[id]`, eligiendo con casillas. Los datos son © colaboradores de OpenStreetMap, bajo licencia ODbL; el crédito va en el pie del sitio. Después de correrlo, `pnpm format` deja los archivos como los pide `pnpm lint`.

### Tareas programadas

`vercel.json` define siete tareas:

| Tarea | Cuándo |
|---|---|
| `draft-reminders`, `photo-cleanup` | Una vez por día |
| `send-alerts` (alertas instantáneas) | Cada 30 minutos. Necesita Vercel Pro: el plan Hobby solo acepta tareas diarias |
| `send-alert-digests` (resumen diario) | Una vez por día |
| `reconcile-orders` (pagos sin aviso) | Cada 10 minutos. Necesita Vercel Pro |
| `expire-listings` (vencimiento de avisos y su email) | Cada hora. Necesita Vercel Pro |
| `review-sla` (casos demorados en la cola, a cada admin) | Una vez por día |

Vercel las llama con `Authorization: Bearer <CRON_SECRET>`: cargá `CRON_SECRET` en Vercel con un texto al azar. Para probarlas en local:

```sh
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/photo-cleanup
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/send-alerts
```

Las alertas solo avisan avisos publicados después de crear la alerta, y nunca el mismo aviso dos veces: correr la tarea de más no manda emails repetidos.

### Comandos

| Comando | Qué hace |
|---|---|
| `pnpm dev` | Levanta el sitio en local |
| `pnpm build` | Compila |
| `pnpm lint` | ESLint y formato con Prettier |
| `pnpm format` | Formatea todo con Prettier |
| `pnpm typecheck` | Chequeo de tipos |
| `pnpm test` | Pruebas unitarias y de integración (la de integración usa la base de Docker) |
| `pnpm test:unit` | Solo las unitarias, sin base |
| `pnpm test:e2e` | Pruebas de punta a punta con Playwright, a 360 píxeles de ancho |
| `pnpm db:up` | Levanta la base local en Docker |
| `pnpm db:generate` | Genera una migración a partir del esquema |
| `pnpm db:migrate` | Aplica migraciones |
| `pnpm db:seed` | Carga datos iniciales |
| `pnpm db:seed:demo` | Carga avisos de prueba y casos de admin (nunca en producción). Las pruebas de punta a punta lo corren solas |
| `pnpm geo:barrios` | Baja de OpenStreetMap los barrios de cada localidad a `data/barrios/` para revisar |
| `pnpm brand:wordmark` | Regenera los trazos del wordmark desde la tipografía |
| `pnpm brand:assets` | Regenera ícono de pestaña, íconos de aplicación, imagen para compartir y logo de emails |

La primera vez que corras las pruebas de punta a punta: `pnpm exec playwright install chromium`.

### Versiones fijadas

Fijadas el 28/11/2026 contra la documentación oficial de cada proyecto. Todas las dependencias van con versión exacta.

| Pieza | Versión | Nota |
|---|---|---|
| Node.js | 24 | |
| pnpm | 12.4.2 | |
| Next.js | 16.4.6 | App Router, Turbopack |
| React | 19.3.1 | |
| TypeScript | 6.0.3 | No 7.x: `typescript-eslint` todavía no lo soporta |
| Tailwind CSS | 4.3.5 | |
| shadcn/ui (CLI) | 4.23.1 | Base Radix (`radix-ui` 1.8.1) |
| Drizzle ORM / Drizzle Kit | 0.45.4 / 0.31.11 | La 1.0 sigue en candidata |
| node-postgres (`pg`) | 8.23.1 | |
| PostGIS (local) | Postgres 17 + PostGIS 3.5 | Imagen `postgis/postgis:17-3.5` |
| Better Auth | 1.7.28 | Google y código por email |
| Zod | 4.6.7 | |
| Resend / React Email | 6.41.0 / 6.11.17 | |
| Cloudflare Turnstile (`@marsidev/react-turnstile`) | 1.6.3 | |
| aws4fetch | 1.0.20 | Firma los permisos de subida a R2 |
| exif-reader | 2.0.3 | Solo en pruebas: comprueba que las fotos guardadas no tengan ubicación |
| Sentry (`@sentry/nextjs`) | 11.20.0 | |
| PostHog (`posthog-js`) | 1.455.4 | |
| Vitest / Playwright | 5.1.2 / 1.65.1 | |
| ESLint / Prettier | 10.16.0 / 3.10.1 | |

### Integración continua

`.github/workflows/ci.yml` corre en cada cambio subido: lint, tipos, migraciones, datos iniciales (dos veces), pruebas unitarias y de integración, build, pruebas de punta a punta y gitleaks para detectar secretos. Si cualquier paso falla, el chequeo falla.
