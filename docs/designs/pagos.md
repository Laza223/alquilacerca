# Pagos

Última actualización: 08/12/2026

Define cómo se cobra, cómo se reserva el cupo fundador y qué pasa cuando algo sale distinto de lo esperado. Las tablas son las de [datos](datos.md).

Este documento fija el comportamiento. Se cobra con Checkout Pro sobre la API de Orders (D-140); lo que se confirmó de la API está en la sección "API de Mercado Pago". El código vive en `src/modules/payments/` y la única pieza que le habla a Mercado Pago es `mercadopago.ts`.

Hay dos "órdenes": la nuestra (tabla `orders`, un intento de cobro) y la de Mercado Pago (`ORD…`, guardada en `orders.mp_order_id`). Dentro de la orden de Mercado Pago hay un pago (`PAY…`) por cada vez que alguien intentó cobrarla.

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

Renovar y destacar se piden desde el panel del dueño (P-52 y P-53) y usan el mismo `createOrder`:

- La renovación se ofrece a precio de lista, con la fecha de vencimiento que deja cada plan. La fecha sale de `renewedExpiry`, la misma función que aplica el pago.
- El destacado solo ofrece los paquetes que terminan antes de que venza el aviso (`featuredFits`). `createOrder` aplica la misma regla y rechaza el resto con `exceeds_validity`. Un aviso pausado o vencido no se destaca: `createOrder` lo frena con `listing_not_active` y la pantalla le pide reanudarlo o renovarlo primero (D-112). La fecha mostrada sale de `extendedFeatured`.
- `/pago/resultado` distingue el tipo de orden: textos, "Ir a mi aviso" y "Volver a intentar" vuelven al panel en vez de a `/publicar/plan`.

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

La pantalla de planes y la página de inicio de publicación muestran cuántos lugares con descuento quedan ("Quedan N lugares", D-153), donde N es el límite menos los usados. El número incluye las reservas vivas, así que puede subir si alguien abandona un pago.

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
5. Crear la orden en Mercado Pago, que devuelve el link de pago, con:
   - El identificador de la orden como referencia externa y como clave de idempotencia.
   - Un solo ítem con el nombre del plan y el monto.
   - Las direcciones de retorno, todas hacia `/pago/resultado`.
   - Solo medios de acreditación al instante: tarjeta de crédito, tarjeta de débito y dinero en cuenta. Quedan excluidos el efectivo y los cajeros.
   - Modo binario: el pago se aprueba o se rechaza en el momento, sin quedar "en revisión".
   - Reintentos permitidos: después de un rechazo se puede probar de nuevo con el mismo link (D-142).
   - Vencimiento a los `founder_checkout_minutes` minutos, haya o no reserva.
6. Guardar en la orden el identificador de la orden de Mercado Pago y el link, y redirigir al dueño.

La dirección a la que Mercado Pago manda los avisos no se puede indicar por cobro: se carga una sola vez en el panel de la aplicación.

Si Mercado Pago falla en el paso 5, la orden se cancela, la reserva se libera y el dueño ve un error con opción de reintentar.

## Recibir un aviso de pago

`/api/webhooks/mercadopago` hace lo mínimo y siempre en este orden:

1. **Verificar la firma.** Sin firma válida, responder 401 y no hacer nada más: el aviso no se guarda (D-80).
2. **Guardar el aviso** en `payment_events` con su clave (D-143). Si esa clave ya existe y ya se procesó, responder que está todo bien y terminar. Si existe pero no se terminó de procesar (un intento anterior falló), seguir: es el reintento.
3. **Consultar la orden** de Mercado Pago que nombra el aviso. Lo que diga esa consulta es lo que vale.
4. **Aplicar cada pago** que tenga adentro, según su estado (tabla siguiente). La orden nuestra se encuentra por la referencia externa.
5. **Responder** que se recibió. Si algo falla entre los pasos 3 y 4, responder con error para que Mercado Pago reintente.

Solo se procesan avisos de órdenes (`type=order`). El resto se responde bien y se ignora.

| Estado del pago | Qué hace el sistema |
|---|---|
| Acreditado (`processed` / `accredited`) | Aplica el pago (sección siguiente) |
| Rechazado o cancelado (`failed`, `canceled`, `expired`) | Deja la orden `pending`. El dueño puede reintentar con el mismo link mientras no venza |
| Devuelto o con contracargo | Pasa la orden a `refunded` y saca la vigencia que compró esa orden (ver devoluciones) |
| Pendiente, en proceso o un estado que no conocemos | No debería ocurrir con modo binario. No activa nada, se registra y se avisa a admin (D-145) |
| La orden no tiene pagos (recién creada o vencida sin intentos) | Nada |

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

- Mandar el email de confirmación según el efecto aplicado: `listing_published`, `listing_renewed` o `featured_activated`, uno por orden. Si el pago quedó como caso para admin, ningún email (D-111).
- Generar la imagen para compartir.
- Invalidar la caché de las páginas donde aparece el aviso.
- Enviar el evento de compra a PostHog y a Meta.
- Disparar las alertas de búsqueda que coincidan.

## Casos que no son el camino feliz

| Caso | Qué pasa |
|---|---|
| El mismo aviso de pago llega dos veces | El segundo choca con la clave única de `payment_events` y no hace nada |
| Un intento rechazado y después otro aprobado en la misma orden de Mercado Pago | El rechazado no hace nada; el aprobado activa, y su `PAY…` queda en `mp_payment_id` |
| Pago repartido en dos medios | Cada parte llega con un monto distinto al de la orden: no se aplica y se avisa a admin. **Confirmar en la prueba real** si Mercado Pago lo ofrece |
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
2. Para cada una, consulta su orden en Mercado Pago (`mp_order_id`). Una orden sin ese dato no se consulta: el link nunca llegó al dueño.
3. Pasa cada pago por la misma función que usa el aviso de pago: aplica el aprobado y avisa a admin si alguno quedó en un estado raro.
4. Si el link venció y no hay pago, pasa la orden a `expired`.

Como usa la misma función, da igual quién llegue primero: el aviso de pago o la conciliación.

Si la consulta falla, la orden no vence: queda `pending` y pasa al final de la fila, para no tapar a las demás. Si además la orden sigue pendiente y el link venció hace más de una hora, se avisa a admin una vez por orden: puede haber plata cobrada sin aplicar (D-147). Una orden de Mercado Pago que dice haberse cobrado y no trae ni el pago ni un intento que mirar cuenta como consulta fallida, no como "nadie pagó".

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
- En una devolución total de una publicación, el aviso termina su vigencia en ese momento (D-83).
- En la de una renovación se sacan solo los días que compró esa orden, y los de destacado que traía el plan; si la vigencia que queda ya pasó, el aviso vence. En la de un destacado se sacan solo los días del paquete (D-118). Las cuentas están en `refundedRenewal` y `refundedFeatured` (`order-state.ts`).
- Una devolución parcial no cambia la vigencia (D-83). Si llega dos veces, la segunda no hace nada.
- Si la orden usaba cupo fundador, deja de contar como cupo usado, y la persona puede volver a usar uno (D-82).
- Un contracargo se trata como una devolución total y además se avisa a admin.
- Se registra en `audit_log`.
- Si la orden tiene dos pagos, cada uno manda por su estado: devolver el duplicado no toca el que activó el aviso (D-145).
- Si Mercado Pago dice que hubo una devolución parcial pero no informa el monto, no se cambia nada y se avisa a admin.

Las devoluciones y los contracargos solo se detectan por el aviso: la conciliación mira órdenes `pending`.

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

Checkout Pro sobre la API de Orders. Confirmado el 08/12/2026 contra la documentación oficial de Mercado Pago Argentina y, donde dice **probado**, contra la API con credenciales de un usuario de prueba. Ningún pago se hizo todavía: todo lo que depende de un cobro está pendiente.

| Tema | Lo confirmado | Dónde se usa |
|---|---|---|
| Crear la orden (probado) | `POST https://api.mercadopago.com/v1/orders` con `Authorization: Bearer <access token>` y `X-Idempotency-Key` (obligatoria). Campos: `type: "online"`, `processing_mode: "manual"`, `capture_mode`, `total_amount` (texto, "1234.00"), `external_reference` (hasta 64 caracteres), `expiration_time`, `items[]` (`title`, `quantity`, `unit_price`), `config.online` (`success_url`, `failure_url`, `pending_url`, `auto_return`, `retries.allowed`), `config.payment_method.not_allowed_types`. Responde 201 con `id` (`ORD…`) y `checkout_url` | `buildOrderBody` |
| Idempotencia (probado) | Repetir la clave con el mismo cuerpo devuelve la misma orden; con otro cuerpo, 409 `idempotency_key_already_used` | La clave es el `id` de nuestra orden, y se pide una sola vez |
| Ítem (probado) | `items[].external_code` admite 30 caracteres: no entra nuestro identificador y no se manda | |
| Modo binario | `capture_mode: "automatic"`: lo pendiente o en proceso se rechaza solo | Orden |
| Reintentos (probado) | `config.online.retries.allowed` viene en `false`. Con `true` quedan hasta 20 intentos | D-142 |
| Vencimiento (probado) | `expiration_time` es una duración ISO 8601 (`PT1800S`) que se cuenta desde que Mercado Pago crea la orden. Con cero crea una orden ya vencida sin dar error. Vencida, entrar o recargar el link muestra que ya no está disponible. La orden sigue `created` unos minutos y después pasa a `canceled` / `expired` | `toExpirationDuration` |
| Medios excluidos (probado) | `not_allowed_types: ["ticket", "atm"]`: el checkout ofreció solo tarjetas. La cuenta no lista ningún medio de tipo `atm` | `EXCLUDED_PAYMENT_TYPES` |
| Resumen de la tarjeta (documentado, falta verlo en un resumen real) | `config.statement_descriptor`: el texto que lee el comprador en su resumen. No cambia el nombre del checkout ni de los emails, que sale de la cuenta que cobra | `STATEMENT_DESCRIPTOR` |
| Avisos | Evento "Order (Mercado Pago)" del panel. La dirección trae `data.id` (`ORD…`) y `type=order`. Hay que responder 200 o 201 en menos de 22 segundos; si no, reintenta cada 15 minutos | `handleMercadoPagoWebhook` |
| Dirección de avisos por orden (probado) | No existe: `notification_url` se rechaza con `unsupported_properties` | Se carga en el panel |
| Firma | Cabecera `x-signature` con `ts=…,v1=…`. `v1` es un HMAC-SHA256 en hexadecimal, con la clave secreta de los avisos, sobre `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`, omitiendo lo que falte. Sobre un id con letras, la documentación y el validador oficial de Node no coinciden en pasarlo a minúsculas: se aceptan las dos formas (D-144) | `verifyMercadoPagoSignature` |
| Consultar (probado sin pagos) | `GET /v1/orders/{id}`: `status`, `status_detail`, `external_reference`, `currency`, `last_updated_date` y, cuando hubo intentos, `transactions.payments[]` (`id`, `status`, `status_detail`, `amount`, `paid_amount`), `transactions.refunds[]` (`transaction_id`, `amount`, `status`) y `transactions.chargebacks[]` (`transaction_id`). Una orden que no existe responde 404 o 400 `invalid_path_param` | `parseOrder` |
| Estados | Pago: `processed` (`accredited`, `partially_refunded`), `failed`, `canceled`, `expired`, `refunded`, `charged_back`, `processing`, `action_required` | `parseOrder` |
| Fecha de aprobación | La orden no la informa. Se usa `last_updated_date` mientras está recién acreditada (D-146) | `parseOrder` |
| Vuelta al sitio | Agrega `status` y `collection_status` (`approved`, `rejected`, `pending`, `in_process`), entre otros | `/pago/resultado` |
| Pruebas | Credenciales de prueba, ventana de incógnito sin cuenta de Mercado Pago. El nombre del titular elige el resultado: `APRO` aprobado, `OTHE` rechazado | Prueba real de punta a punta |

Pendiente de confirmar en la prueba real (lista completa en [M3](../plan/m3-pagos.md#prueba-real-criterio-12)):

- Que lleguen avisos `type=order` y con qué firma. La tabla general de avisos de la documentación todavía lista a Checkout Pro bajo `payment`.
- Los estados reales de un rechazo, una devolución total, una parcial y un contracargo.
- Qué queda en la orden cuando un contracargo se resuelve a favor del vendedor. Hoy cualquier contracargo en la lista baja el aviso, como antes.
- Con qué mayúsculas llega `data.id`: se consulta tal como llega.
- Que una pestaña abierta antes del vencimiento no deje pagar después.
- La fecha de aprobación contra la del panel.

## Mercado Pago simulado

Mientras no estén `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_SECRET`, fuera de producción el sistema usa un Mercado Pago simulado (D-89, `provider-fake.ts`):

- Imita la API de Orders: guarda órdenes con la forma de las de Mercado Pago y las lee con el mismo traductor que el real.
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
