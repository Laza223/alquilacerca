# M5 · Panel del dueño

## Objetivo

Que el dueño vea qué le rindió su aviso y lo administre solo: marcarlo como alquilado, pausarlo, editarlo, renovarlo y destacarlo.

## Depende de

M3, porque renovar y destacar son cobros. Usa los contactos de M4 para las métricas; si M4 no está, el contador de contactos se muestra en cero. M3 ya dejó el cobro listo: `createOrder` acepta `renewal` y `featured`, y `applyPayment` aplica sus efectos (con pruebas). M5 suma las pantallas, la regla de que el paquete entre en la vigencia (`featuredFits`) y los emails `featured_activated` y `listing_renewed`, que salen desde `applyPayment` según el efecto aplicado (D-111). Los precios reales de los paquetes los define Lazar: los datos de prueba traen valores de ejemplo.

## Alcance

- Lista y detalle de avisos del dueño, con métricas.
- Acciones sobre el aviso.
- Edición, con nueva revisión cuando el cambio es sensible.
- Renovación y días destacados.
- Consulta "¿Ya lo alquilaste?" cada 15 días y recordatorio de vencimiento.

## Fuera de alcance

- Mensajes dentro del sitio.
- Estadísticas avanzadas (de dónde vienen las visitas, comparación con otros avisos).

## Pantallas

P-50 Mis avisos, P-51 Detalle de un aviso, P-52 Renovar, P-53 Destacar, P-54 Confirmar "Ya lo alquilé", P-55 Enlace de un toque.

## Tareas

1. **Mis avisos.** P-50 con estado en palabras simples, días que quedan, visitas y contactos. "Ya lo alquilé" como acción más visible.
2. **Detalle.** P-51 con vigencia, visitas por día, contactos y estado del destacado.
3. **Acciones de estado.** Pausar, reanudar, "Ya lo alquilé", volver a publicar y eliminar, cada una validada contra las transiciones permitidas.
4. **Confirmación.** P-54 antes de marcar como alquilado.
5. **Edición.** Abrir el quiz con los datos del aviso. Cambios libres se guardan al momento. Cambiar localidad, tipo, todas las fotos o mover el pin lejos manda el aviso a `pending_review` con `review_origin = edit`.
6. **Renovar.** P-52 crea una orden `renewal` y lleva a Mercado Pago. Muestra la nueva fecha de vencimiento de cada plan.
7. **Destacar.** P-53 crea una orden `featured`. Solo ofrece paquetes que entran en la vigencia que queda.
8. **Consulta de alquiler.** Tarea `rented-checkin` cada 15 días que llama a `sendRentedCheckin` (`src/modules/listings/checkin.ts`, hecho en M4) con `occurrenceKey` por fecha, igual que el reporte "ya está alquilado".
9. **Enlaces de un toque.** Hecho en M4 (D-77): P-55, `action-tokens.ts`, el email `rented_checkin` y `applyCheckinAnswer`. En M5 queda solo usarlo desde la tarea y el panel.
10. **Disponibilidad confirmada.** La ficha muestra "Disponible, confirmado el [fecha]" cuando `last_checkin_at` es reciente.
11. **Recordatorio de vencimiento.** Tarea `expiry-reminders` 3 días antes, con botón para renovar.
12. **Contacto de inmobiliaria.** "Me contactó una inmobiliaria" en P-51: queda registrado en `audit_log` con los contactos recientes del aviso y avisa a admin.
13. **Compartir.** Botón que abre el menú de compartir del celular con el enlace de la ficha.

## Archivos principales

| Ruta | Para qué |
|---|---|
| `src/modules/listings/owner.ts` | Avisos del dueño y sus métricas |
| `src/modules/listings/actions.ts` | Pausar, reanudar, alquilado, volver a publicar y eliminar |
| `src/modules/listings/edit.ts` | Edición y detección de cambios sensibles |
| `src/modules/listings/checkin.ts` | Consulta de alquiler |
| `src/modules/notifications/action-tokens.ts` | Crear y consumir enlaces de un toque |
| `src/app/mi-cuenta/avisos/` | P-50 y P-51 |
| `src/app/mi-cuenta/avisos/[id]/renovar/`, `destacar/` | P-52 y P-53 |
| `src/app/a/[token]/` | P-55 |
| `src/app/api/cron/rented-checkin/route.ts`, `src/app/api/cron/expiry-reminders/route.ts` | Tareas programadas |
| `src/components/owner/` | Tarjeta de aviso propio, métricas y menú de acciones |
| `src/emails/` | `rented_checkin`, `expiry_reminder`, `featured_activated`, `listing_renewed` |
| `src/app/mi-cuenta/avisos/[id]/editar/` | Índice de la edición y cada paso (P-56) |
| `src/components/publish/publish-flow.tsx` | Modo edición del quiz: mismos pasos, otro guardado y la hoja de confirmación |
| `src/modules/payments/panel-offers.ts` | Opciones de renovar y destacar con la fecha que deja cada una |
| `src/modules/moderation/broker-contact.ts` | "Me contactó una inmobiliaria" |

## Criterios de aceptación

1. Un dueño solo ve y modifica sus propios avisos. Pedir el aviso de otro devuelve "no encontrado".
2. "Ya lo alquilé" saca el aviso del catálogo en menos de un minuto, y la ficha pasa a mostrar "Alquilado".
3. Un aviso alquilado se puede volver a publicar mientras su vigencia no haya vencido.
4. Pausar no cambia la fecha de vencimiento.
5. Cambiar el precio se refleja en la ficha sin pasar por revisión.
6. Cambiar la localidad manda el aviso a revisión y lo saca del catálogo.
7. Renovar un aviso vigente suma los días al vencimiento actual. La pantalla muestra la fecha correcta antes de pagar.
8. A un aviso al que le quedan 7 días no se le ofrecen los paquetes de 10 y 15 días destacados.
9. Comprar días destacados pone el aviso entre los primeros de su localidad.
10. El enlace "Sí, ya lo alquilé" del email marca el aviso sin iniciar sesión, y no funciona una segunda vez.
11. El email de consulta de alquiler sale a los 15 días y no se repite el mismo día.
12. El contador de contactos coincide con la cantidad de personas distintas en `leads`.

## Riesgos

- **Edición usada para reciclar avisos.** Es la razón de la nueva revisión. La detección de "reemplazó todas las fotos" tiene que comparar las fotos, no solo contarlas.
- **Enlaces de un toque abiertos por programas de correo.** Algunos servicios abren los enlaces para revisarlos. La acción se confirma al cargar la página con un toque de la persona, no con la sola visita del enlace.

## Cómo quedó

- **Edición:** solo avisos ya publicados y no en revisión (D-100, D-101). Los cambios que van a revisión se miden contra un ancla (`listings.edit_baseline`, D-102), piden confirmación (D-104) y solo se guardan con el aviso publicado (D-105). Reglas completas en [flujos](../designs/flujos.md#qué-se-puede-editar).
- **Configuración nueva:** `rented_checkin_days`, `expiry_reminder_days` y `edit_pin_review_meters` en `app_settings` (D-108). Hay que cargarlas en producción antes de desplegar M5: sin ellas, la ficha pública y las tareas fallan.
- **Tareas:** `rented-checkin` y `expiry-reminders`, diarias (`vercel.json`).
- **Decisiones:** D-100 a D-119.
- **Pendiente fuera del código:** precios reales de los paquetes de destacado, prueba en un celular real y con Mercado Pago de prueba real.
