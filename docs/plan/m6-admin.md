# M6 · Admin

## Objetivo

Que Lazar opere el sitio sin tocar código ni la base: moderar, abrir ciudades, cambiar precios, atender devoluciones y ver cómo va el negocio.

## Depende de

M2, M3 y M4, que generan los casos a moderar y los datos del tablero.

## Alcance

- Cola de revisión y resolución de casos.
- Localidades, barrios y cupos.
- Planes, precios y paquetes.
- Buscador de avisos y de usuarios, suspensiones y bloqueos.
- Órdenes, facturación manual y arrepentimientos.
- Configuración editable.
- Tablero.

## Fuera de alcance

- Devolver plata desde admin. Las devoluciones se hacen en el panel de Mercado Pago.
- Varios niveles de permisos. Hay un solo rol `admin`.
- Reportes avanzados. Para análisis de embudos se usa PostHog.

## Pantallas

P-70 Tablero, P-71 Cola de revisión, P-72 Detalle de un caso, P-73 Localidades y barrios, P-74 Planes y precios, P-75 Avisos, P-76 Usuarios y bloqueos, P-77 Órdenes y facturación, P-78 Arrepentimientos, P-79 Configuración.

## Tareas

1. **Acceso.** Toda ruta y toda acción de `/admin` comprueba el rol en el servidor.
2. **Cola.** P-71 con los tres orígenes, ordenada por antigüedad, y marca de los casos que superan `review_target_hours`.
3. **Detalle de caso.** P-72 con el aviso, los controles o reportes, los otros avisos del dueño y sus datos.
4. **Aprobar.** Antes de pagar: pasa a `pending_payment`, extiende la reserva `review_hold` a `founder_post_approval_hours` y manda `review_approved`. Aviso ya publicado: vuelve a `active` y suma a la vigencia el tiempo oculto.
5. **Rechazar.** Con motivo y nota, email `listing_rejected`. Opción de suspender la cuenta y bloquear teléfono y DNI en el mismo paso.
6. **DNI.** Oculto por defecto. Verlo exige una acción explícita y queda en `audit_log`.
7. **Localidades.** P-73: crear, activar y desactivar. Editar el cupo fundador viendo usados y reservados.
8. **Barrios.** Crear y editar, ubicando el centro en el mapa. Rechazar nombres que coincidan con un tipo de propiedad.
9. **Precios.** P-74: precio de lista y fundador por plan, por defecto y por localidad. Días de Destacado incluidos. Paquetes de días destacados. Todo cambio pide confirmación.
10. **Avisos.** P-75: buscar por código, dueño, localidad y estado. Historial de estados. Pausar y dar de baja.
11. **Usuarios.** P-76: buscar, ver avisos y contactos recientes, suspender y reactivar. Lista de identidades bloqueadas.
12. **Órdenes.** P-77: listado con filtros, exportación, marcar como facturada con número de comprobante y anotar el motivo de una devolución.
13. **Arrepentimientos.** P-78: asociar el pedido a una orden, aprobar o rechazar, y email `withdrawal_resolved`.
14. **Configuración.** P-79: cada valor de `app_settings` con su explicación, validación del tipo de dato y registro de cambios.
15. **Tablero.** P-70 con avisos activos y cupos por localidad, ingresos, contactos, casos en cola y pagos con problemas.
16. **Aviso de demora.** Tarea `review-sla` que avisa por email de casos que superan `review_target_hours`.
17. **Registro.** Toda acción de admin queda en `audit_log`.

## Archivos principales

| Ruta | Para qué |
|---|---|
| `src/modules/moderation/queue.ts` | Cola y detalle de casos |
| `src/modules/moderation/decisions.ts` | Aprobar, rechazar, suspender y bloquear |
| `src/modules/geo/admin.ts` | Alta y edición de localidades y barrios |
| `src/modules/payments/{prices-admin,orders-admin,export,withdrawal-admin}.ts` | Precios, órdenes, facturación y arrepentimientos |
| `src/modules/settings/admin.ts` | Edición y validación de la configuración |
| `src/modules/moderation/dashboard.ts` | Números del tablero |
| `src/modules/auth/guards.ts` | Comprobación de rol |
| `src/app/admin/` | P-70 a P-79 |
| `src/app/api/cron/review-sla/route.ts` | Tarea programada |
| `src/components/admin/` | Tablas, filtros, detalle de caso y selector de punto en el mapa |
| `src/emails/` | `review_approved`, `listing_rejected`, `withdrawal_resolved` |

## Criterios de aceptación

1. Un usuario sin rol `admin` no puede abrir ninguna pantalla ni ejecutar ninguna acción de admin, aunque conozca la dirección.
2. Aprobar un aviso en revisión antes de pagar le manda el email al dueño y le deja pagar, a precio fundador si tenía reserva.
3. Rechazar un aviso antes de pagar no genera ningún cobro y libera su reserva.
4. Descartar los reportes de un aviso lo devuelve al catálogo con la vigencia extendida por el tiempo que estuvo oculto.
5. Dar de baja por inmobiliaria con la opción completa suspende la cuenta y bloquea teléfono y DNI. Un intento de publicar con ese teléfono desde otra cuenta va a revisión.
6. **Abrir una ciudad nueva sin tocar código:** crear la localidad, sus barrios, su cupo y sus precios, activarla, publicar un aviso ahí y verlo en su página.
7. Cambiar un precio afecta a las órdenes nuevas y no a las ya creadas.
8. Cambiar el máximo de avisos por dueño en la configuración cambia el comportamiento del control sin desplegar.
9. La exportación de órdenes incluye fecha, monto, tipo, nombre, apellido y DNI del pagador.
10. Ver un DNI deja una entrada en `audit_log` con quién y cuándo.
11. Los números del tablero coinciden con consultas directas a la base.

## Riesgos

- **Acciones de admin sin comprobación en el servidor.** Ocultar un botón no protege nada. Cada acción comprueba el rol por su cuenta.
- **Configuración con valores inválidos.** Un cero en un límite puede bloquear todo el sitio. Cada valor se valida contra un rango razonable antes de guardarse.
- **Carga de moderación.** Si la cola crece, el tablero lo muestra. La respuesta es ajustar los controles, no sumar pantallas.
