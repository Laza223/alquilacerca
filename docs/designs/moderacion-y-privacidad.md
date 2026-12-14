# Moderación y privacidad

Última actualización: 28/11/2026

Define cómo se mantiene el sitio sin inmobiliarias, sin estafas y sin filtrar datos de los dueños. Los recorridos están en [flujos](flujos.md) y las tablas en [datos](datos.md).

El repo es público. Por eso este documento describe los mecanismos pero no los números: los umbrales y límites viven en `app_settings` y se ajustan desde admin.

## Contra qué se defiende

| Amenaza | Quién | Qué busca |
|---|---|---|
| Inmobiliaria que publica | Corredor o intermediario | Avisos baratos en un sitio "de dueños" |
| Inmobiliaria que contacta dueños | Corredor | Captar propiedades para su cartera |
| Recolección de teléfonos | Programa automático | Armar listas de números para vender o hostigar |
| Aviso falso | Estafador | Cobrar una seña por una propiedad que no tiene |
| Reciclado de avisos | Quien pagó un aviso | Publicar varias propiedades pagando una |
| Abuso de almacenamiento | Cualquiera | Usar la subida de fotos como depósito gratis |
| Reportes maliciosos | Competidor o vecino | Voltear un aviso legítimo |

## La regla anti-inmobiliaria

Nadie le cobra comisión ni honorarios al inquilino. Es la regla que se declara, la que se reporta y la que se hace cumplir.

Decir "dueño o representante autorizado" no alcanza, porque una inmobiliaria es un representante autorizado. La declaración jurada excluye expresamente a corredores, martilleros e intermediarios (borrador en [legal](../producto/legal.md)).

## Controles antes de cobrar

Corren cuando el dueño confirma la vista previa. **Solo la identidad bloqueada frena la publicación** (va a revisión y no se cobra). Las demás alertas no hacen esperar: el aviso se publica y entra a la cola para revisarlo después, sin ocultarlo (D-159). Lo mismo con las ediciones sensibles de un aviso publicado.

| Control | Qué mira |
|---|---|
| Identidad bloqueada | Teléfono, DNI o email en `blocked_identities` |
| Límite de avisos | Avisos activos de la cuenta y del teléfono contra `max_active_listings_per_owner` |
| DNI repetido | El mismo DNI en otra cuenta |
| Palabras de inmobiliaria | Términos del rubro en el título o la descripción. La lista es editable |
| Datos de contacto en el texto | Teléfonos, emails o enlaces escritos en el título o la descripción |
| Duplicado | Otro aviso activo del mismo dueño o teléfono, en la misma zona y con el mismo precio |
| Precio fuera de rango | Precio muy por debajo de la mediana de avisos parecidos de la zona, cuando hay suficientes avisos para comparar |

Cada control que salta queda en `review_flags`, para que admin vea por qué el aviso llegó a la cola.

Cómo se aplican:

- **Activo**, para el límite y el duplicado, es un aviso publicado o pausado, con vigencia futura y sin baja voluntaria.
- **Palabras de inmobiliaria:** se comparan sin tildes ni mayúsculas, por palabra entera (admite el plural). Así "corredor" salta y "corredores" también, pero no una palabra que solo la contiene.
- **Datos de contacto:** teléfonos (no los montos con `$`), emails, enlaces y direcciones: un prefijo de calle con altura, "al 1200", o la calle cargada en el aviso si no se activó "Mostrar la dirección exacta".
- **Precio fuera de rango:** se compara con los avisos visibles de la misma localidad, el mismo tipo y la misma moneda.

Un dueño con cuatro departamentos no es una inmobiliaria. Por eso el límite de avisos solo marca: admin mira y decide.

Consecuencia asumida: un teléfono escrito en el título o la descripción se ve publicado hasta que admin lo dé de baja.

## Teléfonos argentinos

El mismo número se escribe de muchas formas. Para comparar y para armar el enlace de WhatsApp, todo teléfono se guarda en un único formato: `+549` + código de área sin el 0 + número sin el 15.

| Lo que escribe la persona | Lo que se guarda |
|---|---|
| `2323 123456` | `+5492323123456` |
| `02323 15 123456` | `+5492323123456` |
| `+54 9 2323 12-3456` | `+5492323123456` |
| `54 2323 123456` | `+5492323123456` |
| `11 2345 6789` | `+5491123456789` |
| `011 15 2345 6789` | `+5491123456789` |

Reglas:

1. Quitar todo lo que no sea dígito.
2. Quitar el prefijo de país `54` y el `9` de celular si vienen.
3. Quitar el `0` inicial del código de área.
4. Quitar el `15` que sigue al código de área.
5. Tienen que quedar 10 dígitos entre código de área y número. Si no, el teléfono se rechaza con un mensaje que muestra un ejemplo.

El campo de teléfono ya trae fijo el `+54 9` y pide "código de área sin el 0 y número sin el 15", igual que hace SoloDueños. El botón "Probá tu WhatsApp" abre un chat con el número cargado para que el dueño compruebe que es el suyo.

## Protección del teléfono

- El teléfono del dueño no está en la página, ni en los datos estructurados, ni en ninguna respuesta sin sesión.
- Solo lo devuelve `/api/contact`, que exige sesión, verificación anti-bot, cuenta no suspendida y aviso visible.
- Cada entrega queda en `leads`, con la persona y la fecha.
- Las páginas públicas leen avisos solo por `src/modules/listings/public.ts`, que no trae el teléfono. `/api/contact` lo lee con una consulta propia, después de todas las comprobaciones.
- Hay límites de contactos por persona, por hora y por día. Al superarlos, la respuesta pide esperar con el tiempo que falta. Solo cuentan los avisos nuevos para esa persona (D-69). Las claves de límite usan una huella con secreto del usuario, no su identificador en claro.
- Una cuenta que contacta `contact_anomaly_threshold` avisos distintos en 24 horas queda anotada en `audit_log` como `contact_anomaly`, una vez por día. No se bloquea sola: la revisa admin (D-74).
- Pruebas que lo cuidan: `tests/integration/phone-leak.test.ts` (todo `public.ts`, contacto sin sesión y emails de alerta) y `tests/e2e/catalog-privacy.spec.ts` (HTML, carga RSC de la ficha, sitemaps y rutas `/api`).

Un programa que quiera juntar teléfonos necesita una cuenta por cada tanda, resolver la verificación anti-bot en cada pedido y queda registrado aviso por aviso.

## Inmobiliarias que contactan dueños

- La ficha muestra un cartel: el dueño no quiere ser contactado por inmobiliarias.
- El mensaje de WhatsApp sale con el enlace del aviso, así el dueño sabe de dónde viene el contacto.
- El dueño puede avisar desde su panel que lo contactó una inmobiliaria. Queda en `audit_log` (`broker_contact_reported`) con los contactos más recientes del aviso (cuenta, primer y último contacto, cantidad), y admin recibe un email por aviso y por día. Admin ve esos contactos y puede suspender la cuenta (D-116).
- Editar un aviso publicado vuelve a pasar el título y la descripción nuevos por los controles de texto (palabras de inmobiliaria y datos de contacto). Si saltan, el cambio va a revisión (D-103).
- El patrón "una cuenta contacta muchos avisos y no guarda ni busca nada" es la señal principal.

## Reportes

- Reportar exige sesión. Una persona reporta un aviso una sola vez.
- Motivos: es una inmobiliaria, me quieren cobrar comisión, parece una estafa, ya está alquilado, datos incorrectos, otro.
- Se suman los pesos de los reportes abiertos. Al llegar a `report_hide_threshold`, el aviso se oculta y pasa a revisión.
- Peso de cada reporte (D-73): 1, multiplicado por `report_scam_weight` si el motivo es "parece una estafa" y por `report_new_account_weight` si la cuenta tiene menos de `report_new_account_days` días. Vale cero si quien reporta tiene `report_dismissed_limit` reportes descartados o más.
- Si admin descarta los reportes, el aviso vuelve y recupera el tiempo que estuvo oculto.
- "Ya está alquilado" además le manda al dueño el email de consulta, sin esperar al umbral.

## Ubicación

- El dueño marca el punto real con un pin. Ese punto no se publica.
- El mapa muestra un círculo de 400 metros alrededor de un punto corrido. La propiedad está dentro del círculo, pero no en el centro.
- El punto corrido se calcula una vez y se guarda. Si cambiara en cada visita, promediando muchas visitas se podría deducir el punto real.
- La calle es opcional y privada. Solo se muestra, junto con el punto real, si el dueño activa "Mostrar la dirección exacta".
- La descripción no puede contener la dirección si el dueño no activó esa opción: el control de "datos de contacto en el texto" también busca calle y altura.

## Fotos

| Riesgo | Mecanismo |
|---|---|
| La foto trae la ubicación del celular | El celular recomprime la foto antes de subirla, y eso descarta esos datos. Igual, al confirmar la subida el servidor lee el archivo y, si trae EXIF, XMP, IPTC o C2PA, lo reescribe limpio antes de marcarlo como lista: no depende de que el celular lo haya hecho. El servicio de imágenes lo vuelve a comprobar: un archivo que todavía trae esos datos no se sirve. El archivo original nunca se sirve directo |
| Subida usada como depósito | Verificación anti-bot antes de la primera subida, tope de fotos por borrador, tope de borradores por dispositivo y tope de tamaño por archivo |
| Archivos sin dueño | Toda foto nace como una fila `pending`. Un barrido diario borra las que no se confirmaron en `pending_photo_ttl_hours` y las de borradores eliminados |
| Subir otro archivo con el mismo permiso | El permiso firma el tipo, el tamaño y `If-None-Match: *`: una segunda subida falla. Al confirmar se compara el tamaño real con el pedido y, si no coincide, se borra |
| Pedir tamaños arbitrarios para generar costo | El subdominio de imágenes acepta solo una lista fija de tamaños |
| Contenido indebido | Reportes y baja por admin. Las fotos de un borrador no son públicas |
| Fotos de otro aviso | Control de duplicados y reportes |

El bucket es privado. La dirección de una foto de borrador no se puede adivinar y no aparece en ninguna página pública. El servicio de imágenes no consulta la base: sirve cualquier archivo del bucket con una clave de foto válida y sin metadatos, esté confirmada o no.

Las fotos se sirven con caché larga. Borrar una foto del bucket no la saca de las copias ya guardadas: para eso hay que purgar la caché en Cloudflare (ver README, "Servicio de imágenes").

## DNI

- Se pide para publicar, junto con nombre y apellido.
- Se guarda cifrado con AES-256-GCM. La clave vive en las variables de entorno (`DNI_SECRET_KEY`), fuera de la base; de ella se derivan dos claves distintas, una para cifrar y otra para la huella.
- Para detectar repetidos y bloqueados se guarda aparte una huella no reversible (HMAC).
- No se guarda en el navegador: el respaldo sin conexión del quiz deja ese campo afuera.
- Solo lo ve un admin, tocando "Ver DNI" y confirmando: nunca es un enlace. Cada vez queda `dni_viewed` en `audit_log`, con quién y cuándo, antes de descifrarlo. El perfil de la persona no lo descifra: muestra "Cargado ••••••••" (D-75).
- Solo dos lugares del código lo descifran: "Ver DNI" (`src/modules/moderation/identity.ts`) y la planilla para facturar (`src/modules/payments/export.ts`, que también deja registro). Una prueba falla si aparece otro (D-127, D-128).
- Bloquear un DNI guarda solo su huella. Desde la ficha de una cuenta se bloquea sin verlo.
- No se envía a ningún servicio externo.

## Medición y registro de errores

Qué sale hacia PostHog y Sentry. Vale para todo lo que se sume.

| Regla | Dónde |
|---|---|
| PostHog solo recibe vistas de página y los eventos que el sitio registra a mano. Sin captura automática, grabación de pantalla, mapas de calor ni encuestas: los enlaces de WhatsApp llevan el número adentro | `src/components/tracking/posthog-client.ts` |
| PostHog sin "feature flags": esa consulta manda la dirección de entrada sin pasar por el filtro. Si algún día hacen falta, primero hay que resolver eso. Apagados, tampoco se puede prender nada desde el panel de PostHog | `src/components/tracking/posthog-client.ts` |
| `/ingest`, por donde pasa PostHog, no reenvía cookies, `Authorization` ni la página de origen | `src/proxy.ts` |
| Sentry no junta cuerpo, cookies, cabeceras, variables ni datos del usuario, y no adjunta lo escrito en la consola | `src/lib/sentry-privacy.ts` |
| A Sentry las direcciones le llegan sin la consulta (lo que va después del `?`): ahí viaja lo que se escribe en un buscador | `src/lib/sentry-privacy.ts` |
| Antes de salir, de cada evento se recortan los tokens de los enlaces, los números de WhatsApp o con `+54`, los emails, las etiquetas de lo que se tocó (la del menú de cuenta lleva el nombre) y los valores que la base de datos pega en sus errores | `src/lib/redact.ts` |

- Una ruta nueva con un secreto en la dirección se agrega en `TOKEN_PATH` (`src/lib/redact.ts`).
- El filtro es un respaldo, no un permiso: no pongas datos personales en eventos ni en mensajes de error. No reconoce un DNI, un nombre, una calle ni un teléfono sin `+54` escritos sueltos.
- Estos filtros cuidan lo que sale por las librerías de PostHog y Sentry. Un envío que se arme a mano desde el servidor (por ejemplo, la compra hacia PostHog o Meta) no pasa por acá: tiene que mandar solo lo necesario.
- Pruebas que lo cuidan: `tests/unit/redact.test.ts`, `tests/unit/sentry-privacy.test.ts` y `tests/e2e/telemetry-privacy.spec.ts` (mira lo que de verdad les llega a un PostHog y un Sentry de mentira).

### Registros del servidor

Qué queda escrito en Vercel.

| Regla | Dónde |
|---|---|
| Fuera de desarrollo, todo lo que va a la consola se limpia antes de escribirse: nuestros `console.error` y los errores que nadie atrapa, que Next.js escribe solo | `src/lib/safe-log.ts`, instalado en `src/instrumentation.ts` |
| De un error quedan el mensaje, la consulta sin sus valores, la pila, la causa y los códigos. No quedan `params`, `detail`, `where` ni ninguna otra propiedad | `src/lib/safe-log.ts` |
| En producción los emails salen solo por Resend: con `console` el email entero, con sus enlaces, quedaría en los registros. Sin eso el sitio no compila y, si llegara a correr, falla en cuanto necesita las variables | `src/lib/env.ts` |

- El filtro de textos es el mismo de arriba (`src/lib/redact.ts`), más las credenciales (`Bearer …` y claves adentro de una dirección), y tiene los mismos límites: un texto suelto con un DNI, un nombre o una calle no se reconoce.
- Cada texto se corta en un largo máximo antes de filtrarlo: sin eso, un pedido con un texto enorme puede trabar el servidor.
- Se limpian `console.log`, `info`, `warn`, `error`, `debug` y `trace`. No escribas registros por otro camino (`process.stdout`, `console.dir`, `console.table`).
- En una vista previa con `EMAIL_TRANSPORT=console`, el código de acceso se sigue leyendo en los registros; los emails y los tokens de los enlaces salen tapados.
- Fuera de nuestro alcance: Vercel anota la dirección de cada pedido, y las de `/a/<token>` y `/publicar/retomar/<token>` llevan el token.
- Pruebas que lo cuidan: `tests/unit/safe-log.test.ts`, `tests/integration/safe-log.test.ts` (errores reales de Postgres) y `tests/unit/env.test.ts`.

## Estafas al inquilino

- Aviso fijo en la ficha y antes de abrir WhatsApp: no transferir señas antes de visitar y comprobar quién es el dueño.
- Control de precio fuera de rango antes de publicar.
- Motivo de reporte "parece una estafa", que pesa más para el umbral.
- Los emails del sitio nunca piden códigos, contraseñas ni datos de tarjeta, y lo dicen.

## Sanciones

| Situación | Acción | Plata |
|---|---|---|
| Alerta antes de pagar, admin rechaza | Aviso `rejected` | Nunca se cobró |
| Aviso publicado de una inmobiliaria | Aviso `rejected`, cuenta suspendida, teléfono y DNI bloqueados | Sin devolución |
| Aviso falso o estafa | Lo mismo | Sin devolución |
| Aviso reciclado con otra propiedad | Aviso `rejected` | Sin devolución |
| Datos incorrectos de buena fe | Se pide corrección. El aviso sigue o vuelve tras corregir | No aplica |
| Error del sitio que deja un aviso sin publicar | Se corrige o se devuelve | Devolución proporcional |
| Cuenta que contacta dueños como inmobiliaria | Cuenta suspendida | No aplica |
| Cuenta suspendida que paga con un link que ya tenía abierto | El pago se registra pero el aviso no cambia; admin recibe el caso (D-121) | Se devuelve |

Todo rechazo le llega al dueño por email con el motivo y con la forma de pedir que se revise.

Una cuenta suspendida no publica, no paga, no contacta y no reporta (corte total, D-121). Suspender desde el panel ofrece dar de baja sus otros avisos, con la casilla tildada; reactivarla no devuelve los avisos dados de baja. No se puede suspender a un admin ni a uno mismo. Toda sanción queda en `audit_log` con quién la aplicó.

## Configuración

Claves de `app_settings` que usa este documento. Los valores se cargan desde admin.

| Clave | Qué regula |
|---|---|
| `max_active_listings_per_owner` | Avisos activos antes de ir a revisión |
| `broker_keywords` | Palabras que mandan un aviso a revisión |
| `price_outlier_ratio` | Qué tan abajo de la mediana se considera sospechoso |
| `price_outlier_min_sample` | Cuántos avisos parecidos hacen falta para comparar |
| `report_hide_threshold` | Peso de reportes que oculta un aviso |
| `report_new_account_days` | Antigüedad a partir de la cual un reporte pesa completo |
| `report_scam_weight` | Por cuánto se multiplica un reporte por estafa (1 o más) |
| `report_new_account_weight` | Por cuánto se multiplica el reporte de una cuenta nueva (mayor que 0 y hasta 1) |
| `report_dismissed_limit` | Reportes descartados a partir de los cuales una cuenta deja de sumar |
| `contact_limit_hour`, `contact_limit_day` | Avisos nuevos que una persona puede contactar por hora y por día |
| `contact_anomaly_threshold` | Avisos distintos contactados en 24 horas que anotan una cuenta para admin |
| `max_saved_searches_per_user` | Alertas por persona |
| `action_token_days` | Días que vale un enlace de un toque de un email |
| `otp_limit_email`, `otp_limit_device` | Pedidos de código de acceso |
| `login_limit_ip` | Intentos de ingreso (probar un código o abrir Google) por IP |
| `max_photos_per_listing` | Fotos por aviso |
| `max_drafts_per_device_day` | Borradores por dispositivo |
| `max_photo_bytes` | Tamaño máximo de una foto comprimida en el celular |
| `max_original_photo_bytes` | Tamaño máximo de una foto original (plan B, cuando el celular no la pudo comprimir) |
| `pending_photo_ttl_hours` | Horas que una foto puede quedar sin confirmar antes de limpiarse |
| `draft_retention_days` | Días sin actividad tras los que un borrador deja de retomarse y se borra |
| `draft_reminder_hours` | Horas sin actividad a las que se manda cada recordatorio de borrador |
| `review_target_hours` | Plazo de revisión que se le muestra al dueño |
| `min_listings_to_index` | Avisos mínimos para que una página de zona se indexe |
