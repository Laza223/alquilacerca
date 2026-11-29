# M4 · Contacto y cuenta

## Objetivo

Que un inquilino contacte a un dueño por WhatsApp de forma registrada y protegida, guarde favoritos, reciba alertas y pueda reportar un aviso.

## Depende de

M1. Se puede construir en paralelo con M2 y M3.

## Alcance

- Contacto por WhatsApp con login obligatorio.
- Registro de contactos y límites.
- Reportes con ocultamiento automático.
- Favoritos.
- Alertas por email.
- Cuenta y perfil.

## Fuera de alcance

- Lo que ve el dueño de sus contactos (M5).
- La resolución de reportes por admin (M6).
- El evento de contacto hacia Meta (M7). Queda el punto de enganche.

## Pantallas

P-40 Mi cuenta, P-41 Favoritos, P-42 Alertas, P-43 Perfil, P-60 Contacto, P-61 Reporte, P-62 Login contextual, P-63 Crear alerta. Además se completan el botón de contacto de P-04 y el botón de alerta de P-02 y P-07.

## Tareas

1. **Tablas.** `leads`, `reports`, `favorites`, `saved_searches` y `alert_deliveries`.
2. **Login contextual.** P-62: al terminar vuelve al mismo lugar y completa la acción que la persona quería hacer.
3. **Contacto.** `/api/contact`: sesión, Turnstile, cuenta no suspendida, aviso visible comprobado contra la base, límites, registro en `leads` y devolución del enlace de WhatsApp con el mensaje ya escrito.
4. **Hoja de contacto.** P-60 con el aviso anti-estafa y "Abrir WhatsApp".
5. **Límites y anomalías.** Límites por hora y por día desde `app_settings`. Marca para admin cuando una cuenta contacta una cantidad anormal de avisos.
6. **Reportes.** P-61, un reporte por persona por aviso, peso reducido para cuentas nuevas y paso a `pending_review` al superar el umbral, con emails `listing_hidden` y `admin_review_needed`.
7. **Reporte "ya está alquilado".** Dispara el email de consulta al dueño sin esperar al umbral.
8. **Favoritos.** Corazón en tarjeta y ficha, y P-41 con los avisos que ya no están disponibles atenuados.
9. **Alertas.** P-63 desde un listado con los filtros puestos, P-42 para administrarlas, y alertas sobre localidades inactivas desde P-07.
10. **Envío de alertas.** Tareas `send-alerts` y `send-alert-digests`, con `alert_deliveries` para no repetir y enlace de baja de un toque.
11. **Cuenta y perfil.** P-40 y P-43, con el DNI enmascarado.
12. **Prueba de fuga.** Prueba automática que carga un aviso con un teléfono conocido y busca ese teléfono en todas las respuestas públicas.

## Archivos principales

| Ruta | Para qué |
|---|---|
| `src/db/schema/interaction.ts` | Tablas de contactos, reportes, favoritos y alertas |
| `src/modules/leads/contact.ts` | Comprobaciones, registro y armado del enlace de WhatsApp |
| `src/modules/leads/limits.ts` | Límites y anomalías |
| `src/modules/moderation/reports.ts` | Reportes, peso y umbral |
| `src/modules/alerts/favorites.ts` | Favoritos |
| `src/modules/alerts/saved-searches.ts` | Búsquedas guardadas y coincidencias |
| `src/modules/alerts/delivery.ts` | Envío de alertas |
| `src/app/api/contact/route.ts` | Entrega del contacto |
| `src/app/api/cron/send-alerts/route.ts`, `src/app/api/cron/send-alert-digests/route.ts` | Tareas programadas |
| `src/app/mi-cuenta/` | P-40 a P-43 |
| `src/app/a/[token]/` | Baja de alertas de un toque |
| `src/components/listing/contact-sheet.tsx`, `report-sheet.tsx`, `favorite-button.tsx`, `alert-sheet.tsx` | Hojas y botones |
| `src/components/auth/login-sheet.tsx` | Login contextual |
| `src/emails/` | `alert_match`, `listing_hidden`, `rented_checkin` |
| `src/modules/listings/checkin.ts`, `src/modules/notifications/action-tokens.ts` | Consulta de alquiler y enlaces de un toque (P-55), adelantados desde M5 |
| `src/modules/auth/account-profile.ts` | Guardar el perfil (P-43) |
| `tests/e2e/contact.spec.ts`, `tests/e2e/account.spec.ts` | Recorridos a 360 píxeles |
| `tests/integration/phone-leak.test.ts` | Prueba de fuga del teléfono |

## Criterios de aceptación

1. Sin sesión, `/api/contact` no devuelve el teléfono.
2. La prueba de fuga no encuentra el teléfono del dueño en el código de la ficha, en los datos estructurados, en el mapa del sitio ni en ninguna respuesta sin sesión.
3. Con sesión, se abre WhatsApp con el número correcto y un mensaje que nombra el aviso e incluye su enlace.
4. La misma persona contactando dos veces el mismo aviso deja una sola fila en `leads`, con el contador en dos.
5. Superar el límite de contactos muestra el mensaje de espera y no entrega el teléfono.
6. Un aviso que venció hace un segundo no entrega el teléfono, aunque la ficha siga en caché.
7. Una cuenta suspendida no puede contactar ni reportar.
8. Una persona no puede reportar dos veces el mismo aviso.
9. Al superar el umbral, el aviso deja de verse y salen los dos emails.
10. Después del login contextual, la persona queda en la misma ficha y la acción que quería hacer se completa sola.
11. Un aviso nuevo que coincide con una búsqueda guardada genera un solo email, y el enlace de baja funciona sin iniciar sesión.
12. El recorrido de contacto completo funciona dentro del navegador interno de Instagram.

## Estado

Construido. Criterios 1 a 11 cubiertos por pruebas automáticas (integración y punta a punta a 360 píxeles). El 12 se prueba con el agente de usuario de Instagram; falta confirmarlo en un celular real. Decisiones nuevas: D-69 a D-78.

## Riesgos

- **Fuga del teléfono por un camino no previsto.** Por ejemplo, los datos que el servidor le pasa a un componente. La prueba de fuga revisa las respuestas completas, no solo lo que se ve.
- **Fricción del login.** Cada paso extra pierde contactos. El login contextual tiene que volver al mismo punto sin recargar de cero.
- **Alertas que llegan tarde.** En un catálogo chico, un aviso nuevo es noticia. La alerta instantánea sale en la corrida siguiente, a lo sumo 30 minutos después.
