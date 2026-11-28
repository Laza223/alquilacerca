# Pagos

Última actualización: 28/11/2026

Define cómo se cobra, cómo se reserva el cupo fundador y qué pasa cuando algo sale distinto de lo esperado. Las tablas son las de [datos](datos.md).

Los nombres exactos de los campos de Mercado Pago y el formato de la firma de sus avisos se confirman contra su documentación oficial al implementar. Este documento fija el comportamiento, no la letra de la API.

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
3. Si no, contar los cupos usados. Si hay lugar y el dueño cumple las condiciones, crear una reserva `checkout` que vence en 30 minutos.
4. Si no hay lugar, la orden se crea a precio de lista y la pantalla se lo informa al dueño antes de mandarlo a pagar.
5. Crear la orden con `is_founder` y el monto que corresponda.
6. Liberar el bloqueo al terminar la transacción.

El link de pago de Mercado Pago se crea con el mismo vencimiento que la reserva. Pasado ese momento ya no se puede iniciar el pago.

### Reserva durante una revisión

Si un aviso entra en revisión antes de pagar y en ese momento quedaban cupos, se crea una reserva `review_hold` que vence a los 7 días. Ese plazo es un tope por si la revisión se demora. Mientras dura la revisión, ese cupo no se le vende a otro. Cuando admin aprueba, la reserva pasa a vencer 48 horas después de la aprobación. Si admin rechaza, la reserva se libera.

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
   - Vencimiento igual al de la reserva o, si no hay reserva, 30 minutos.
6. Guardar el identificador del link en la orden y redirigir al dueño.

Si Mercado Pago falla en el paso 5, la orden se cancela, la reserva se libera y el dueño ve un error con opción de reintentar.

## Recibir un aviso de pago

`/api/webhooks/mercadopago` hace lo mínimo y siempre en este orden:

1. **Verificar la firma.** Sin firma válida, responder con error y no hacer nada más.
2. **Guardar el aviso** en `payment_events`. Si su clave ya existe, responder que está todo bien y terminar: ya se procesó.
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

Esta página no cambia ningún estado.

## Devoluciones

Las devoluciones se hacen a mano desde el panel de Mercado Pago. El sistema no tiene un botón que devuelva plata.

| Motivo | `refund_reason` | Monto |
|---|---|---|
| Arrepentimiento dentro de los 10 días | `withdrawal` | Total |
| Baja por un motivo que no es culpa del dueño | `not_attributable` | Proporcional a la vigencia no usada |
| Pago duplicado o que no se pudo aplicar | `duplicate` | Total |

Cuando Mercado Pago informa la devolución:

- La orden pasa a `refunded`, con monto y motivo. El motivo lo completa admin.
- En una devolución total, el aviso termina su vigencia en ese momento.
- Si la orden usaba cupo fundador, deja de contar como cupo usado.
- Se registra en `audit_log`.

Una baja por incumplimiento del dueño no genera devolución.

## Facturación

El panel admin lista las órdenes `paid` con fecha, monto, tipo, y nombre, apellido y DNI del pagador. Se puede exportar y marcar cada orden como facturada con su número de comprobante.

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
