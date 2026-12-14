# AlquilaCerca

Clasificado de alquileres de dueño directo. Paga el dueño por publicar; el inquilino busca y contacta gratis por WhatsApp. Modelo replicado de SoloDueños, con foco en Luján, Moreno, Pilar y zona.

## Antes de escribir código

1. Leé el documento del milestone en el que estás: `docs/plan/m<N>-*.md`.
2. Leé los blueprints que ese milestone referencia en `docs/designs/`.
3. Si lo que vas a construir se aparta del blueprint, actualizá el blueprint en el mismo cambio.

| Necesitás saber | Leé |
|---|---|
| Qué es el producto y qué queda afuera | `docs/producto/vision.md` |
| Por qué se eligió algo | `docs/producto/decisiones.md` |
| Tablas, estados y reglas de la base | `docs/designs/datos.md` |
| Qué pasa paso a paso | `docs/designs/flujos.md` |
| Cómo es cada pantalla | `docs/designs/pantallas.md` |
| Cobros y cupo fundador | `docs/designs/pagos.md` |
| Anti-inmobiliaria, teléfono, ubicación y fotos | `docs/designs/moderacion-y-privacidad.md` |
| Direcciones e indexación | `docs/designs/seo.md` |
| Colores, tipografía, componentes y logo | `DESIGN.md` |

## Reglas que no se rompen

1. **Datos privados.** El teléfono, el DNI, el punto exacto y la calle de un aviso no salen por la lectura pública. Las páginas públicas leen avisos solo por `src/modules/listings/public.ts`.
2. **Pagos.** Solo un pago confirmado por Mercado Pago desde el servidor activa algo. La página de retorno no activa nada. La única excepción es el regalo de estreno (`src/modules/payments/gift.ts`, D-158).
3. **Idempotencia.** Aplicar un pago dos veces da el mismo resultado que aplicarlo una. Hay una sola función que aplica pagos.
4. **Sin depender de tareas.** Lo que el usuario ve no depende de que una tarea programada haya corrido. Vencimientos y reservas se resuelven con filtros por fecha.
5. **Reglas en módulos.** Las reglas del negocio viven en `src/modules/` y tienen pruebas. Las rutas solo validan la entrada y llaman a un módulo.
6. **Configuración.** Los límites y umbrales salen de `app_settings`. No se escriben en el código ni en la documentación.
7. **Repo público.** Ningún secreto, ningún archivo de entorno y ningún valor de umbral anti-abuso en el repositorio.

## Convenciones

- **Paquetes:** solo pnpm (`pnpm add -E`, `pnpm exec`, `pnpm dlx`). Nunca npm ni npx.
- **Idioma:** código e identificadores en inglés. Textos de la interfaz y documentación en español rioplatense con voseo. Vocabulario y "regla del abuelo" en `DESIGN.md` → "Voz y tono": "propiedad" o "publicación", nunca "aviso"; nunca "sin comisión" ni "Corredor Oeste" en títulos, hero o beneficios.
- **TypeScript:** modo estricto. Sin `any` ni conversiones forzadas para saltear un error de tipos.
- **Validación:** toda entrada del usuario se valida en el servidor con un esquema, aunque el formulario ya la valide.
- **Plata:** enteros en pesos. Nunca decimales de punto flotante.
- **Fechas:** se guardan en UTC. "Día" se calcula en hora de Buenos Aires.
- **Commits:** conventional commits en español.
- **APIs externas:** antes de integrar Mercado Pago, Better Auth, Cloudflare o Meta, confirmá los nombres de campos y el comportamiento en su documentación oficial. No programes de memoria.

## Comandos

Definidos en M0. Cómo levantar el proyecto: [README](README.md#levantar-el-proyecto).

| Comando | Qué hace |
|---|---|
| `pnpm dev` | Levanta el sitio en local |
| `pnpm build` | Compila |
| `pnpm lint` | Análisis estático y formato (ESLint + Prettier) |
| `pnpm format` | Formatea todo |
| `pnpm typecheck` | Chequeo de tipos |
| `pnpm test` | Pruebas unitarias y de integración (necesita `pnpm db:up`) |
| `pnpm test:unit` | Solo unitarias |
| `pnpm test:e2e` | Pruebas de punta a punta, a 360 píxeles |
| `pnpm db:up` | Base local en Docker (Postgres 17 + PostGIS) |
| `pnpm db:generate` | Genera una migración desde el esquema |
| `pnpm db:migrate` | Aplica migraciones |
| `pnpm db:seed` | Carga datos iniciales (se puede repetir) |
| `pnpm db:seed:demo` | Carga avisos de prueba (solo local y vistas previas) |
| `pnpm geo:barrios` | Baja los barrios de OpenStreetMap a `data/barrios/` para revisar (no carga nada) |
| `pnpm brand:wordmark`, `pnpm brand:assets` | Regeneran el wordmark y los íconos derivados del logo |

## Dónde está cada cosa

- Esquema: `src/db/schema/`. Migraciones: `src/db/migrations/` (las de SQL a mano se crean con `pnpm exec drizzle-kit generate --custom --name=...`).
- Límites de uso: `consumeRateLimit` en `src/lib/rate-limit.ts`. Configuración: `getSetting` en `src/modules/settings/`.
- Sesión y roles: `getCurrentUser`, `requireUser` y `requireAdmin` en `src/modules/auth/session.ts`.
- Lectura pública de avisos: `src/modules/listings/public.ts` (versión con caché: `catalog`). Filtros y direcciones: `src/modules/listings/filters.ts`. Invalidar caché: `invalidateListing` en `src/modules/listings/cache.ts`.
- Fotos: `src/modules/media/images.ts`. Sin `NEXT_PUBLIC_IMAGES_URL` salen de `/api/imagenes` (solo fuera de producción).
- Emails: `sendEmail` en `src/modules/notifications/send-email.ts`; plantillas en `src/emails/`.
- Pagos: `src/modules/payments/`. Crear órdenes: `createOrder` en `orders.ts`. La única función que aplica pagos: `applyPayment` en `apply-payment.ts`. Regalo de estreno: `claimGiftPublication` en `gift.ts`. Mercado Pago real en `mercadopago.ts`, simulado en `provider-fake.ts` (elige `getPaymentProvider` en `provider.ts`). Avisos de pago: `/api/webhooks/mercadopago`. Opciones de renovar y destacar del panel: `panel-offers.ts`.
- Panel del dueño: lectura en `src/modules/listings/owner.ts`, acciones de estado en `actions.ts`, edición de avisos publicados en `edit.ts` (pantallas en `src/app/mi-cuenta/avisos/`). El quiz en modo edición usa `EditFlowProvider` de `src/components/publish/publish-flow.tsx`.
- Admin: páginas en `src/app/admin/` (cada `page.tsx` empieza con `requireAdmin`, cada acción con `return runAdminAction(...)` de `src/app/admin/_lib/guard.ts`; lo vigila `tests/unit/admin-guards-static.test.ts`). Reglas en `src/modules/moderation/` (cola, decisiones, `revealDni`, tablero), `src/modules/geo/admin.ts`, `src/modules/payments/{prices-admin,orders-admin,export,withdrawal-admin}.ts` y `src/modules/settings/admin.ts`. Cada mutación llama `assertAdminActor` y deja `recordAudit`. Componentes en `src/components/admin/`.

## Decisiones que no tomás solo

Preguntale a Lazar antes de definir o cambiar:

- Precios, planes, descuentos y cualquier cosa que mueva plata.
- Textos legales: términos, declaración jurada, arrepentimiento y privacidad.
- Qué entra y qué queda afuera del MVP.

## Cuándo un cambio está terminado

- `pnpm build`, `pnpm lint`, `pnpm typecheck` y `pnpm test` en verde.
- Las reglas nuevas de `src/modules/` tienen pruebas.
- Todo lo que toque `src/modules/payments/` tiene una prueba que lo ejercita.
- Las pantallas nuevas se probaron a 360 píxeles de ancho.
