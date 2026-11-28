# AlquilaCerca

Clasificado de alquileres publicado solo por dueños, sin inmobiliarias y sin comisión para el inquilino. Arranca en el Corredor Oeste de Buenos Aires: Luján, Jáuregui, Open Door, General Rodríguez, Mercedes, Moreno y Pilar.

<img src="assets/logo-alquilacerca.webp" alt="Logo de AlquilaCerca" width="240">

## Estado

M0 (Fundaciones) construido: proyecto, base, login, sistema de diseño, logo y estructura. M1 (Catálogo público) construido: home, listados por zona, filtros, ficha y buscador, con avisos de prueba. Falta conectarlo a las cuentas de producción (Supabase, Vercel, Cloudflare, Resend, Google, Sentry y PostHog). El resto del MVP se construye en los milestones de [docs/plan](docs/plan/roadmap.md).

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

   Sin `GOOGLE_CLIENT_ID` el botón de Google no aparece; el código por email funciona igual.

3. Copiá `settings.seed.example.json` a `settings.seed.local.json` y completá los valores de `app_settings`. Ese archivo no se sube: el repo es público y los umbrales anti-abuso no pueden estar acá. Para el login hacen falta al menos `otp_limit_email` y `otp_limit_device`.

4. Levantá la base, aplicá las migraciones y cargá los datos iniciales:

   ```sh
   pnpm db:up
   pnpm db:migrate
   pnpm db:seed
   ```

   `pnpm db:seed` se puede correr las veces que quieras: no duplica nada ni pisa lo que se haya cambiado.

   Para ver el catálogo con avisos inventados, cargá también los datos de prueba (solo local y vistas previas; las fotos se generan en el momento):

   ```sh
   pnpm db:seed:demo
   ```

5. Levantá el sitio en <http://localhost:3000>:

   ```sh
   pnpm dev
   ```

   Los componentes base se ven en <http://localhost:3000/dev/componentes> (solo en desarrollo).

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
| `pnpm db:seed:demo` | Carga avisos de prueba (nunca en producción). Las pruebas de punta a punta lo corren solas |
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
| Sentry (`@sentry/nextjs`) | 11.20.0 | |
| PostHog (`posthog-js`) | 1.455.4 | |
| Vitest / Playwright | 5.1.2 / 1.65.1 | |
| ESLint / Prettier | 10.16.0 / 3.10.1 | |

### Integración continua

`.github/workflows/ci.yml` corre en cada cambio subido: lint, tipos, migraciones, datos iniciales (dos veces), pruebas unitarias y de integración, build, pruebas de punta a punta y gitleaks para detectar secretos. Si cualquier paso falla, el chequeo falla.
