# AlquilaCerca MVP: arquitectura

* **Autor:** Laza223
* **Estado:** Borrador
* **Fecha:** 2026-11-28

--------------------------------------------------------------------------------

## Resumen

AlquilaCerca es un clasificado de alquileres publicado solo por dueños. El dueño paga una vez por publicar su aviso durante 30, 60 o 90 días. El inquilino busca y contacta gratis por WhatsApp.

Este documento define cómo se construye el MVP: qué piezas lo componen, cómo se comunican y qué reglas no se pueden romper. Es el documento maestro. El detalle vive en documentos hermanos:

| Documento | Contenido |
|---|---|
| [datos](datos.md) | Tablas, estados y reglas de la base |
| [flujos](flujos.md) | Qué pasa paso a paso en cada recorrido |
| [pantallas](pantallas.md) | Pantalla por pantalla |
| [pagos](pagos.md) | Mercado Pago, cupo fundador y devoluciones |
| [moderacion-y-privacidad](moderacion-y-privacidad.md) | Anti-inmobiliaria, reportes, teléfono, ubicación y fotos |
| [seo](seo.md) | URLs, indexación e imagen para compartir |
| [plan](../plan/roadmap.md) | Milestones de implementación |

El contexto de negocio está en [visión](../producto/vision.md) y el porqué de cada elección en [decisiones](../producto/decisiones.md).

## El problema

Quien busca alquiler de dueño directo en el Corredor Oeste de Buenos Aires usa grupos de Facebook: avisos viejos, datos incompletos, sin filtros y con estafas. Quien publica ahí recibe mensajes repetidos y llamadas de inmobiliarias.

SoloDueños resuelve esto a nivel nacional desde 1999, cobrándole al dueño por publicar. Tiene poca presencia en la zona. AlquilaCerca replica ese modelo con foco local y pensado para el celular.

## Objetivos

* Un dueño publica y paga desde el celular sin ayuda, incluso entrando desde el navegador interno de Facebook o Instagram.
* Los pasos de carga del quiz (tipo, ubicación, características, condiciones y título) se completan en menos de 90 segundos.
* Un pago aprobado publica el aviso aunque el dueño cierre la pestaña. Ningún pago se registra dos veces.
* El cupo fundador de una localidad nunca se vende por encima de su límite, salvo el caso documentado del pago tardío.
* El teléfono de un dueño no aparece en ninguna respuesta sin sesión iniciada.
* Un aviso vencido no se puede contactar desde el momento en que vence, y deja de verse en el catálogo a lo sumo un minuto después.
* Sumar una ciudad es una tarea de admin, sin tocar código.
* Las fichas cargan rápido en un celular de gama media con datos móviles (ver requisitos no funcionales).

## Fuera de alcance

* Venta de propiedades y alquiler temporario.
* Mensajes dentro del sitio.
* Pago por transferencia o en efectivo.
* Facturación automática.
* Devoluciones iniciadas desde el panel admin.
* Aplicación móvil nativa.
* Garantías de alquiler (fase 2).
* Verificación del WhatsApp del dueño por código.
* Varios idiomas o varias monedas de cobro.

## Preguntas abiertas

* **Precios:** lista y fundador de cada plan, y paquetes de días destacados. Los define Lazar. El sistema arranca sin precios cargados y no deja publicar hasta que existan.
* **Días de Destacado incluidos:** si `m2` y `m3` incluyen toda la vigencia o una cantidad fija.
* **Barrios:** lista inicial por localidad.
* **Textos legales:** revisión de un abogado antes del lanzamiento.
* **Versiones:** las versiones exactas de cada dependencia se fijan en M0 contra la documentación oficial vigente.
* **Mercado Pago:** los nombres exactos de los campos y el formato de la firma de los avisos se confirman contra su documentación al implementar M3.

## Recorridos críticos

### CUJ 1: Publicar y pagar desde Instagram

* **Dado:** una persona entra desde un anuncio de Instagram, en el navegador interno de la aplicación, sin cuenta.
* **Cuando:** completa el quiz, sube 5 fotos, inicia sesión con un código por email, mira la vista previa, elige un plan, acepta la declaración y paga con tarjeta.
* **Entonces:** el aviso queda `active` y visible en el catálogo de su localidad en menos de un minuto desde el pago, y recibe el email de confirmación.

### CUJ 2: Contactar a un dueño

* **Dado:** un inquilino sin cuenta mira una ficha.
* **Cuando:** toca "Contactar por WhatsApp", inicia sesión y confirma el aviso anti-estafa.
* **Entonces:** se abre WhatsApp con un mensaje ya escrito, queda una fila en `leads`, y el contador de contactos del dueño sube en uno. Un segundo toque de la misma persona no vuelve a sumar.

### CUJ 3: Dos dueños por el último cupo fundador

* **Dado:** a una localidad le queda un cupo fundador y dos dueños están en la pantalla de planes.
* **Cuando:** los dos tocan "Pagar" casi al mismo tiempo.
* **Entonces:** uno obtiene la reserva y paga precio fundador. El otro ve que el último cupo está reservado y puede pagar precio de lista o esperar a que se libere.

### CUJ 4: Aviso de pago repetido y pestaña cerrada

* **Dado:** un dueño paga y cierra la pestaña antes de volver al sitio. Mercado Pago manda el aviso del pago dos veces.
* **Cuando:** llegan los dos avisos.
* **Entonces:** el aviso se activa una sola vez, la vigencia se cuenta una sola vez y se manda un solo email.

### CUJ 5: Aviso que vence

* **Dado:** un aviso `active` cuya vigencia termina a las 15:00.
* **Cuando:** pasan las 15:00 y la tarea programada todavía no corrió.
* **Entonces:** el botón de contacto ya no entrega el teléfono, y el aviso desaparece del catálogo a lo sumo un minuto después.

### CUJ 6: Aviso sospechoso antes de pagar

* **Dado:** una cuenta con el máximo de avisos activos carga uno más.
* **Cuando:** confirma la vista previa.
* **Entonces:** el aviso pasa a `pending_review`, no se le ofrece pagar, y recibe un email que explica que no se le cobró nada. Cuando admin aprueba, recibe otro email y puede pagar.

### CUJ 7: Arrepentimiento

* **Dado:** un dueño pagó hace 4 días.
* **Cuando:** completa el formulario de arrepentimiento y admin hace la devolución en Mercado Pago.
* **Entonces:** la orden pasa a `refunded`, el aviso deja de verse y el dueño recibe el email de cierre.

## Plan técnico

### Piezas

```mermaid
flowchart LR
    U[Navegador] --> V[Vercel: Next.js]
    V --> DB[(Postgres en Supabase)]
    V --> R2[(Cloudflare R2: fotos)]
    U --> IMG[Cloudflare: imágenes transformadas]
    IMG --> R2
    U --> TS[Cloudflare Turnstile]
    V --> MP[Mercado Pago]
    MP -- aviso de pago --> V
    V --> RS[Resend: emails]
    V --> PH[PostHog]
    V --> SE[Sentry]
    V --> META[Meta Conversions API]
    CRON[Vercel Cron] --> V
    U --> MAP[OpenFreeMap: mapas]
```

| Pieza | Para qué | Notas |
|---|---|---|
| Next.js (App Router), React, TypeScript estricto | Sitio completo: páginas, lógica de servidor y API | Una sola base de código |
| Tailwind + shadcn/ui | Interfaz | Tokens en [DESIGN.md](../../DESIGN.md) |
| Postgres en Supabase, región São Paulo | Base de datos | Usada como Postgres pelado. API pública apagada |
| Drizzle | Acceso a la base y migraciones | |
| Better Auth | Sesiones, Google y código por email | Sus tablas viven en la misma base |
| Cloudflare R2 | Fotos | Bucket privado |
| Transformaciones de imagen de Cloudflare | Fotos en el tamaño y formato justos | Subdominio propio de imágenes |
| Cloudflare Turnstile | Anti-bot | En contacto, login, subida de fotos, reportes y arrepentimiento |
| Mercado Pago Checkout Pro | Cobros | Solo medios de acreditación al instante |
| Vercel, región São Paulo | Hosting | Sin otro CDN delante |
| Vercel Cron | Tareas programadas | Llaman rutas protegidas con un secreto |
| Resend | Emails | |
| MapLibre + OpenFreeMap | Mapas | Se carga solo cuando hace falta |
| PostHog | Embudos y uso | |
| Sentry | Errores | |
| Meta Pixel + Conversions API | Medición de publicidad | Contacto y pago se envían desde el servidor |

### Organización del código

```text
src/
  app/                  Rutas. Capa fina: valida la entrada y llama a un módulo.
    (public)/           Home, localidades, fichas, buscador, páginas legales
    ingresar/           Login
    publicar/           Quiz de publicación
    mi-cuenta/          Panel del dueño y del inquilino
    admin/              Panel de administración
    api/
      webhooks/mercadopago/
      contact/
      uploads/
      cron/
  modules/              Reglas del negocio. Sin React.
    listings/           Estados, lectura pública, controles previos
    payments/           Órdenes, cupo fundador, Mercado Pago
    geo/                Provincias, localidades, barrios
    leads/              Contacto y límites
    moderation/         Cola de revisión, reportes, bloqueos
    alerts/             Favoritos y búsquedas guardadas
    media/              Fotos e imagen para compartir
    notifications/      Emails
    settings/           Configuración editable
    tracking/           PostHog y Meta
  db/                   Esquema, migraciones y datos iniciales
  components/           Componentes de interfaz
  emails/               Plantillas de email
  lib/                  Utilidades: teléfono, plata, fechas, slugs
workers/
  images/               Worker de Cloudflare que sirve las fotos
tests/
  unit/  integration/  e2e/
```

Regla de organización: una ruta no contiene reglas del negocio. Las reglas viven en `modules/` y se pueden probar sin levantar el sitio.

### Rutas

| Ruta | Qué es | Acceso |
|---|---|---|
| `/` | Home | Público |
| `/[province]/[locality]` | Avisos de una localidad | Público |
| `/[province]/[locality]/[segment]` | Barrio o tipo dentro de la localidad | Público |
| `/[province]/[locality]/[neighborhood]/[type]` | Tipo dentro de un barrio | Público |
| `/propiedad/[slug]-[code]` | Ficha | Público |
| `/buscar` | Resultados con cualquier combinación de filtros | Público, no indexable |
| `/publicar` y `/publicar/[step]` | Quiz | Público hasta el paso 7 |
| `/ingresar` | Login | Público |
| `/pago/resultado` | Estado de una orden | Con sesión |
| `/mi-cuenta/*` | Avisos, favoritos, alertas y perfil | Con sesión |
| `/admin/*` | Administración | Rol `admin` |
| `/arrepentimiento`, `/terminos`, `/privacidad`, `/ayuda` | Páginas legales y de ayuda | Público |
| `/a/[token]` | Enlaces de un toque de los emails | Por token |
| `/api/webhooks/mercadopago` | Avisos de pago | Firma de Mercado Pago |
| `/api/contact` | Entrega el enlace de WhatsApp | Con sesión |
| `/api/uploads` | Permisos de subida de fotos | Dueño del borrador |
| `/api/cron/[job]` | Tareas programadas | Secreto |
| `/api/avisos/contar` | Cantidad de avisos para la hoja de filtros | Público |
| `/api/avisos/[code]/visita` | Suma una vista de ficha | Público. Sin límite de uso en M1: se agrega en M7 junto con el resto del anti-abuso |
| `/api/zonas` | Buscador de zonas | Público, solo lectura |
| `/api/imagenes/[width]/[...key]` | Fotos locales de ejemplo | Solo fuera de producción |

Las mutaciones del quiz, del panel y de admin usan acciones de servidor. Las rutas de `/api` quedan para lo que llama un tercero o necesita una respuesta con formato propio.

### Lectura pública y caché

Las páginas públicas leen los avisos por una única función del módulo `listings`. Esa función aplica siempre el filtro de visibilidad y devuelve solo los campos permitidos (ver "Qué nunca sale al público" en [datos](datos.md)).

Las páginas del catálogo se guardan en caché por 60 segundos como máximo, y se invalidan al instante cuando un aviso cambia de estado, de precio o de fotos. El vencimiento no dispara ninguna invalidación, así que un aviso vencido puede seguir en una página en caché hasta 60 segundos. La llamada de contacto no usa caché: comprueba la vigencia contra la base en cada pedido.

Cómo está hecho (M1): las consultas del catálogo usan `unstable_cache` de Next.js con etiquetas (`catalog`, `listing:<código>`, `zones`). La clave incluye el minuto actual, así que ningún resultado se sirve con más de 60 segundos. `invalidateListing()` y `invalidateZones()` en `src/modules/listings/cache.ts` borran al instante lo que corresponda; las usan los módulos que cambian avisos (M2 en adelante). No se activó "Cache Components" de Next.js 16 porque cambiaría el comportamiento de todo lo hecho en M0.

### Sesiones y permisos

- Better Auth maneja la sesión con una cookie segura.
- Tres niveles: visitante, usuario y admin. El rol vive en `user_profiles.role`.
- Cada acción de servidor comprueba sesión y propiedad del recurso: un dueño solo toca sus avisos.
- Las rutas de admin comprueban el rol en el servidor en cada pedido, no solo en la navegación.
- Una cuenta con `banned_at` no puede publicar, contactar ni reportar.

### Fotos

Ver el recorrido en [flujos](flujos.md) y las reglas en [moderacion-y-privacidad](moderacion-y-privacidad.md).

- El bucket es privado. Las fotos se sirven por un subdominio de imágenes que solo acepta una lista fija de tamaños.
- El optimizador de imágenes de Vercel no se usa. Las fichas piden las fotos directo al subdominio de imágenes.
- Cada foto se pide en el ancho que necesita la pantalla y en un formato moderno cuando el navegador lo soporta.
- Contrato del subdominio: `${NEXT_PUBLIC_IMAGES_URL}/<ancho>/<clave>`. Anchos permitidos: 320, 480, 640, 960, 1280 y 1600 (`src/modules/media/image-rules.ts`). Cualquier otro ancho, o una clave que no sea `photos/<aviso>/<foto>`, da 404 sin tocar el bucket.
- Lo atiende un Worker de Cloudflare (`workers/images`; las reglas, en `src/modules/media/image-service.ts`):
  - Lee del bucket por su enlace interno (el bucket no tiene ninguna dirección pública) y transforma con el binding de Cloudflare Images, que recibe los bytes. La otra forma de transformar, `fetch` con `cf.image`, necesita una dirección que Cloudflare pueda pedir.
  - Antes de transformar comprueba que el archivo sea un JPEG o un WebP sin EXIF, XMP, IPTC ni C2PA, que es lo que deja la limpieza del servidor (usa la misma función). Si no lo es, no se sirve. Cloudflare no documenta qué metadatos conserva este tipo de transformación, así que la garantía no puede depender de eso.
  - Nunca agranda una foto. Elige AVIF, WebP o JPEG según el encabezado `Accept` (Cloudflare puede responder otro formato si una foto grande tarda demasiado en codificarse a AVIF).
  - Responde con caché de un año: una clave no cambia nunca de contenido. Guarda cada ancho y formato en la caché de Cloudflare, e ignora lo que venga después de `?`. Los errores no se guardan.
  - Si la transformación falla, por ejemplo porque se agotó el cupo gratis del mes, responde 503. No manda el archivo original.
- Sin `NEXT_PUBLIC_IMAGES_URL` (local y vistas previas sin Cloudflare), las fotos salen de `/api/imagenes/<ancho>/<clave>`, que genera fotos de ejemplo para las claves `demo/` y responde 404 en producción.
- El mapa de zona usa MapLibre con el estilo de OpenFreeMap. Se carga recién cuando la sección está por entrar en pantalla. Su archivo de trabajo se copia a `public/vendor/` al instalar dependencias (`scripts/copy-maplibre-worker.mjs`).

### Tareas programadas

Vercel Cron llama a `/api/cron/[job]` con un secreto. Cada tarea es un barrido idempotente (lista completa en [flujos](flujos.md)). Ninguna regla visible para el usuario depende de que una tarea haya corrido: las tareas mandan emails, ordenan estados y limpian.

### Emails

Plantillas en `src/emails/`, enviadas por Resend desde un dominio propio verificado. `email_log` impide repetir un recordatorio. Los enlaces de un toque usan `action_tokens`: un token de un solo uso con vencimiento.

### Medición

| Evento | PostHog | Meta |
|---|---|---|
| Vista de ficha | Sí | `ViewContent` |
| Avance de cada paso del quiz | Sí | No |
| Llegada a la tabla de planes | Sí | `InitiateCheckout` |
| Pago aprobado | Sí, desde el servidor | `Purchase`, desde el servidor |
| Contacto por WhatsApp | Sí, desde el servidor | `Lead`, desde el servidor |
| Alerta creada | Sí | No |
| Reporte enviado | Sí | No |

Las vistas de ficha también se cuentan en `listing_daily_stats` para el panel del dueño: la ficha manda un `sendBeacon` a `POST /api/avisos/[code]/visita` una vez por sesión, y el servidor descarta programas automáticos (`isbot`) y precargas. Va del lado del navegador porque la ficha está en caché.

Los eventos de Meta que salen del navegador y del servidor comparten un identificador para que no se cuenten dos veces. A Meta no se le envía el DNI ni la dirección de ninguna propiedad.

### Entornos

| Entorno | Base | Mercado Pago | Uso |
|---|---|---|---|
| Local | Postgres local con PostGIS | Credenciales de prueba | Desarrollo |
| Vista previa | Base de pruebas | Credenciales de prueba | Una por cada rama |
| Producción | Supabase São Paulo | Credenciales reales | Sitio público |

Los secretos viven en las variables de entorno de Vercel. El repo es público: no se sube ningún archivo de entorno, y hay un archivo de ejemplo con los nombres de las variables y sin valores.

## Alternativas consideradas

### Supabase completo (auth, almacenamiento y API)

* **Ventajas:** menos piezas para integrar.
* **Desventajas:** ata la aplicación a un proveedor y expone la base por una API pública que hay que asegurar tabla por tabla.
* **Motivo del descarte:** descartado por el autor. La base se accede solo desde el servidor, con Better Auth y R2.

### Cloudflare como CDN delante de Vercel

* **Ventajas:** un punto de presencia en Buenos Aires.
* **Desventajas:** dos capas de caché en cadena, invalidación más difícil y diagnóstico más confuso.
* **Motivo del descarte:** descartado por el autor. Vercel ya trae su red de distribución.

### Inngest o Trigger.dev para tareas

* **Ventajas:** reintentos y pasos con espera ya resueltos.
* **Desventajas:** un proveedor más y estado fuera de la base. Si un aviso se renueva o se pausa, hay que cancelar esperas pendientes.
* **Motivo del descarte:** descartado por el autor. Los ciclos de un aviso se rigen por fechas guardadas en la base, y un barrido las relee en cada corrida.

### Redis para límites de uso

* **Ventajas:** contadores muy rápidos.
* **Desventajas:** un proveedor más.
* **Motivo del descarte:** descartado por el autor. El volumen del MVP entra en Postgres, y los contactos ya se guardan ahí.

### Validar el cupo fundador recién al confirmar el pago

* **Ventajas:** no hace falta reservar.
* **Desventajas:** dos personas pueden pagar precio fundador por el último cupo, y a una habría que cobrarle la diferencia o devolverle.
* **Motivo del descarte:** descartado por el autor. La reserva al tocar "Pagar" resuelve la disputa antes de que haya plata de por medio.

### Geocodificar la dirección

* **Ventajas:** el dueño escribe la calle y el pin se ubica solo.
* **Desventajas:** depende de un servicio externo, la precisión en pueblos chicos es mala y obliga a tipear.
* **Motivo del descarte:** descartado por el autor. El dueño mueve un pin sobre el mapa de su barrio.

--------------------------------------------------------------------------------

## Requisitos no funcionales

### Seguridad y privacidad

- El teléfono, el DNI, el punto exacto y la calle no pasan por la función de lectura pública.
- El DNI se guarda cifrado con una clave que vive en las variables de entorno.
- Toda entrada del usuario se valida en el servidor con esquemas, aunque el formulario ya la haya validado.
- El aviso de pago se acepta solo con firma válida, y el pago se vuelve a consultar en Mercado Pago antes de aplicar nada.
- Las rutas de tareas programadas rechazan cualquier pedido sin el secreto.
- Las fotos pierden sus datos de ubicación antes de publicarse.
- Las acciones de admin y los movimientos de plata quedan en `audit_log`.

### Rendimiento

Medido en un celular de gama media con conexión 4G:

| Métrica | Objetivo |
|---|---|
| Carga del contenido principal de una ficha (LCP) | Menos de 2,5 segundos |
| Respuesta al tocar (INP) | Menos de 200 milisegundos |
| Saltos de diseño (CLS) | Menos de 0,1 |

Para llegar: las páginas públicas salen armadas del servidor, las fotos se piden en el tamaño justo, el mapa se carga al acercarse a él, y el quiz carga solo el código de su paso.

### Disponibilidad

- Si Mercado Pago no responde, el quiz y el catálogo siguen funcionando. La pantalla de pago muestra un error y permite reintentar.
- Si falla el envío de un email, el cambio de estado no se revierte. El email se reintenta en el barrido siguiente.
- Si falla la medición, la acción del usuario se completa igual.

### Despliegue y vuelta atrás

- Cada rama tiene su vista previa.
- Las migraciones de base son siempre compatibles con la versión anterior del código, para poder volver atrás sin tocar la base.
- Volver atrás es reactivar el despliegue anterior en Vercel.

--------------------------------------------------------------------------------

### Recursos

* [Benchmark de SoloDueños](../producto/benchmark-soloduenos.md)
* [Registro de decisiones](../producto/decisiones.md)
* [Textos legales](../producto/legal.md)
* [Sistema de diseño](../../DESIGN.md)

### Mejoras futuras

* **Garantías de alquiler:** derivación a empresas de caución desde la ficha.
* **Búsqueda "cerca de mí":** la ubicación ya se guarda como punto geográfico.
* **Verificación del WhatsApp:** que el dueño confirme su número mandando un mensaje.
* **Precios por barrio y guías:** contenido para buscadores, calculado con los propios avisos.
* **Facturación automática.**
* **Bandeja de consultas dentro del sitio.**

--------------------------------------------------------------------------------

## Plan de implementación

La implementación se divide en ocho milestones. Cada uno tiene su documento con alcance, tareas, archivos y criterios de aceptación.

| Milestone | Documento |
|---|---|
| M0 Fundaciones | [m0-fundaciones](../plan/m0-fundaciones.md) |
| M1 Catálogo público | [m1-catalogo](../plan/m1-catalogo.md) |
| M2 Publicación | [m2-publicacion](../plan/m2-publicacion.md) |
| M3 Pagos | [m3-pagos](../plan/m3-pagos.md) |
| M4 Contacto y cuenta | [m4-contacto-y-cuenta](../plan/m4-contacto-y-cuenta.md) |
| M5 Panel del dueño | [m5-panel-dueno](../plan/m5-panel-dueno.md) |
| M6 Admin | [m6-admin](../plan/m6-admin.md) |
| M7 Lanzamiento | [m7-lanzamiento](../plan/m7-lanzamiento.md) |

### Plan de verificación

* **Compilación:** `pnpm build` sin errores ni advertencias de tipos.
* **Análisis estático:** `pnpm lint` y `pnpm typecheck` limpios.
* **Pruebas unitarias:** `pnpm test`. Cubren las reglas de `modules/`: estados del aviso, cupo fundador, normalización de teléfonos, controles previos y cálculo de precios.
* **Pruebas de integración:** contra una base real de pruebas. Cubren el aviso de pago repetido, la reserva simultánea del último cupo y la lectura pública sin campos privados.
* **Pruebas de punta a punta:** `pnpm test:e2e`. Cubren los siete recorridos críticos de este documento, con el entorno de prueba de Mercado Pago.
* **Cobertura:** toda regla de `modules/payments` tiene al menos una prueba que la ejercita.

--------------------------------------------------------------------------------

*Estructura basada en la plantilla de EGM.*
