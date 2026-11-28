# M2 · Publicación

## Objetivo

Que un dueño cargue su aviso completo desde el celular, con fotos, y llegue a la vista previa. Al terminar, el aviso queda listo para pagar o en revisión.

## Depende de

M0 y M1.

## Alcance

- Quiz de publicación con guardado automático.
- Borrador anónimo que se asocia a la cuenta al iniciar sesión.
- Subida de fotos directa al almacenamiento.
- Datos del dueño: nombre, apellido, DNI y WhatsApp.
- Vista previa.
- Controles antes de cobrar y paso a revisión.
- Limpieza de borradores y fotos abandonadas.

## Fuera de alcance

- Elegir plan y pagar (M3).
- Editar un aviso ya publicado (M5).
- La cola de revisión de admin (M6). En M2 un aviso en revisión queda esperando; se aprueba a mano en la base durante las pruebas.

## Pantallas

P-20 Inicio de publicación, P-21 Tipo, P-22 Ubicación, P-23 Características, P-24 Condiciones, P-25 Fotos, P-26 Título y descripción, P-27 Tus datos, P-28 Vista previa, P-29 En revisión.

## Tareas

1. **Tabla.** `blocked_identities`.
2. **Borrador.** Crear el aviso `draft` al completar el primer paso, con el token en una cookie y su huella en la base. Guardado automático por paso. Retomar al volver.
3. **Asociar a la cuenta.** Al iniciar sesión, el borrador pasa a tener dueño. Email `draft_resume` con el enlace para seguir.
4. **Pasos de datos.** P-21 a P-24 y P-26, con la bifurcación para Local y Oficina y con validación en el servidor de cada paso.
5. **Ubicación.** P-22 con mapa y pin fijo al centro. Cálculo y guardado del punto público al fijar el pin.
6. **Título automático.** Propuesta de título a partir del tipo, los ambientes, el barrio y una condición destacada.
7. **Fotos, lado del celular.** Selección desde la galería, compresión, eliminación de los datos de ubicación, subida en segundo plano con avance, reordenar y borrar. Plan B: subir la original si la compresión falla.
8. **Fotos, lado del servidor.** Fila `pending`, permiso de subida de un solo uso atado al archivo y a su tamaño, confirmación y paso a `ready`. Turnstile antes de la primera subida. Topes por borrador y por dispositivo.
9. **Tus datos.** P-27: login si falta, nombre, apellido, DNI cifrado con su huella, WhatsApp normalizado, "Probá tu WhatsApp" y "Ocultar mi nombre".
10. **Vista previa.** P-28 reutiliza la ficha de M1 con los datos del borrador.
11. **Controles antes de cobrar.** Los siete controles de [moderacion-y-privacidad](../designs/moderacion-y-privacidad.md), leyendo sus valores de `app_settings`. Resultado: `pending_payment` o `pending_review` con `review_flags`.
12. **En revisión.** P-29, email `review_started` al dueño y `admin_review_needed` a admin.
13. **Inicio de publicación.** P-20 con "desde $X" y el cupo fundador. Mientras no haya precios cargados, muestra el texto sin cifra.
14. **Tareas programadas.** `draft-reminders` y `photo-cleanup`.
15. **Sin conexión.** Lo cargado en un paso se conserva y se envía al volver la conexión.
16. **Medición.** Evento de PostHog por cada paso completado, para medir el abandono y el tiempo.

## Archivos principales

| Ruta | Para qué |
|---|---|
| `src/db/schema/moderation.ts` | `blocked_identities` |
| `src/modules/listings/drafts.ts` | Crear, guardar, retomar y asociar borradores |
| `src/modules/listings/validation.ts` | Esquemas de cada paso, por tipo de propiedad |
| `src/modules/listings/title.ts` | Título automático |
| `src/modules/listings/location.ts` | Punto público |
| `src/modules/listings/pre-payment-checks.ts` | Controles antes de cobrar |
| `src/modules/listings/state.ts` | Transiciones de estado permitidas |
| `src/modules/media/uploads.ts` | Permisos de subida, confirmación y topes |
| `src/modules/media/cleanup.ts` | Limpieza de fotos |
| `src/modules/auth/profile.ts` | Perfil del dueño y cifrado del DNI |
| `src/lib/crypto.ts` | Cifrado y huella |
| `src/app/publicar/` | Pantallas del quiz |
| `src/app/api/uploads/route.ts` | Permisos de subida |
| `src/app/api/cron/draft-reminders/route.ts`, `src/app/api/cron/photo-cleanup/route.ts` | Tareas programadas |
| `src/components/publish/` | Barra de avance, selector de chips, mapa con pin, cargador de fotos |
| `src/emails/` | `draft_resume`, `draft_reminder`, `review_started`, `admin_review_needed` |
| `vercel.json` | Programación de las tareas |

## Criterios de aceptación

1. Una persona completa el quiz entero en un celular, dentro del navegador interno de Instagram, y llega a la vista previa.
2. Cerrar el navegador a mitad del quiz y volver retoma en el mismo paso, con los datos cargados.
3. Iniciar sesión en el paso 7 asocia el borrador, y el enlace del email lo abre desde otro dispositivo.
4. Una foto tomada con el celular con la ubicación activada queda guardada sin datos de ubicación. Lo comprueba una prueba automática sobre el archivo guardado.
5. Diez fotos de un celular actual se suben con datos móviles sin que la pantalla se cuelgue, y se puede seguir avanzando mientras suben.
6. La foto número once se rechaza con un mensaje claro.
7. Un permiso de subida no sirve para un archivo de otro tamaño ni para subir dos veces.
8. Una foto que nunca se confirmó se borra del almacenamiento al día siguiente, y un borrador de más de 30 días se borra con sus fotos.
9. El punto público queda entre 80 y 250 metros del pin y no cambia al volver a guardar sin mover el pin.
10. Cada uno de los siete controles, probado por separado, manda el aviso a `pending_review` con su marca en `review_flags`. Un aviso limpio pasa a `pending_payment`.
11. Un aviso en revisión muestra P-29 y nunca la pantalla de pago.
12. El DNI en la base está cifrado y no se puede leer sin la clave.
13. La vista previa es idéntica a la ficha pública del mismo aviso.
14. El embudo de PostHog muestra el tiempo de los pasos de carga. En pruebas con cinco personas, la mediana queda por debajo de 90 segundos.

## Riesgos

- **Compresión en celulares viejos.** Puede fallar por memoria con fotos muy grandes. Por eso existe el plan B de subir la original.
- **Borrador que se pierde al cambiar de navegador.** La cookie no viaja de Instagram a Chrome. Lo cubre el enlace del email después del login.
- **Controles demasiado estrictos.** Mandar a revisión a dueños legítimos frena la publicación. Los valores son editables para ajustarlos con casos reales.
