# Pagos

Última actualización: 29/11/2026

Define cómo se cobra, cómo se reserva el cupo fundador y qué pasa cuando algo sale distinto de lo esperado. Las tablas son las de [datos](datos.md).

Este documento fija el comportamiento. Lo que se confirmó de la API de Mercado Pago está en la sección "API de Mercado Pago". El código vive en `src/modules/payments/` y la única pieza que le habla a Mercado Pago es `mercadopago.ts`.

## Principios

1. **La única fuente de verdad sobre un pago es Mercado Pago, consultado desde el servidor.** Ni la página de retorno ni el contenido del aviso de pago alcanzan para activar nada.
2. **Aplicar un pago es idempotente.** Hacerlo dos veces deja el mismo resultado que hacerlo una.
3. **Plata recibida siempre gana.** Si un pago aprobado llega tarde o en una situación rara, el dueño recibe lo que pagó. Los casos dudosos se resuelven a favor del dueño y se avisan a admin.
4. **El precio se congela al crear la orden.** Un cambio de precio en admin no afecta órdenes ya creadas.
5. **El sistema no mueve plata hacia afuera.** Las devoluciones se hacen a mano en el panel de Mercado Pago y el sistema las detecta.

## Qué se cobra

| `order_kind` | Qué compra | Efecto al aprobarse |
|---|---|---|
| `publication` | Primera publicación de un aviso | El aviso pasa a `active`. `expires_at` = ahora + días del plan |
| `renewal` | Más vigencia para un aviso ya publicado | Si el aviso no venció, suma días a `expires_at`. Si venció, cuenta desde ahora y vuelve a `active` |
| `featured` | Días de Destacado | `featured_until` = el mayor entre ahora y su valor actual, más los días comprados |

Solo `publication` puede usar cupo fundador.

## Calcular el precio

Para un aviso y un plan:

1. Buscar el precio de la localidad en `plan_prices`. Si no hay, usar el precio por defecto del plan.
2. Si no hay ningún precio cargado, no se puede publicar. La pantalla de planes muestra un mensaje y avisa a admin.
3. El aviso paga precio fundador si se cumplen las tres condiciones:
   - Es una orden `publication`.
   - La localidad tiene cupos fundador disponibles, o el aviso tiene una reserva viva.
   - El dueño no usó antes un cupo fundador en esa localidad. Se compara por cuenta, teléfono y DNI.
4. Si no, paga precio de lista.

La pantalla de planes muestra el precio de lista tachado y el precio fundador solo cuando el paso 3 se cumple.

## Cupo fundador

### Cómo se cuenta

Cupos usados en una localidad = órdenes `publication` pagadas con `is_founder` + reservas vivas.

Una reserva está viva si no fue consumida y su vencimiento es futuro. No hay tarea que libere reservas: una reserva vencida deja de contar por sí sola en la próxima consulta.

### Contador público

La pantalla de planes y la página de inicio de publicación muestran "quedan N cupos fundador", donde N es el límite menos los usados. El número incluye las reservas vivas, así que puede subir si alguien abandona un pago.

Cuando N es cero por reservas vivas y no por pagos, el mensaje cambia: los últimos cupos están reservados y se liberan en minutos si no se completan. El dueño puede pagar precio de lista o esperar.

### Reserva al pagar

Todo ocurre dentro de una sola transacción de base de datos:

1. Bloquear la fila de la localidad. Esto pone en fila a quienes toquen "Pagar" al mismo tiempo en esa localidad.
2. Si el aviso ya tiene una reserva viva, reutilizarla.
3. Si no, contar los cupos usados. Si hay lugar y el dueño cumple las condiciones, crear una reserva `checkout` que vence a los `founder_checkout_minutes` minutos (`app_settings`).
4. Si no hay lugar y la pantalla le había mostrado precio fundador, no se crea nada: P-30 le avisa y le ofrece pagar el precio de lista o esperar (D-81).
5. Crear la orden con `is_founder` y el monto que corresponda.
6. Liberar el bloqueo al terminar la transacción.

El link de pago de Mercado Pago vence a los `founder_checkout_minutes` minutos. Si el aviso ya tenía una reserva, se extiende al menos hasta ese momento (D-79). Pasado el vencimiento ya no se puede iniciar el pago.

### Reserva durante una revisión

Si un aviso entra en revisión antes de pagar y en ese momento quedaban cupos, se crea una reserva `review_hold` que vence a los `founder_review_hold_days` días. Ese plazo es un tope por si la revisión se demora. Mientras dura la revisión, ese cupo no se le vende a otro. Cuando admin aprueba (M6, `extendReviewHoldOnApproval`), la reserva pasa a vencer `founder_post_approval_hours` horas después de la aprobación; si ya había vencido, no se recrea (D-88). Si admin rechaza, la reserva se libera (`releaseListingReservation`).

### Pago tardío

Si un pago a precio fundador se aprueba después de que venció la reserva, se respeta igual: el aviso se publica y el pago cuenta como cupo usado. La localidad puede quedar un cupo por encima de su límite. El contador nunca muestra un número negativo.

Este es el único caso en que el límite se supera, y se prefiere a devolverle la plata a alguien que pagó de buena fe.

## Crear la orden y el link de pago

Al tocar "Pagar":

1. Comprobar sesión, que el aviso sea del usuario y que esté en un estado que admite ese cobro.
2. Guardar la declaración jurada en `declarations` (solo en `publication`).
3. Calcular precio y reservar cupo, como se describió arriba.
4. Si el aviso ya tenía una orden `pending` del mismo tipo, cancelarla. Queda una sola orden pendiente por aviso.
5. Crear el link de pago en Mercado Pago con:
   - El identificador de la orden como referencia externa.
   - Un solo ítem con el nombre del plan y el monto.
   - La dirección a la que Mercado Pago manda los avisos de pago.
   - Las direcciones de retorno, todas hacia `/pago/resultado`.
   - Solo medios de acreditación al instante: tarjeta de crédito, tarjeta de débito y dinero en cuenta. Quedan excluidos el efectivo y los cajeros.
   - Modo binario: el pago se aprueba o se rechaza en el momento, sin quedar "en revisión".
   - Vencimiento a los `founder_checkout_minutes` minutos, haya o no reserva.
6. Guardar el identificador del link en la orden y redirigir al dueño.

Si Mercado Pago falla en el paso 5, la orden se cancela, la reserva se libera y el dueño ve un error con opción de reintentar.

## Recibir un aviso de pago

`/api/webhooks/mercadopago` hace lo mínimo y siempre en este orden:

1. **Verificar la firma.** Sin firma válida, responder 401 y no hacer nada más: el aviso no se guarda (D-80).
2. **Guardar el aviso** en `payment_events` con la clave del aviso (el `id` de la notificación). Si esa clave ya existe y ya se procesó, responder que está todo bien y terminar. Si existe pero no se terminó de procesar (un intento anterior falló), seguir: es el reintento.
3. **Consultar el pago** en Mercado Pago con su identificador. Lo que diga esa consulta es lo que vale.
4. **Encontrar la orden** por la referencia externa del pago.
5. **Aplicar** según el estado del pago (tabla siguiente).
6. **Responder** que se recibió. Si algo falla entre los pasos 3 y 5, responder con error para que Mercado Pago reintente.

| Estado del pago | Qué hace el sistema |
|---|---|
| Aprobado | Aplica el pago (sección siguiente) |
| Rechazado o cancelado | Deja la orden `pending`. El dueño puede reintentar con el mismo link mientras no venza |
| Devuelto o con contracargo | Pasa la orden a `refunded` y termina la vigencia del aviso (ver devoluciones) |
| Pendiente o en proceso | No debería ocurrir con modo binario. Se registra y se avisa a admin |

Un pago cuya referencia externa no es una orden de AlquilaCerca (otra venta de la misma cuenta) se ignora sin avisar (D-91).

## Aplicar un pago aprobado

Dentro de una sola transacción:

1. Bloquear la fila de la orden.
2. Si la orden ya está `paid` con ese mismo pago, terminar. No hay nada que hacer.
3. Comprobar que el monto y la moneda del pago coinciden con la orden.
4. Marcar la orden `paid` con el identificador del pago y la fecha.
5. Si tenía reserva, marcarla consumida.
6. Aplicar el efecto según el tipo de orden.
7. Escribir en `audit_log`.

Después de confirmar la transacción, y sin que un fallo acá deshaga lo anterior:

- Mandar el email de confirmación.
- Generar la imagen para compartir.
- Invalidar la caché de las páginas donde aparece el aviso.
- Enviar el evento de compra a PostHog y a Meta.
- Disparar las alertas de búsqueda que coincidan.

## Casos que no son el camino feliz

| Caso | Qué pasa |
|---|---|
| El mismo aviso de pago llega dos veces | El segundo choca con la clave única de `payment_events` y no hace nada |
| Dos avisos distintos por el mismo pago | El segundo encuentra la orden ya `paid` con ese pago y no hace nada |
| El dueño cierra la pestaña después de pagar | El aviso de pago activa la publicación igual. Si el aviso de pago se pierde, lo recupera la conciliación |
| El aviso de pago nunca llega | La conciliación consulta las órdenes pendientes cada 10 minutos |
| Pago aprobado sobre una orden `expired` o `cancelled` | Se aplica igual. Si usaba cupo fundador, vale la regla de pago tardío |
| Monto del pago distinto al de la orden | No se aplica. Se registra y se avisa a admin con `admin_payment_issue` |
| Segundo pago aprobado para una orden ya pagada | No se aplica. Se avisa a admin para que lo devuelva |
| Pago aprobado de una orden `publication` cuando el aviso ya se publicó con otra orden | Pasa cuando el dueño paga un link viejo y uno nuevo. La segunda orden queda `paid`, no cambia la vigencia y se avisa a admin para que la devuelva como `duplicate` |
| Pago aprobado y el aviso fue rechazado mientras tanto | La orden queda `paid`, el aviso no se publica y se avisa a admin para devolver |
| Pago aprobado de una cuenta suspendida (con un link de pago que ya tenía abierto) | La orden queda `paid`, el aviso no cambia (ni se publica, ni se renueva, ni se destaca) y se avisa a admin para devolver (`paid_account_suspended`, D-121). Su devolución tampoco toca el aviso |
| Mercado Pago no responde al crear el link | Error visible con reintento. No queda reserva colgada |
| El dueño toca "Pagar" dos veces | La segunda vez reutiliza la reserva y reemplaza la orden pendiente |

## Conciliación

`reconcile-orders` corre cada 10 minutos:

1. Toma las órdenes `pending` creadas hace más de 5 minutos.
2. Para cada una, busca en Mercado Pago pagos con esa referencia externa.
3. Si encuentra uno aprobado, lo aplica con la misma función que usa el aviso de pago.
4. Si el link venció y no hay pago, pasa la orden a `expired`.

Como usa la misma función, da igual quién llegue primero: el aviso de pago o la conciliación.

## Página de resultado

`/pago/resultado` lee el estado de la orden en la base y lo muestra:

| Estado de la orden | Qué ve el dueño |
|---|---|
| `paid` | "Tu aviso ya está publicado", con enlace a la ficha y botón para compartir |
| `pending` | "Estamos confirmando tu pago". La página vuelve a consultar sola durante un minuto |
| `expired` o `cancelled` | "El pago no se completó", con botón para volver a intentar |

Esta página no cambia ningún estado. Los parámetros con los que vuelve Mercado Pago solo eligen el texto: si dicen que el pago se rechazó, la página dice "El pago no se aprobó" y ofrece reintentar con el mismo link mientras no venza (D-86).

## Devoluciones

Las devoluciones se hacen a mano desde el panel de Mercado Pago. El sistema no tiene un botón que devuelva plata.

| Motivo | `refund_reason` | Monto |
|---|---|---|
| Arrepentimiento dentro de los 10 días | `withdrawal` | Total |
| Baja por un motivo que no es culpa del dueño | `not_attributable` | Proporcional a la vigencia no usada |
| Pago duplicado o que no se pudo aplicar | `duplicate` | Total |

Cuando Mercado Pago informa la devolución:

- La orden pasa a `refunded`, con monto y motivo. El motivo lo completa admin.
- En una devolución total de una publicación o una renovación, el aviso termina su vigencia en ese momento. En la de un destacado, termina el destacado. Una devolución parcial no cambia la vigencia (D-83).
- Si la orden usaba cupo fundador, deja de contar como cupo usado, y la persona puede volver a usar uno (D-82).
- Un contracargo se trata como una devolución total y además se avisa a admin.
- Se registra en `audit_log`.

Una baja por incumplimiento del dueño no genera devolución.

## Facturación

El panel admin (P-77) lista las órdenes con fecha, monto, tipo y pagador, con un filtro de pagadas sin facturar. Cada orden se marca como facturada con su número de comprobante.

La planilla para facturar se descarga por `POST` con un rango de fechas de pago (un año como máximo) y trae fecha de pago, orden, tipo, monto, si fue fundador, estado, nombre, apellido y DNI del pagador, email, aviso, comprobante y devolución. El nombre y el DNI salen de la declaración de la orden; una orden sin declaración (renovación, destacado) usa los del perfil. Va separada por `;`, con marca BOM para que Excel tome los acentos y con las celdas que empiezan con `=`, `+`, `-` o `@` protegidas. Cada descarga queda en `audit_log` como `orders_exported` (D-128).

## Pagos con problemas

Cada pago que no se pudo aplicar solo queda una vez en `audit_log` como `payment_issue` y le llega a admin por email. El tablero y P-77 muestran los que siguen abiertos; admin los resuelve (por lo general devolviendo en Mercado Pago) y los marca como resueltos contando qué hizo (`payment_issue_resolved`).

## Arrepentimiento desde admin

Admin asocia el pedido a la orden cobrada (P-78 sugiere las que coinciden por código de aviso, número de pago o email) y decide. Aprobar exige la orden asociada y le anota el motivo `withdrawal`. La persona recibe `withdrawal_resolved`. La devolución la hace admin en Mercado Pago; cuando Mercado Pago la informa, la orden pasa a `refunded` y el pedido se ve como "Devuelto" (D-130).

## Precios desde admin

P-74 carga el precio de lista y fundador de cada plan, por defecto y por localidad, los días de Destacado incluidos y los paquetes. Cada cambio pide confirmación, queda en `audit_log` con el antes y el después, y no toca las órdenes ya creadas (el monto vive en la orden, D-92, D-134). Un aviso dado de baja por admin deja de ofrecer su link de pago, sin cancelar la orden (D-125).

## API de Mercado Pago

Confirmado el 29/11/2026 contra la documentación oficial de Mercado Pago Argentina (referencia de la API de Checkout Pro, páginas de configuración de la preferencia y de notificaciones) y contra el código del SDK oficial de Node (`mercadopago/sdk-nodejs`: validador de firmas de avisos y tipos de preferencia y de pago).

| Tema | Lo confirmado | Dónde se usa |
|---|---|---|
| Crear el link | `POST https://api.mercadopago.com/checkout/preferences` con `Authorization: Bearer <access token>`. Campos: `items[]` (`id`, `title`, `quantity`, `currency_id`, `unit_price`), `external_reference`, `notification_url`, `back_urls` (`success`, `failure`, `pending`), `auto_return` (`approved`), `binary_mode`, `payment_methods.excluded_payment_types` (lista de `{ "id": … }`), `expires`, `expiration_date_from` y `expiration_date_to` (ISO 8601 con desfase horario). La respuesta trae `id`, `init_point` y `sandbox_init_point` | `buildPreferenceBody` |
| Modo binario | Con `binary_mode: true` el pago solo puede quedar aprobado o rechazado; los pendientes o en proceso se rechazan solos | Preferencia |
| Medios excluidos | `ticket` (efectivo: Rapipago, Pago Fácil) y `atm` (cajeros). "Dinero en cuenta" no se puede excluir. La lista completa de tipos sale de `GET /v1/payment_methods` con las credenciales: **confirmar en la prueba real** que no quede ningún medio que no se acredite al instante | `EXCLUDED_PAYMENT_TYPES` |
| Avisos de pago | `POST` a la `notification_url` con cuerpo JSON (`id`, `live_mode`, `type`, `date_created`, `api_version`, `action`, `data.id`); la dirección trae `data.id` y `type`. Hay que responder 200 o 201 en menos de 22 segundos; si no, Mercado Pago reintenta cada 15 minutos | `handleMercadoPagoWebhook` |
| Firma | Cabecera `x-signature` con `ts=…,v1=…` (partes separadas por coma; clave y valor, por `=`). `v1` es un HMAC-SHA256 en hexadecimal, con la clave secreta de los avisos de la aplicación ("Tus integraciones"), sobre `id:<data.id de la dirección>;request-id:<x-request-id>;ts:<ts>;`. Las partes que faltan se omiten. Se compara en tiempo constante. La tolerancia de tiempo es opcional y no se usa (D-93) | `verifyMercadoPagoSignature` |
| Consultar un pago | `GET /v1/payments/{id}`: `status`, `status_detail`, `external_reference`, `transaction_amount` (puede traer decimales), `currency_id`, `date_approved`, `transaction_amount_refunded` | `parsePayment` |
| Buscar pagos | `GET /v1/payments/search?external_reference=…` (también `sort` y `criteria`). La respuesta trae `results` y `paging`. Busca en los últimos 12 meses | `searchPayments` |
| Estados | Aprobado (`approved`), rechazado (`rejected`), cancelado (`cancelled`), pendiente (`pending`, `in_process`). Sobre `refunded`, `charged_back` y cómo se ve una devolución parcial en la API de pagos, la documentación leída no es clara: el sistema trata como devolución cualquier `refunded`, `charged_back` o `transaction_amount_refunded` mayor que cero. **Confirmar en la prueba real** | `applyPayment`, `applyRefund` |
| Pruebas | Cuentas de prueba desde "Tus integraciones". Con tarjetas de prueba, el nombre del titular elige el resultado: `APRO` aprobado, `OTHE` rechazado | Prueba real de punta a punta |

Pendiente de confirmar cuando estén las credenciales de prueba:

- Si los avisos que llegan a la `notification_url` de una preferencia vienen firmados igual que los configurados en "Tus integraciones". Si no, hay que configurar la dirección de avisos en el panel.
- Qué URL de checkout corresponde a las credenciales de prueba (`init_point` o `sandbox_init_point`). Hoy se usa `init_point`.
- Los estados de una devolución total, parcial y de un contracargo.
- Que la exclusión de medios deje solo tarjeta y dinero en cuenta.

## Mercado Pago simulado

Mientras no estén `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_SECRET`, fuera de producción el sistema usa un Mercado Pago simulado (D-89, `provider-fake.ts`):

- El link de pago lleva a `/dev/mercadopago/checkout`, donde se puede pagar con tarjeta aprobada, con tarjeta rechazada, con otro monto o sin que llegue el aviso de pago.
- Cada pago manda un aviso **firmado** a `/api/webhooks/mercadopago`, así la ruta real se ejercita completa, y después vuelve a `/pago/resultado`.
- `/dev/mercadopago/pagos` simula las devoluciones (total, parcial y contracargo) y corre a mano la conciliación y el vencimiento.

En producción sin credenciales no se puede cobrar: falla con un error claro.

## Pruebas obligatorias

Ninguna parte de M3 se da por terminada sin estas pruebas en verde:

1. Dos pedidos de pago simultáneos por el último cupo fundador: uno solo obtiene la reserva.
2. Una reserva vencida libera el cupo sin que corra ninguna tarea.
3. El mismo aviso de pago procesado dos veces activa el aviso una sola vez.
4. Un aviso de pago con firma inválida no cambia nada.
5. Un pago aprobado sin aviso de pago se aplica por conciliación.
6. Un pago aprobado con monto distinto no activa el aviso y avisa a admin.
7. Un pago fundador aprobado después de vencida la reserva publica el aviso.
8. Un cambio de precio en admin no modifica una orden ya creada.
9. Una renovación de un aviso vigente suma días; la de uno vencido cuenta desde el pago.
10. Una devolución total informada por Mercado Pago termina la vigencia y libera el cupo.
11. Un dueño que ya usó un cupo fundador en una localidad no ve precio fundador en un segundo aviso ahí.
12. El recorrido completo en el entorno de prueba de Mercado Pago, con tarjeta aprobada y con tarjeta rechazada.
