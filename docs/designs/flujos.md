# Flujos

Última actualización: 28/11/2026

Describe paso a paso qué hace cada persona y qué hace el sistema. Los nombres de estados y tablas son los de [datos](datos.md). El detalle de cobros está en [pagos](pagos.md) y las pantallas en [pantallas](pantallas.md).

## 1. Ciclo de vida de un aviso

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> pending_payment: confirma la vista previa
    draft --> pending_review: identidad bloqueada
    pending_review --> pending_payment: admin aprueba (antes de publicar)
    pending_review --> active: admin aprueba (aviso ya publicado)
    pending_review --> rejected: admin rechaza
    pending_payment --> active: pago aprobado o regalo de estreno
    active --> paused: dueño pausa
    paused --> active: dueño reanuda
    active --> rented: "Ya lo alquilé"
    paused --> rented: "Ya lo alquilé"
    rented --> active: vuelve a publicar
    active --> expired: vence la vigencia
    paused --> expired: vence la vigencia
    expired --> active: renovación paga
    active --> pending_review: reportes o revisión manual
    active --> rejected: admin da de baja
```

### Transiciones

| De | A | Quién | Condición | Efectos |
|---|---|---|---|---|
| `draft` | `pending_payment` | Dueño | Confirma la vista previa | Pasa a elegir plan o a publicar gratis. Las alertas quedan guardadas |
| `draft` | `pending_review` | Sistema | Teléfono, DNI o email bloqueado | `review_origin = pre_payment`. Email al dueño y aviso a admin |
| `pending_review` | `pending_payment` | Admin | Aprueba un aviso que todavía no se publicó | Email "ya podés publicar", con enlace |
| `pending_review` | `rejected` | Admin | Rechaza | Email con el motivo. Si no había pagado, no hubo cobro |
| `pending_payment` | `active` | Sistema | Pago aprobado o regalo de estreno | `published_at` y `expires_at` se fijan. Se aplica el destacado del plan. Email de confirmación. Con alertas, aviso a admin |
| `active` | `paused` | Dueño | | La vigencia sigue corriendo |
| `paused` | `active` | Dueño | `expires_at` futuro | |
| `active`, `paused` | `rented` | Dueño | Desde el panel o desde el enlace del email | `rented_at` se fija. La ficha muestra "Alquilado" por 30 días |
| `rented` | `active` | Dueño | `expires_at` futuro | Para cuando la operación se cae |
| `active`, `paused` | `expired` | Sistema | `expires_at` pasó | Email de vencimiento con botón para renovar |
| `expired` | `active` | Sistema | Renovación paga | `expires_at` = ahora + días del plan |
| `active` | `pending_review` | Sistema o admin | Reportes sobre el umbral, o admin lo oculta para revisar | `review_origin` = `reports` o nulo (revisión manual, D-122). El aviso deja de verse |
| `pending_review` | `active` | Admin | Aprueba un aviso que ya estaba publicado | A `expires_at` y al Destacado que estuviera corriendo se les suma el tiempo que estuvo oculto (D-123) |
| cualquiera | `rejected` | Admin | Incumplimiento comprobado | Email con el motivo. Sin devolución si el incumplimiento es del dueño |

### Reglas del ciclo

- **El vencimiento no depende de una tarea.** El catálogo filtra por `expires_at > now()`. La tarea que cambia el estado a `expired` solo ordena los datos y manda el email.
- **Pausar no frena la vigencia.** Un aviso pausado vence igual.
- **Renovar antes de vencer** suma los días al `expires_at` actual. Renovar después de vencer cuenta desde el momento del pago.
- **Eliminar un aviso.** Un `draft` se borra del todo, con sus fotos. Un aviso que ya fue publicado se marca con `deleted_at` y deja de verse en todos lados; su historial de cobros se conserva.
- **Arrepentimiento aprobado.** El aviso termina su vigencia en ese momento (`expired`) y la orden pasa a `refunded`.

## 2. Publicar un aviso

El plan se elige al final. El dueño ve su aviso armado antes de ver cuánto sale el plan, pero la página de inicio de publicación ya dice "desde $X".

### Pasos del quiz

| # | Paso | Qué se carga | Notas |
|---|---|---|---|
| 0 | Inicio | Nada | Explica cómo funciona, muestra "desde $X" y las publicaciones gratis de la zona si quedan |
| 1 | Tipo | `property_type` | Seis chips: Depto, Casa, PH, Habitación, Local, Oficina |
| 2 | Ubicación | Localidad, barrio, pin, calle opcional | El mapa se centra en el barrio y el dueño mueve el pin. Casilla "Mostrar la dirección exacta", apagada por defecto |
| 3 | Características | Ambientes, dormitorios, baños, m², cochera, patio o balcón, mascotas, amoblado | En Local y Oficina cambia: m², baños, vidriera, depósito y rubros permitidos |
| 4 | Condiciones | Precio y moneda, expensas o "sin expensas", garantías, disponibilidad, ajuste, duración y costo de ingreso | Todo con chips, salvo los montos |
| 5 | Fotos | Entre 1 y 10 fotos | Se comprimen en el celular y se suben en segundo plano. Se reordenan arrastrando; la primera es la portada |
| 6 | Título y descripción | `title`, `description` | El título se propone solo a partir de los datos y se puede editar |
| 7 | Tus datos | Login, nombre, apellido, DNI y WhatsApp | Botón "Probá tu WhatsApp" que abre un chat con el número cargado |
| 8 | Vista previa | Nada | La ficha tal como la va a ver un inquilino |
| 9 | Plan y pago | Plan, declaración jurada | Regalo de estreno o tabla de planes, casilla obligatoria y botón |

El objetivo de 90 segundos se mide sobre los pasos 1 a 4 y 6. Las fotos y el login no entran en esa cuenta.

### Borrador

1. Al completar el paso 1 se crea un aviso `draft` sin dueño ni localidad, y se guarda un token en una cookie del navegador (`ac_draft`). La base guarda solo la huella del token. Hay un tope de borradores por dispositivo y por día (`max_drafts_per_device_day`).
2. Cada paso guarda al tocar "Seguir". Lo que se escribe también queda en el navegador (salvo el DNI), así que si se corta la conexión o se cierra la pestaña antes de guardar, no se pierde. Sin conexión, el paso espera y se manda solo cuando vuelve. Si la falla es otra (del servidor, o un despliegue con la pantalla abierta), lo dice y deja reintentar: no se queda esperando una conexión que no se cortó. Si el dueño cierra el navegador y vuelve, retoma en el primer paso que falta.
3. Acceso al borrador: el dueño con sesión o, mientras no tenga dueño, quien tenga el token. En el paso 7, el login vuelve a `/publicar/continuar`, que asocia el borrador a la cuenta (`owner_id`) con una actualización atómica y lleva al paso que falta. Funciona igual con Google y con el código por email. Desde ahí el token solo ya no alcanza. Sin la cookie del dispositivo, la cuenta retoma su último borrador o su aviso listo para pagar (D-94). Si la sesión vence o se cierra a mitad de camino, cualquier paso manda a ingresar con la vuelta a `/publicar/continuar`: no se pierde nada. Un aviso ya publicado no traba empezar otro.
4. Esa misma asociación manda, una sola vez, un email con un enlace para seguir el aviso (`resume_draft`). El enlace no inicia sesión: el borrador tiene el DNI y el WhatsApp, así que pide ingresar con esa misma cuenta y recién ahí lo abre en el dispositivo nuevo. Abrir el enlace no cambia nada en la base (algunos correos abren los enlaces solos).
5. Un borrador con dueño y sin actividad recibe un recordatorio a cada una de las horas de `draft_reminder_hours`, una sola vez por período de inactividad. Pasados `draft_retention_days` sin actividad ya no se retoma (filtro por fecha) y la limpieza lo borra con sus fotos.
6. Un aviso que ya salió del borrador no se edita desde el quiz: cada paso lo manda a "En revisión" o a la pantalla de pago.

### Fotos

1. El celular achica cada foto a 1600 píxeles de lado largo y la recomprime en JPEG, en un Web Worker para no trabar la pantalla. Ese paso también le quita los datos de ubicación. Si el navegador no abre el formato (HEIC en Chrome o Firefox), la convierte con `heic-to`, que se descarga recién en ese momento. Se puede elegir cualquier imagen.
2. El sistema crea la fila en `listing_photos` con estado `pending` y entrega un permiso de subida de un solo uso, atado a ese archivo, a su tipo y a su tamaño. El permiso lleva `If-None-Match: *`, así una segunda subida con el mismo permiso falla. Vence a los 10 minutos.
3. El celular sube el archivo directo al almacenamiento, de a dos fotos por vez, con el avance de cada una.
4. El sistema confirma: comprueba que el archivo exista y tenga el tamaño pedido (si no, lo borra), lo lee y, si trae datos de ubicación u otros metadatos, lo reescribe limpio. Recién ahí la foto pasa a `ready`.
5. Si la compresión falla en un celular viejo, se sube la foto original con un tope de tamaño mayor (`max_original_photo_bytes`). El paso 4 la achica y la limpia. El servidor lee JPEG, PNG, WebP, AVIF, GIF y TIFF y siempre la deja como JPEG limpio; HEIC (que `sharp` no decodifica) y SVG se rechazan. Cada fallo manda a PostHog `photo_upload_failed` con la etapa y el tipo, sin datos personales.

Antes de la primera subida de un borrador se pide una verificación anti-bot; hasta que pasa, las fotos suben de a una. Si el servidor la vuelve a pedir (por ejemplo, después de borrar todas las fotos), la verificación aparece de nuevo y la subida se reintenta sola. Hay topes de fotos por borrador y de borradores por dispositivo.

Una subida cortada no ocupa lugar para siempre:

- "Reintentar" primero comprueba si la foto ya había llegado (pudo perderse solo la respuesta). Si no, pide un permiso nuevo que reemplaza al anterior.
- "Quitar" borra también la fila que quedó en el servidor.
- Lo que quedó a medias por una recarga o por salir del sitio se borra al volver a Fotos, con un aviso para elegirlas de nuevo. La vista previa también las cuenta.
- El botón de Google, que sale del sitio, espera a que terminen las subidas en curso.

La cola de subidas vive fuera de las pantallas: el dueño puede seguir con los pasos siguientes mientras suben, y una línea arriba del quiz dice cuántas faltan. "Seguir" en Fotos solo espera a que el servidor conozca la primera. Sin conexión, la cola se pausa y sigue sola cuando vuelve. La vista previa espera a que terminen antes de enviar.

Sin las variables de R2, fuera de producción las fotos se guardan en una carpeta local con un permiso firmado que imita al de R2 (mismo tipo, mismo tamaño y una sola vez). En producción, sin R2 la subida falla con un mensaje claro.

### Controles antes de pagar

Al confirmar la vista previa, el sistema revisa:

1. Si el teléfono, el DNI o el email están en `blocked_identities`.
2. Si la cuenta o el teléfono ya tienen el máximo de avisos activos.
3. Si el DNI ya figura en otra cuenta.
4. Si el título o la descripción contienen palabras propias de una inmobiliaria.
5. Si el título o la descripción contienen teléfonos, emails, enlaces o una dirección.
6. Si el aviso parece duplicado de otro activo: mismo dueño o teléfono, misma zona y mismo precio.
7. Si el precio está muy por debajo de avisos parecidos de la zona.

El detalle de cada control está en [moderacion-y-privacidad](moderacion-y-privacidad.md).

Solo una identidad bloqueada manda el aviso a `pending_review`. Con cualquier otra alerta, o sin ninguna, pasa a `pending_payment`: las marcas quedan guardadas y, una vez publicado, el aviso entra a la cola de revisión sin dejar de verse (D-159). En `pending_review` y el dueño ve una pantalla que explica que su aviso se está revisando, que no se le cobró nada y el plazo esperado (`review_target_hours`). Solo si hubo transición se mandan `review_started` al dueño y `admin_review_needed` a cada admin, así un doble toque no duplica emails.

Desde `pending_payment`, el dueño va a `/publicar/plan` (P-30). Si la localidad no tiene precios cargados, el aviso queda guardado y todavía no se puede pagar. Un aviso en revisión nunca llega a esa pantalla.

## 3. Pagar

Resumen. El detalle está en [pagos](pagos.md).

1. El dueño elige un plan, tilda la declaración jurada y toca "Pagar".
2. El sistema guarda la declaración y crea la orden con el precio de ese momento. Con regalo de estreno no hay orden ni Mercado Pago: toca "Publicar gratis" y sale al aire (D-158).
3. El dueño paga en Mercado Pago.
4. Mercado Pago avisa al sistema. El sistema comprueba el pago directamente con Mercado Pago y, si está aprobado, activa el aviso.
5. El dueño vuelve a una página que muestra el estado real de su orden. Esa página no activa nada: si el dueño cierra la pestaña, el aviso se publica igual.

## 4. Iniciar sesión

Dos formas, para cualquier usuario:

- **Google.**
- **Código por email:** la persona escribe su email, recibe un código de 6 dígitos y lo ingresa.

Dentro del navegador interno de Facebook o Instagram el login de Google no funciona. Cuando el sitio detecta ese navegador, muestra primero el código por email y deja Google como segunda opción, con una nota que explica cómo abrir el sitio en Chrome o Safari.

El pedido de códigos tiene límite por email y por dispositivo, y verificación anti-bot. Probar un código y abrir Google tienen además un tope por IP (`login_limit_ip`): detrás de una misma IP de celular hay mucha gente, así que es holgado, y al pasarlo la pantalla dice cuánto esperar sin gastar el código. Cada código admite pocos intentos y después se invalida, cambie o no la IP (D-148).

**Login en contexto (P-62).** Contactar, guardar, reportar y crear una alerta abren una sola hoja de ingreso, con una línea que dice para qué ("Ingresá para ver el WhatsApp del dueño"). El código por email se completa dentro de la hoja y la acción sigue sola, sin recargar ni salir de la página. Con Google, la vuelta trae la acción en la dirección (`?accion=contactar&aviso=1234`, más `frecuencia` y `localidad` para las alertas); la página la ejecuta y limpia esos parámetros (D-70).

## 5. Contactar al dueño

1. El inquilino toca "Contactar por WhatsApp" en la ficha.
2. Si no tiene sesión, se abre la hoja de ingreso. Al terminar sigue en la misma ficha y el contacto continúa solo.
3. El navegador pide el contacto a `/api/contact`, con verificación anti-bot.
4. El servidor comprueba, en este orden: sesión válida, cuenta no suspendida, verificación anti-bot, aviso visible (consultado en la base, sin caché) y límites de contactos de esa persona.
5. El servidor registra el contacto en `leads` (o suma uno a `contact_count` si ya existía) y devuelve solo el enlace de WhatsApp. Si quien contacta es el dueño, no se registra.
6. La pantalla muestra el aviso anti-estafa y el botón "Abrir WhatsApp".
7. WhatsApp se abre con un mensaje ya escrito que nombra el aviso, incluye su enlace y menciona AlquilaCerca.

El número del dueño solo existe en la respuesta del paso 5. No está en la página, ni en los datos estructurados, ni en ninguna respuesta sin sesión.

Si la persona supera el límite de contactos, ve un mensaje que le pide esperar. Los límites son configurables y no se publican. Solo cuentan los avisos nuevos para esa persona: volver a abrir uno que ya contactó no gasta cupo (D-69). Cuando alguien contacta una cantidad anormal de avisos en 24 horas queda anotado para admin (D-74).

El paso 5 tiene un punto de enganche (`onLeadRecorded`) para el evento de contacto hacia Meta (M7).

## 6. Favoritos y alertas

**Favoritos.** Con sesión iniciada, el corazón de una tarjeta o de una ficha guarda o quita el aviso. Sin sesión, abre el login y después lo guarda (no lo alterna). Los favoritos de la sesión se piden desde el navegador para que las páginas sigan en caché (D-71).

**Alertas.**

1. Desde una página de resultados, "Avisame cuando haya algo nuevo" crea una búsqueda guardada con los filtros que están puestos. Se guardan zona, tipo, precio máximo, ambientes mínimos y mascotas; el resto de los filtros no, y la hoja lo dice. Pide sesión al confirmar, no al abrir.
2. La persona elige si quiere el aviso apenas entra una propiedad o un resumen diario.
3. Las tareas `send-alerts` (instantáneas) y `send-alert-digests` (diarias) recorren las búsquedas activas de su frecuencia y buscan avisos visibles que coinciden con los mismos filtros del catálogo, publicados desde que se creó la búsqueda y todavía no avisados. Reservan cada aviso en `alert_deliveries` antes de mandar un solo email por búsqueda, y si el envío falla liberan la reserva (D-76).
4. Cada email trae un enlace para darse de baja con un toque, que funciona sin sesión (P-55).

Las alertas se pueden crear también sobre una localidad todavía inactiva. Eso mide la demanda antes de abrirla.

## 7. Reportar un aviso

1. Desde la ficha, "Reportar" pide sesión y un motivo: es una inmobiliaria, me quieren cobrar comisión, parece una estafa, ya está alquilado, datos incorrectos u otro.
2. Se guarda el reporte. Una persona puede reportar un aviso una sola vez.
3. Si los reportes de personas distintas superan el umbral configurado, el aviso pasa a `pending_review` con `review_origin = reports` y deja de verse. Se avisa al dueño y a admin.
4. Admin resuelve: confirma el reporte o lo descarta.

Para sumar al umbral, cada reporte abierto tiene un peso: más si es por estafa, menos si la cuenta es nueva y cero si quien reporta ya tiene varios reportes descartados (D-73, detalle en [moderación](moderacion-y-privacidad.md#reportes)). El paso a `pending_review` es atómico: solo si hubo transición salen `listing_hidden` al dueño y `admin_review_needed` a cada admin.

Un reporte por "ya está alquilado" sobre un aviso activo además dispara el email `rented_checkin` al dueño, como mucho una vez por día (ver sección 9).

## 8. Panel del dueño

| Acción | Qué hace | Condición |
|---|---|---|
| Ya lo alquilé | Pasa a `rented` | Aviso `active` o `paused` |
| Pausar / Reanudar | Alterna entre `paused` y `active` | Vigencia no vencida |
| Editar | Abre el quiz con los datos cargados, por secciones. Un cambio sensible se guarda, sigue visible y queda para revisar (D-159) | Aviso ya publicado y en `active`, `paused`, `rented` o `expired` (D-100). Un aviso sin pagar o en revisión no se edita |
| Renovar | Crea una orden `renewal` | Aviso `active`, `paused`, `rented` o `expired` |
| Destacar | Crea una orden `featured` | Aviso `active` y vigente: pausado o vencido se frena y se le pide reanudarlo o renovarlo (D-112). Solo se ofrecen paquetes que entran en la vigencia que queda |
| Eliminar | Un borrador se borra con sus fotos. El resto queda dado de baja (`deleted_at`), cancela las órdenes pendientes (D-115) | Siempre, con confirmación |
| Volver a publicar | `rented` a `active`. Si supera `max_active_listings_per_owner`, se permite y queda anotado para admin (D-113) | Vigencia no vencida |
| Me contactó una inmobiliaria | Queda registrado con los contactos recientes del aviso y avisa a admin, una vez por día por aviso (D-116) | Aviso con contactos |
| Seguir publicando, Pagar, Ver estado | Deja ese aviso como el aviso en curso del quiz y lo abre en su paso | Aviso todavía sin publicar |

Cada acción comprueba la transición contra la tabla de estados (actor `owner`), hace un solo UPDATE que vuelve a exigir dueño, estado de partida y vigencia, y queda en `audit_log` (`listing_paused`, `listing_resumed`, `listing_rented`, `listing_republished`, `listing_deleted`). "Ya lo alquilé" queda registrado igual desde el panel y desde el email (D-114).

### Qué se puede editar

- **Libre:** precio, expensas, condiciones, descripción, título, agregar o reordenar fotos.
- **Con nueva revisión:** cambiar la localidad, cambiar el tipo de propiedad, quedarse sin ninguna de las fotos con las que se aprobó, mover el pin a más de `edit_pin_review_meters` del lugar aprobado, o un título o descripción nuevos con palabras de inmobiliaria o datos de contacto (D-103). El aviso pasa a `pending_review` con `review_origin = edit`, `review_started_at` y `review_flags` (código `edit_locality`, `edit_property_type`, `edit_pin_moved`, `edit_photos_replaced`, `broker_keywords` o `contact_in_text`, con el antes y el después). Esto evita que un aviso pago se use para publicar otra propiedad.

Reglas:

- El pin y las fotos se comparan contra un ancla (`edit_baseline`): el lugar y el momento de la última aprobación. Varios movimientos chicos suman (D-102). Al pasar a revisión se renueva solo el ancla de lo que se revisó: una revisión por el texto no vuelve aprobadas las fotos nuevas ni el pin. Las fotos se comparan por cuáles son, no por cuántas (D-107).
- Antes de guardar un cambio que va a revisión, la pantalla lo explica y pide confirmación. Sin confirmar no se guarda nada (D-104).
- Un cambio que va a revisión solo se guarda con el aviso publicado y vigente. Con el aviso pausado, alquilado o vencido se explica y no se guarda (D-105).
- El tipo se cambia junto con las características, en un solo guardado (D-106).
- El aviso nunca queda sin fotos.
- Al guardar con revisión: email `review_started` al dueño y `admin_review_needed` a admin, los dos con la variante de edición.

La imagen para compartir de cada aviso (D-50) llega con M7; hasta entonces editar no regenera nada.

## 9. Vencimiento y avisos fantasma

| Momento | Qué pasa |
|---|---|
| Cada `rented_checkin_days` días con el aviso `active` (contados desde lo último entre la publicación, la última respuesta y el último email, D-109) | Email "¿Ya lo alquilaste?" con dos enlaces: "Sí, ya lo alquilé" y "Todavía no". Funcionan sin iniciar sesión. Cada enlace abre una página con un botón para confirmar, porque algunos servicios de correo abren los enlaces por su cuenta |
| El dueño responde "Todavía no" | Se guarda `last_checkin_at`. La ficha muestra "Disponible, confirmado el [fecha]" mientras la respuesta tenga menos de `rented_checkin_days` días (D-117) |
| El dueño responde "Sí" | El aviso pasa a `rented` |
| `expiry_reminder_days` días antes de vencer | Email de recordatorio con botón para renovar, una vez por fecha de vencimiento (D-110) |
| Al vencer | El aviso deja de verse. Email de vencimiento con botón para renovar |
| 30 días después de `rented` | La ficha deja de existir para buscadores y visitantes |

## 10. Moderación

Admin tiene una sola cola con tres tipos de casos:

| Origen | Qué ve admin | Acciones |
|---|---|---|
| `pre_payment` | El aviso, los controles que saltaron y los otros avisos del mismo dueño | Aprobar (el dueño puede pagar) o rechazar |
| `reports` | El aviso, los reportes y sus motivos | Descartar los reportes (el aviso vuelve) o dar de baja |
| `edit` | El aviso antes y después del cambio | Aprobar el cambio o dar de baja |

Reglas:

- Cada decisión queda en `audit_log` con quién y cuándo.
- Dar de baja por inmobiliaria permite además suspender la cuenta y bloquear teléfono y DNI en un solo paso.
- Todo rechazo manda un email al dueño con el motivo y con cómo pedir que se revise.
- El objetivo de respuesta es `review_target_hours`, el mismo plazo que se le promete al dueño. El tablero y la cola marcan los casos que lo superan (D-126).
- Aprobar un aviso que nunca se publicó lo deja esperando el pago y le manda al dueño un enlace para pagar desde cualquier dispositivo (D-124). Aprobar uno que ya estaba publicado le devuelve el tiempo oculto en la vigencia y en el Destacado (D-123), también si la revisión la provocó una edición del dueño (D-139), salvo que su pago se haya devuelto mientras tanto (D-137).
- Admin puede ocultar un aviso publicado y mandarlo a revisión ("Ocultar y revisar", D-122).
- Dar de baja no cancela la orden pendiente: solo deja de ofrecer el link de pago (D-125).

## 11. Arrepentimiento

1. Cualquiera llega al formulario desde el pie de cualquier página. No pide sesión.
2. Completa nombre, email, teléfono opcional, código del aviso o dato del pago y un comentario opcional.
3. El sistema guarda el pedido, muestra un código y lo manda por email.
4. Admin asocia el pedido a la orden (P-78) y decide. La persona recibe `withdrawal_resolved`. Si se aprueba, la orden queda con motivo `withdrawal` y admin hace la devolución desde el panel de Mercado Pago (D-130).
5. Cuando Mercado Pago informa la devolución, el sistema pasa la orden a `refunded`, saca la vigencia que compró esa orden (toda si era la publicación; solo sus días si era una renovación o un destacado, D-118) y manda el email de cierre.

## 12. Tareas programadas

Todas son barridos: cada corrida lee la base, hace lo que falta y se puede repetir sin efectos dobles.

| Tarea | Frecuencia | Qué hace |
|---|---|---|
| `reconcile-orders` | Cada 10 minutos | Consulta en Mercado Pago las órdenes `pending` y aplica lo que encuentre. Pasa a `expired` las órdenes cuyo link venció |
| `expire-listings` | Cada hora | Pasa a `expired` los avisos con vigencia vencida y manda el email |
| `expiry-reminders` | Diaria | Email `expiry_reminder_days` antes de vencer (avisos `active` y `paused`) |
| `rented-checkin` | Diaria | Email "¿Ya lo alquilaste?" cada `rented_checkin_days` días, con tope por corrida y los más viejos primero |
| `draft-reminders` | Diaria | Recordatorios de borrador (`draft_reminder_hours`) y borrado de los borradores sin actividad por más de `draft_retention_days` |
| `photo-cleanup` | Diaria | Borra fotos `pending` más viejas que `pending_photo_ttl_hours` y los archivos de avisos eliminados |
| `send-alerts` | Cada 30 minutos | Alertas instantáneas pendientes (necesita Vercel Pro, D-78) |
| `send-alert-digests` | Diaria | Resumen diario de alertas |
| `review-sla` | Diaria | Avisa a cada admin, una vez por día, si hay casos en cola por más de `review_target_hours`, junto con los arrepentimientos y pagos con problemas sin resolver |

## 13. Emails

| Plantilla | Cuándo | A quién |
|---|---|---|
| `login_code` | Pide código de acceso | Usuario |
| `draft_resume` | Inicia sesión con un borrador abierto | Dueño |
| `draft_reminder` | Borrador sin actividad, a las horas de `draft_reminder_hours` | Dueño |
| `review_started` | El aviso entra en revisión | Dueño |
| `review_approved` | Admin aprueba | Dueño |
| `listing_rejected` | Admin rechaza o da de baja | Dueño |
| `listing_published` | Pago aprobado y aviso publicado | Dueño |
| `listing_renewed` | Renovación aprobada (D-111) | Dueño |
| `featured_activated` | Compra de días destacados aprobada | Dueño |
| `rented_checkin` | Cada 15 días, o al recibir un reporte "ya está alquilado" | Dueño |
| `expiry_reminder` | `expiry_reminder_days` antes de vencer | Dueño |
| `listing_expired` | Al vencer | Dueño |
| `listing_hidden` | Oculto por reportes | Dueño |
| `withdrawal_received` | Pedido de arrepentimiento recibido | Solicitante |
| `withdrawal_resolved` | Pedido resuelto | Solicitante |
| `alert_match` | Aviso nuevo que coincide con una búsqueda | Inquilino |
| `admin_review_needed` | Caso nuevo en la cola, pedido de arrepentimiento o aviso de un dueño | Admin |
| `admin_payment_issue` | Pago que no se pudo aplicar | Admin |
