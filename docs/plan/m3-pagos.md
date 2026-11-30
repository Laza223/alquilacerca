# M3 · Pagos

## Objetivo

Que un dueño elija un plan, pague con Mercado Pago y su aviso quede publicado. Es el milestone donde un error cuesta plata: no se da por terminado sin las pruebas obligatorias.

El comportamiento está definido en [pagos](../designs/pagos.md). Este documento dice cómo se construye.

## Depende de

M2. Lazar aporta una cuenta de Mercado Pago con credenciales de prueba, y los precios de lista y fundador de cada plan.

## Alcance

- Planes, precios por localidad y cupo fundador.
- Declaración jurada.
- Órdenes y link de pago.
- Aviso de pago, aplicación del pago y conciliación.
- Página de resultado.
- Vencimiento de avisos.
- Formulario de arrepentimiento y detección de devoluciones.

## Fuera de alcance

- Renovar y destacar desde el panel (M5). La lógica de los tres tipos de orden se construye acá; las pantallas de renovar y destacar, en M5.
- Pantallas de admin para precios, órdenes y arrepentimientos (M6). En M3 los precios se cargan con el comando de datos iniciales.
- Eventos de compra hacia Meta (M7). Queda el punto de enganche.

## Pantallas

P-30 Plan y pago, P-31 Resultado del pago, P-09 Arrepentimiento.

## Tareas

1. **Tablas.** `plans`, `plan_prices`, `featured_packs`, `orders`, `founder_reservations`, `payment_events`, `declarations` y `withdrawal_requests`, con sus índices únicos.
2. **Datos iniciales.** Planes `m1`, `m2` y `m3`, y paquetes de 5, 10 y 15 días. Precios según lo que defina Lazar.
3. **Precio.** Función que, para un aviso y un plan, devuelve precio de lista, precio a cobrar y si aplica cupo fundador.
4. **Cupo fundador.** Conteo de cupos usados, reserva dentro de una transacción con bloqueo de la localidad, reutilización de la reserva viva y reserva `review_hold`.
5. **Contador público.** Cupos disponibles para P-20 y P-30, con el mensaje de "últimos cupos reservados".
6. **Declaración.** Guardar la aceptación con versión del texto, nombre, apellido y DNI.
7. **Orden y link de pago.** Crear la orden con el precio congelado y el link de Mercado Pago, con medios al instante, modo binario y vencimiento. Cancelar la orden pendiente anterior del mismo aviso.
8. **Verificar con la documentación.** Antes de escribir la integración, confirmar en la documentación oficial de Mercado Pago los nombres de los campos, el formato de la firma de los avisos y los estados de pago. Anotar lo confirmado en [pagos](../designs/pagos.md).
9. **Aviso de pago.** Ruta que verifica la firma, guarda el aviso, consulta el pago y lo aplica.
10. **Aplicar pago.** Una sola función, usada por el aviso de pago y por la conciliación. Cubre los tres tipos de orden y todos los casos de la tabla "Casos que no son el camino feliz".
11. **Efectos posteriores.** Email `listing_published`, invalidación de caché y punto de enganche para imagen, medición y alertas.
12. **Conciliación.** Tarea `reconcile-orders`.
13. **Vencimiento.** Tarea `expire-listings` con el email `listing_expired`.
14. **Plan y pago.** P-30 con las tres tarjetas, cupo fundador, resumen, declaración y botón de pago, con sus tres estados especiales.
15. **Resultado.** P-31, que consulta el estado de la orden y se actualiza sola.
16. **Devoluciones.** Detectar la devolución informada por Mercado Pago, pasar la orden a `refunded`, terminar la vigencia y liberar el cupo.
17. **Arrepentimiento.** P-09, con Turnstile, código del pedido y emails `withdrawal_received` y `admin_review_needed`.
18. **Avisos a admin.** Email `admin_payment_issue` para todo pago que no se pudo aplicar.
19. **Registro.** Cada cambio de estado de una orden queda en `audit_log`.

## Archivos principales

| Ruta | Para qué |
|---|---|
| `src/db/schema/payments.ts` | Tablas de cobros |
| `src/modules/payments/pricing.ts` | Cálculo de precio |
| `src/modules/payments/founder-quota.ts` | Conteo y reserva de cupos |
| `src/modules/payments/orders.ts` | Crear y cancelar órdenes |
| `src/modules/payments/mercadopago.ts` | Único archivo que habla con Mercado Pago |
| `src/modules/payments/webhook.ts` | Firma y registro del aviso de pago |
| `src/modules/payments/apply-payment.ts` | Aplicar un pago |
| `src/modules/payments/reconcile.ts` | Conciliación |
| `src/modules/payments/refunds.ts` | Devoluciones detectadas |
| `src/modules/payments/declarations.ts` | Declaración jurada |
| `src/modules/payments/withdrawals.ts` | Pedidos de arrepentimiento |
| `src/modules/listings/expiry.ts` | Vencimiento |
| `src/app/api/webhooks/mercadopago/route.ts` | Entrada de avisos de pago |
| `src/app/api/cron/reconcile-orders/route.ts`, `src/app/api/cron/expire-listings/route.ts` | Tareas programadas |
| `src/app/publicar/plan/` | P-30 |
| `src/app/pago/resultado/` | P-31 |
| `src/app/(public)/arrepentimiento/` | P-09 |
| `src/components/publish/plan-card.tsx` | Tarjeta de plan |
| `src/emails/` | `listing_published`, `listing_expired`, `withdrawal_received`, `admin_payment_issue` |
| `tests/unit/payments/`, `tests/integration/payments/` | Pruebas obligatorias |
| `tests/e2e/publish-and-pay.spec.ts` | Recorrido completo con Mercado Pago de prueba |

## Criterios de aceptación

Las doce pruebas obligatorias de [pagos](../designs/pagos.md) en verde:

1. Dos pedidos simultáneos por el último cupo fundador: uno solo obtiene la reserva.
2. Una reserva vencida libera el cupo sin que corra ninguna tarea.
3. El mismo aviso de pago procesado dos veces activa el aviso una sola vez.
4. Un aviso de pago con firma inválida no cambia nada.
5. Un pago aprobado sin aviso de pago se aplica por conciliación.
6. Un pago aprobado con monto distinto no activa el aviso y avisa a admin.
7. Un pago fundador aprobado después de vencida la reserva publica el aviso.
8. Un cambio de precio no modifica una orden ya creada.
9. Renovar un aviso vigente suma días; renovar uno vencido cuenta desde el pago.
10. Una devolución total termina la vigencia y libera el cupo.
11. Quien ya usó un cupo fundador en una localidad no ve precio fundador en un segundo aviso ahí.
12. El recorrido completo en el entorno de prueba, con tarjeta aprobada y con tarjeta rechazada.

Y además:

13. Pagar y cerrar la pestaña publica el aviso igual.
14. El link de pago no ofrece efectivo ni cajeros.
15. El botón de pago no se habilita sin tildar la declaración, y la declaración queda guardada con su versión.
16. El contador de cupos baja con cada reserva y vuelve a subir cuando una reserva vence.
17. Sin precios cargados para una localidad, P-30 no deja pagar y explica por qué.
18. El formulario de arrepentimiento funciona sin sesión, muestra un código y manda los dos emails.
19. Un aviso publicado se ve en su localidad en menos de un minuto desde el pago.

## Estado (29/11/2026)

Construido con Mercado Pago simulado. Cumplidos y con prueba automática: 1 a 11 y 13 a 19 (pruebas de integración contra Postgres real en `tests/integration/payments/` y recorrido a 360 píxeles en `tests/e2e/publish-and-pay.spec.ts`). El 12 corre de punta a punta con Mercado Pago simulado, con tarjeta aprobada y rechazada.

Pendiente:

- **Criterio 12 real:** necesita las credenciales de prueba de Mercado Pago y una vista previa desplegada. Al hacerlo, confirmar lo marcado como pendiente en [pagos](../designs/pagos.md#api-de-mercado-pago).
- **Precios definitivos** y días de destacado incluidos por plan: los define Lazar. Hoy los planes se siembran sin precio y los de prueba solo están en `pnpm db:seed:demo`.
- **Valores de producción** de las claves nuevas de `app_settings` (D-90).
- **Vercel Pro** para la conciliación cada 10 minutos y el vencimiento cada hora.
- **Textos legales:** la declaración jurada y el arrepentimiento usan los borradores de `docs/producto/legal.md`, sin revisión del abogado.
- **Pasan a M5:** las pantallas de renovar y destacar y el email `featured_activated`. El módulo ya cobra y aplica renovaciones y destacados.

## Riesgos

- **Detalles de la API.** Este diseño fija el comportamiento. Los nombres de campos y el formato de la firma se confirman en la tarea 8, antes de programar.
- **Pruebas de simultaneidad.** La prueba del último cupo tiene que correr contra una base real, con dos conexiones a la vez. Una prueba con datos simulados no detecta este error.
- **Entorno de prueba de Mercado Pago.** Sus avisos de pago necesitan una dirección pública: las pruebas de punta a punta corren contra una vista previa desplegada.
