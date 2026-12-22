# Pantallas

Última actualización: 28/11/2026

Lista todas las pantallas del MVP: para qué sirve cada una, qué muestra, qué se puede hacer y cómo se ve cuando no hay datos o algo falla. El aspecto visual está en [DESIGN.md](../../DESIGN.md) y los recorridos en [flujos](flujos.md).

Cada pantalla tiene un código (`P-01`) que usan los documentos de [plan](../plan/roadmap.md) para decir en qué milestone se construye.

## Reglas para todas las pantallas

- Se diseñan primero para celular. La versión de escritorio es la misma pantalla con más aire y, donde ayuda, dos columnas.
- Todo lo que se toca mide al menos 44 píxeles de alto.
- Una sola acción principal por pantalla.
- Los filtros, el login contextual, el contacto y el reporte se abren como hojas que suben desde abajo.
- Los precios usan números de ancho fijo: `$450.000`, `US$ 650`.
- Toda pantalla con datos define tres estados: cargando (silueta del contenido), vacío (mensaje y una acción) y error (mensaje claro y reintentar).
- Los textos están en español rioplatense con voseo.

## Elementos comunes

**Barra superior.** Logo horizontal a la izquierda. A la derecha, "Publicar" y el acceso a la cuenta. En celular, "Publicar" queda siempre visible.

**Pie.** Localidades activas, tipos de propiedad, ayuda, términos, privacidad y botón de arrepentimiento. El botón de arrepentimiento está en el pie de todas las páginas, salvo en los pasos del quiz de publicar, el ingreso y la edición de un aviso, donde no hay pie para no sumar scroll (D-156). Sigue en el plan, el pago, renovar y destacar.

**Tarjeta de propiedad.** Foto de portada, etiqueta "Destacado" si corresponde, precio y expensas, tipo y ambientes, barrio y localidad, hasta dos chips de condiciones (mascotas y garantía; "Sin expensas" sale bajo el precio, sin repetirse) y el corazón de favorito.

## Públicas

**En M1**, los botones que dependen de M4 (contactar, guardar favorito, crear alerta, reportar y "Avisame cuando lleguen") ya están en su lugar y abren una hoja "Muy pronto". Compartir funciona desde M1 (menú de compartir del celular o copiar el enlace). El bloque "¿Sos dueño?" de P-01 va sin "desde $X" ni cupo fundador hasta que existan los precios (M3).

### P-01 Home

- **Dirección:** `/` · **Milestone:** M1
- **Para qué:** explicar qué es el sitio y llevar al inquilino a su localidad y al dueño a publicar.
- **Muestra:** mensaje principal ("Alquileres dueño directo en tu zona"), buscador de ciudad o barrio, desplegable de localidades activas (sin mostrar cantidad por localidad; al entrar pide permiso de ubicación al navegador y, si la persona acepta y está dentro de una localidad cubierta, la deja seleccionada automáticamente; si rechaza o está fuera de cobertura queda vacío), propiedades destacadas y recientes, "¿Cómo funciona AlquilaCerca?" en tres puntos, bloque para dueños ("¿Tenés una casa, depto o local para alquilar?", "Publicar mi propiedad") con "desde $X" y cupo fundador si lo hay, y un enlace discreto "¿Te pasaron un número de propiedad?" que abre el buscador por número.
- **Acciones:** elegir localidad, abrir un aviso, ir a publicar.
- **Vacío:** si todavía no hay avisos, los bloques de avisos se reemplazan por el llamado a publicar y por "Avisame cuando haya alquileres en mi zona".

### P-02 Listado de zona

- **Dirección:** `/[provincia]/[localidad]` y sus variantes de barrio y tipo · **Milestone:** M1
- **Para qué:** ver los avisos de una zona.
- **Muestra:** título con la zona y la cantidad, barra de filtros rápidos, tarjetas de avisos (destacados primero), paginación, enlaces a barrios y a otros tipos, y el llamado a publicar en esa zona.
- **Acciones:** abrir filtros, ordenar, guardar favorito, crear una alerta con los filtros puestos.
- **Vacío:** "Todavía no hay avisos con esos filtros", con dos acciones: quitar filtros y "Avisame cuando haya algo nuevo".
- **Localidad inactiva:** ver P-07.

### P-03 Filtros

- **Dirección:** hoja sobre P-02 y P-05 · **Milestone:** M1
- **Muestra:** localidad, barrio, tipo de propiedad, rango de precio con moneda, ambientes, "Acepta mascotas", "Sin expensas", garantía aceptada y "Con cochera".
- **Acciones:** aplicar (muestra cuántos avisos quedan antes de cerrar) y limpiar.
- **Nota:** si el tipo elegido es Local u Oficina, se ocultan mascotas y ambientes y aparece superficie.

### P-04 Ficha

- **Dirección:** `/propiedad/[descripcion]-[codigo]` · **Milestone:** M1, con el contacto en M4
- **Para qué:** que el inquilino decida si contacta.
- **Muestra, en orden:**
  1. Galería que se desliza con el dedo, con contador de fotos.
  2. Precio y expensas, tipo, ambientes, barrio y localidad, código del aviso.
  3. Etiquetas: "Destacado" y "Disponible, confirmado el [fecha]" cuando corresponde.
  4. Chips de características: ambientes, dormitorios, baños, superficie, cochera, patio o balcón, mascotas, amoblado.
  5. Condiciones: garantías aceptadas, ajuste, duración del contrato, costo de ingreso y disponibilidad.
  6. Descripción.
  7. Mapa con el círculo de zona aproximada y la aclaración de que no es la dirección exacta. Si el navegador no puede dibujar el mapa (no tiene WebGL2), va un aviso en su lugar y el resto de la ficha funciona igual.
  8. Tarjeta del dueño: nombre de pila o "Dueño/a", y el cartel de que no quiere ser contactado por inmobiliarias.
  9. Aviso anti-estafa.
  10. "Destacados cerca", "Búsquedas relacionadas" y el llamado a publicar en esa zona.
- **Barra fija inferior en celular:** precio a la izquierda y botón "Contactar por WhatsApp" a la derecha.
- **Acciones:** contactar (P-60), guardar, compartir, reportar (P-61).
- **Aviso `rented`:** cartel "Alquilado", sin botón de contacto, con avisos parecidos.
- **Error al contactar:** mensaje y reintentar, sin perder la posición en la página.

### P-05 Buscador libre

- **Dirección:** `/buscar` · **Milestone:** M1
- **Para qué:** cualquier combinación de filtros y la búsqueda por código de aviso.
- **Muestra:** lo mismo que P-02, sin el contenido de zona.
- **Nota:** no se indexa.

### P-06 Aviso no disponible

- **Dirección:** la de una ficha vencida, eliminada o rechazada · **Milestone:** M1
- **Muestra:** "Este aviso ya no está disponible", un botón a la zona y avisos de la misma zona y tipo.
- **Respuesta:** 404, sin indexar. Un código que nunca existió muestra "No encontramos este aviso" con la búsqueda por código.

### P-07 Localidad todavía no disponible

- **Dirección:** `/[provincia]/[localidad]` de una localidad inactiva · **Milestone:** M1, con la alerta en M4
- **Muestra:** "Todavía no llegamos a [localidad]", cuántas personas ya pidieron que se les avise y el botón "Avisame cuando lleguen". Desde M4 muestra "N personas ya pidieron que se les avise" (solo si hay al menos una; cuenta las alertas activas de esa localidad) y el botón abre P-63. Se suman enlaces a las localidades activas.

### P-08 Ayuda y páginas legales

- **Dirección:** `/ayuda`, `/terminos`, `/privacidad` · **Milestone:** M7
- **Muestra:** preguntas frecuentes separadas para dueños e inquilinos, y los textos legales. Viven en `src/content/legal/`; el único dato de contacto que publican es el email de atención (`src/lib/contact.ts`, D-152).

### P-09 Arrepentimiento

- **Dirección:** `/arrepentimiento` · **Milestone:** M3
- **Muestra:** explicación corta del derecho y el formulario: nombre y apellido, email, teléfono opcional, código del aviso o dato del pago y comentario opcional.
- **Después de enviar:** código del pedido en pantalla y aviso de que también llegó por email.
- **No pide sesión.** Pide Turnstile y tiene límite de envíos por IP y por email (`withdrawal_limit_ip`, `withdrawal_limit_email`).
- **Texto:** el resumen del derecho de arrepentimiento que también está en los términos.

### Baja de servicio

- **Dirección:** `/baja` · **Milestone:** M7
- **Muestra:** qué pasa con la plata y el formulario: nombre y apellido, email, si es un aviso (con su código) o la cuenta entera, y comentario opcional.
- **Después de enviar:** código `BAJA-` en pantalla y por email. No da de baja nada solo: admin confirma quién es y lo hace desde P-78.
- **No pide sesión.** Mismos límites que el arrepentimiento.

### Aviso de cookies

- Aparece hasta que la persona elige. Dos botones iguales, "Rechazar" y "Aceptar". Sin aceptar no se carga la medición. Se reabre desde "Preferencias de cookies" en el pie.
- Los botones de arrepentimiento y de baja están solo en el pie, también en la portada (D-157; el abogado confirma si alcanza, duda #11 de legal.md).

## Acceso

### P-10 Ingresar

- **Dirección:** `/ingresar`, y como hoja contextual (P-62) · **Milestone:** M0
- **Muestra:** "Continuar con Google" y "Recibir un código por email". Enlaces a términos y privacidad.
- **Dentro de Facebook o Instagram:** el código por email va primero, y debajo una nota corta que explica que Google no funciona en ese navegador y cómo abrir el sitio en Chrome o Safari.
- **Con la vuelta a la publicación** (sesión vencida a mitad de camino): el título pasa a "Entrá para seguir con tu publicación" y abajo dice que lo cargado está guardado.

### P-11 Código por email

- **Milestone:** M0
- **Muestra:** campo de email, y después seis casillas para el código. El celular ofrece pegar el código solo.
- **Acciones:** reenviar el código, con espera entre pedidos.
- **Error:** código incorrecto o vencido, con opción de pedir otro. Límite de intentos alcanzado, con el tiempo de espera.

## Publicación

Todas las pantallas del quiz comparten una barra de avance, el botón "Atrás" y un botón principal fijo abajo. Cada paso guarda solo.

### P-20 Inicio de publicación

- **Dirección:** `/publicar` · **Milestone:** M2
- **Muestra:** qué se consigue (publicás vos, te escriben a vos, sin intermediarios), cómo funciona en tres pasos, "desde $X", las publicaciones gratis que quedan en la localidad, si quedan, y preguntas frecuentes.
- **Acciones:** "Publicar mi propiedad". Si hay una publicación sin terminar (borrador, lista para pagar o en revisión), "Seguir con mi publicación" y "Empezar otra publicación". Con la sesión vencida se ofrece igual, y lleva a ingresar. Una ya publicada no cuenta.
- **Desde M3:** "desde $X" es el menor precio de lista cargado (de cualquier localidad o el precio por defecto). El regalo de estreno va aparte, con las publicaciones gratis que quedan en la localidad del aviso en curso, si hay uno.
- **Sin precios cargados (o sin borrador con localidad):** en lugar de "desde $X" y del cupo fundador dice "Publicar tiene un costo único por aviso, sin suscripción. Ves el precio al final, con tu aviso ya armado, y no se cobra nada hasta que pagás." Entre las preguntas frecuentes: "¿Me cobran si mi aviso queda en revisión? No. Si tu aviso necesita una revisión, no se cobra nada." Textos aprobados por Lazar.
- **Enlace vencido o de otra cuenta:** si se llega desde el enlace del email con `?enlace=vencido` o `?enlace=otra-cuenta`, un aviso lo explica arriba.

### P-21 Tipo

- **Milestone:** M2
- **Muestra:** seis chips grandes con ícono: Depto, Casa, PH, Habitación, Local, Oficina.
- **Nota:** elegir avanza solo, sin botón. Con `?nuevo=1` empieza un aviso nuevo aunque haya un borrador abierto.

### P-22 Ubicación

- **Milestone:** M2
- **Muestra:** localidad (solo las activas), barrio, mapa con un pin fijo en el centro que se ubica moviendo el mapa (con el dedo o con las flechas del teclado), campo opcional de calle, y la casilla "Mostrar la dirección exacta" apagada.
- **Regla:** hace falta mover el mapa al menos una vez; cambiar de localidad o de barrio recentra el mapa pero no cuenta como ubicar el pin.
- **Aclaración visible:** "Los inquilinos van a ver una zona aproximada, no tu dirección".
- **Si el navegador no puede dibujar el mapa** (no tiene WebGL2): va un aviso que pide abrir la página en otro navegador o dispositivo. Como el pin no se puede ubicar, el paso no se puede guardar ahí.
- **Si la localidad no está:** "¿Tu localidad no está? Escribinos", que lleva al contacto de ayuda.

### P-23 Características

- **Milestone:** M2
- **Vivienda:** ambientes, dormitorios y baños con chips numéricos; superficie opcional; cochera, patio o balcón, mascotas y amoblado con chips Sí o No.
- **Habitación:** como vivienda, sin ambientes ni dormitorios.
- **Local y Oficina:** superficie, baños, vidriera, depósito y rubros permitidos.

### P-24 Condiciones

- **Milestone:** M2
- **Muestra:** precio con selector de moneda, expensas o chip "Sin expensas", garantías aceptadas (selección múltiple), disponibilidad (inmediata o fecha), ajuste (cada cuántos meses y por qué índice), duración del contrato y costo de ingreso (meses de depósito y de adelanto). Los meses se eligen con botones y una opción "Otro" que abre un campo para escribir cualquier valor (hasta 12 de depósito y de adelanto, 24 de ajuste y 120 de contrato; el depósito admite medios meses).
- **Obligatorio:** precio, moneda, al menos una garantía y disponibilidad. Ajuste, duración y costo de ingreso son opcionales.
- **Nota:** los montos se formatean con puntos mientras se escriben.

### P-25 Fotos

- **Milestone:** M2
- **Muestra:** botón para elegir fotos de la galería (cualquier formato de imagen, incluido el HEIC del iPhone), grilla con el avance de cada subida, la primera marcada como portada.
- **Acciones:** reordenar arrastrando desde la manija o con las flechas de cada foto, borrar, reintentar una subida fallida.
- **Reglas visibles:** entre 1 y 10 fotos. Consejo: con 5 o más se reciben más consultas. Si se eligen más de las que entran, se suben las primeras y un mensaje explica el tope.
- **Nota:** se puede avanzar mientras las fotos terminan de subir; arriba del quiz queda la línea "Subiendo N fotos…". "Seguir" solo espera a que el servidor reciba la primera.
- **Verificación:** antes de la primera foto de un borrador se muestra la verificación anti-bot.

### P-26 Título y descripción

- **Milestone:** M2
- **Muestra:** título ya propuesto a partir de los datos, editable, y descripción opcional con contador de caracteres.
- **Aviso:** no escribir teléfonos ni direcciones en el texto.

### P-27 Tus datos

- **Milestone:** M2
- **Sin sesión:** primero el login (P-10).
- **Sin sesión, en detalle:** las mismas opciones de P-10 en la misma pantalla, con la vuelta a `/publicar/continuar`, que asocia el borrador y lleva al paso que falta.
- **Con sesión:** nombre, apellido, DNI y WhatsApp con el `+54 9` fijo y la ayuda "código de área sin el 0 y número sin el 15". Botón "Probá tu WhatsApp". Casilla "Ocultar mi nombre en el aviso". Si el DNI ya está cargado, no se vuelve a mostrar: dice "Ya lo cargaste" con un botón "Cambiar".
- **Error:** teléfono inválido, con un ejemplo.

### P-28 Vista previa

- **Milestone:** M2
- **Muestra:** la ficha tal como la va a ver un inquilino, con una franja arriba que dice "Así se va a ver tu aviso". Es la misma ficha de P-04 armada con la misma lectura pública, sin compartir, guardar, reportar, avisos relacionados ni barra inferior, y con el botón de WhatsApp inactivo.
- **Acciones:** "Editar" (abre una hoja con cada paso y vuelve al que se toque) y "Continuar". Si quedan fotos subiendo, "Continuar" espera a que terminen y después envía. Si alguna no terminó de subir, lo dice con un enlace a Fotos.

### P-29 En revisión

- **Milestone:** M2, con la resolución en M6
- **Muestra:** "Estamos revisando tu aviso", la aclaración de que no se cobró nada, el plazo esperado (`review_target_hours`), el código del aviso y el contacto de ayuda.

### P-30 Plan y pago

- **Milestone:** M3
- **Muestra:** con regalo de estreno, una sola tarjeta del plan de 90 días (precio de lista tachado, "Gratis", "Quedan N lugares"), la declaración y el botón "Publicar gratis" (D-158). Sin regalo, tres tarjetas de plan con la del medio marcada "Más elegido", precio total, precio por mes y ahorro; resumen con el total, declaración jurada con casilla obligatoria y botón "Pagar con Mercado Pago".
- **Estados:**
  - Regalo agotado justo al tocar el botón: lo avisa y muestra los planes; no cobra nada solo.
  - Sin precios cargados: mensaje de que todavía no se puede publicar en esa localidad.
  - Error de Mercado Pago: mensaje y reintentar.
- **Nota:** el botón de pago no se habilita sin la casilla. El total queda en una barra fija abajo, junto al botón.
- **Sin precios:** muestra el código del aviso y la aclaración de que no se cobró nada; a admin le llega un aviso una vez por localidad y día (D-87).

### Direcciones auxiliares del quiz

- `/publicar/continuar`: no se ve. Asocia el borrador a la cuenta si hace falta y lleva al primer paso que falta (o a P-29 o a `/publicar/plan` si el aviso ya se envió). Es el destino del login de P-27 y de "Seguir con mi aviso".
- `/publicar/retomar/<token>`: enlace del email `draft_resume`. Sin sesión, lleva a ingresar; con la cuenta dueña, abre el borrador en ese dispositivo; con otra cuenta o un enlace vencido, vuelve a P-20 con el aviso que corresponde.

### P-31 Resultado del pago

- **Dirección:** `/pago/resultado` · **Milestone:** M3
- **Muestra:** según el estado de la orden: publicado (enlace a la ficha, botón para compartir e "Imagen para Instagram"), confirmando (se actualiza sola cada pocos segundos durante un minuto), rechazado (si Mercado Pago volvió diciendo que no se aprobó: reintentar con el mismo link), no completado (volver a P-30) o devuelto.
- **Nota:** pide sesión de la cuenta dueña de la orden y no cambia nada: solo lee la orden (D-86).

### Mercado Pago simulado (solo desarrollo)

- `/dev/mercadopago/checkout` y `/dev/mercadopago/pagos`: existen solo cuando no hay credenciales de Mercado Pago y fuera de producción (D-89). Dan 404 en el resto.

## Cuenta

### P-40 Mi cuenta

- **Dirección:** `/mi-cuenta` · **Milestone:** M4, con la parte del dueño en M5
- **Muestra:** accesos a Mis avisos, Favoritos, Alertas y Perfil. Si la persona tiene avisos, Mis avisos va primero. Mis avisos muestra la cantidad de avisos; sin avisos va antes de Perfil y ofrece publicar. El menú de la cuenta también lleva a Mis avisos.
- **Nota:** todas las páginas de `/mi-cuenta` piden sesión y no se indexan.

### P-41 Favoritos

- **Dirección:** `/mi-cuenta/favoritos` · **Milestone:** M4
- **Muestra:** tarjetas de los avisos guardados. Los que ya no están disponibles aparecen atenuados, sin fotos ni precio (solo título, tipo y zona), con la opción de quitarlos.
- **Vacío:** "Todavía no guardaste avisos", con enlace a buscar.

### P-42 Alertas

- **Dirección:** `/mi-cuenta/alertas` · **Milestone:** M4
- **Muestra:** cada búsqueda guardada con sus filtros en palabras, su frecuencia y un interruptor para pausarla.
- **Acciones:** crear (abre P-63 con un selector de localidad), pausar, reactivar, borrar.

### P-43 Perfil

- **Dirección:** `/mi-cuenta/perfil` · **Milestone:** M4
- **Muestra:** nombre, apellido, email, WhatsApp, "Ocultar mi nombre" y cerrar sesión. El DNI se muestra como "Cargado ••••••••" sin descifrarlo, y no se edita (D-75). Si la persona ya cargó DNI (publicó), nombre, apellido y WhatsApp son obligatorios.
- **Nota:** guardar actualiza también los avisos publicados de esa persona.

## Panel del dueño

### P-50 Mis avisos

- **Dirección:** `/mi-cuenta/avisos` · **Milestone:** M5
- **Muestra:** una tarjeta por aviso con portada, título, estado en palabras simples, días que quedan, visitas y contactos.
- **Acción más visible en cada aviso activo:** "Ya lo alquilé".
- **Estados en palabras:** Borrador, En revisión, Falta pagar, Publicado, Pausado, Alquilado, Vencido, Dado de baja.
- **Vacío:** "Todavía no publicaste", con el botón para publicar.

### P-51 Detalle de un aviso

- **Dirección:** `/mi-cuenta/avisos/[id]` · **Milestone:** M5
- **Muestra:** estado, vigencia con fecha de vencimiento, visitas totales y por día, personas que tocaron "Contactar por WhatsApp", y si está destacado y hasta cuándo.
- **Acciones:** Ya lo alquilé, Pausar o Reanudar, Editar, Renovar, Destacar, Ver ficha, Compartir, Imagen para Instagram (P-64), Eliminar, y "Me contactó una inmobiliaria".
- **Según el estado:** un borrador muestra "Seguir publicando"; "Falta pagar" muestra "Pagar"; un rechazado muestra el motivo y cómo pedir revisión.

### P-52 Renovar

- **Dirección:** `/mi-cuenta/avisos/[id]/renovar` · **Milestone:** M5
- **Muestra:** los tres planes a precio de lista y la nueva fecha de vencimiento que resulta de cada uno.

### P-53 Destacar

- **Dirección:** `/mi-cuenta/avisos/[id]/destacar` · **Milestone:** M5
- **Muestra:** paquetes de 5, 10 y 15 días con su precio y hasta qué fecha quedaría destacado. Solo aparecen los que entran en la vigencia que queda.
- **Ninguno entra:** explica que le quedan pocos días y ofrece renovar primero.

### P-54 Confirmar "Ya lo alquilé"

- **Milestone:** M5
- **Muestra:** confirmación corta, la aclaración de que el aviso deja de recibir contactos y que se puede volver a publicar mientras dure la vigencia. Después de confirmar, un agradecimiento.

### P-56 Editar aviso

- **Dirección:** `/mi-cuenta/avisos/[id]/editar` y `/mi-cuenta/avisos/[id]/editar/[paso]` (`tipo`, `ubicacion`, `caracteristicas`, `condiciones`, `fotos`, `titulo`) · **Milestone:** M5
- **Muestra:** un índice con las secciones del aviso y qué cambios mandan a revisión. Cada sección abre el mismo paso del quiz, sin barra de avance, con "Atrás" al índice y "Guardar cambios".
- **Cambio que va a revisión:** una hoja explica que el aviso deja de verse hasta que se revise, con los motivos, y pide confirmar. Después del guardado con revisión vuelve a P-51 con el aviso "En revisión".
- **Tipo:** elegir un tipo lleva a Características con el tipo nuevo, y se guardan juntos.
- **Nota:** solo avisos ya publicados y en `active`, `paused`, `rented` o `expired` (D-100, D-101). No respalda lo escrito en el navegador.

### P-55 Enlace de un toque

- **Dirección:** `/a/[token]` · **Milestone:** M4 (adelantado desde M5, D-77)
- **Muestra:** primero un botón para confirmar la acción del email, y después el resultado: "Listo, marcamos tu aviso como alquilado", "Gracias, tu aviso sigue publicado" o "Te diste de baja de esta alerta".
- **Nota:** la acción se ejecuta al tocar el botón, no al abrir el enlace. Algunos servicios de correo abren los enlaces por su cuenta.
- **Error:** enlace vencido o ya usado, con el botón para entrar a la cuenta.
- **Nota:** no se indexa y no manda el token a otros sitios (`referrer: no-referrer`). Los enlaces vencen a los `action_token_days` días.

## Hojas

### P-60 Contacto

- **Milestone:** M4
- **Muestra:** mientras se prepara, la verificación anti-bot; después, el aviso anti-estafa y el botón "Abrir WhatsApp" (un enlace real, que funciona en los navegadores internos).
- **Límite alcanzado:** mensaje que pide esperar, con el tiempo que falta.
- **Otros estados:** aviso que ya no está disponible, cuenta suspendida y error con "Probar de nuevo".
- **Nota:** la ficha, la barra fija y el botón del costado abren la misma hoja. En avisos alquilados no hay contacto.

### P-61 Reporte

- **Milestone:** M4
- **Muestra:** motivos en lista y un comentario opcional (hasta 500 caracteres), con verificación anti-bot. Después de enviar, agradecimiento. Si ya lo había reportado: "Ya reportaste este aviso".
- **Nota:** pide sesión antes de abrirse. El dueño no sabe quién reportó.

### P-62 Login contextual

- **Milestone:** M4
- **Muestra:** lo mismo que P-10, en una hoja, con una línea que dice para qué se pide: "Ingresá para ver el WhatsApp del dueño", "…para guardar este aviso", "…para reportar este aviso" o "…para recibir alertas por email".
- **Nota:** el código por email se completa en la hoja y la acción sigue sola, sin recargar. Con Google, vuelve a la misma dirección y la retoma (D-70). Dentro de Instagram o Facebook, el código va primero.

### P-64 Imagen para Instagram

- **Milestone:** M7
- **Muestra:** elegir Posteo o Historia, la vista previa, "Compartir" (el menú del celular con la imagen, solo si el navegador comparte archivos), "Descargar" y el texto sugerido con "Copiar texto".
- **Dentro de Instagram o Facebook:** una nota que pide mantener apretada la imagen para guardarla, porque las descargas pueden no funcionar.
- **Dónde está:** P-51 y la pantalla de pago aprobado, solo con la publicación visible (D-160).

### P-63 Crear alerta

- **Milestone:** M4
- **Muestra:** los filtros actuales en palabras, la frecuencia (apenas entra o una vez por día) y el botón para confirmar. Si había filtros que una alerta no guarda, lo aclara. Sin localidad (home, P-42), primero se elige una.
- **Dónde está:** P-02 (arriba de los resultados y en el vacío), `/buscar` con una localidad elegida, P-07 y la home.
- **Nota:** se puede abrir sin sesión; el login se pide al confirmar y la alerta se crea sola con la frecuencia elegida.

## Admin

Todas bajo `/admin`, solo para el rol `admin`. Pensadas para escritorio, usables en celular.

### P-70 Tablero

- **Milestone:** M6
- **Dirección:** `/admin`
- **Muestra:** lo que hay que resolver (casos en cola y cuántos superan `review_target_hours`, pagos con problemas, arrepentimientos sin responder); ingresos, devoluciones y contactos del período (hoy, 7 o 30 días); avisos publicados y cupo fundador restante por localidad (D-135).
- **Acciones:** cada número lleva a su pantalla.

### P-71 Cola de revisión

- **Milestone:** M6
- **Dirección:** `/admin/revision`
- **Muestra:** casos con origen (antes de pagar, reportes, revisión manual, o "Ya publicada" para las que se revisan sin ocultar), antigüedad, motivos y marca de "Demorado" cuando superan `review_target_hours` (D-126).
- **Acciones:** abrir un caso. Los más viejos van primero.

### P-72 Detalle de un caso

- **Milestone:** M6
- **Dirección:** `/admin/revision/[código]`
- **Muestra:** el aviso completo (la misma vista previa que ve el dueño), los controles que saltaron o los reportes recibidos, los otros avisos del mismo dueño y de otras cuentas con el mismo teléfono, las publicaciones gratis de la localidad, y los datos del dueño con el DNI oculto hasta pedirlo.
- **Acciones:** aprobar (en un caso por reportes, eligiendo si los reportes se descartan o se confirman); rechazar con motivo, nota interna y mensaje para el dueño; en el mismo paso, suspender la cuenta, bloquear teléfono y DNI y dar de baja sus otros avisos, viendo antes cuántas cuentas comparten esos datos.

### P-73 Localidades y barrios

- **Milestone:** M6
- **Dirección:** `/admin/localidades`, `/admin/localidades/nueva`, `/admin/localidades/[id]`
- **Muestra:** localidades con partido, estado, publicaciones gratis (usadas y límite), barrios y avisos publicados.
- **Acciones:** crear una localidad (con un partido existente o nuevo), activarla y desactivarla, editar su número de publicaciones gratis (nunca por debajo de las usadas), crear y editar barrios ubicando el centro en el mapa, e importar barrios desde el archivo de OpenStreetMap revisado, eligiendo con casillas (D-132, D-133). Desactivar no esconde los avisos ya publicados (D-136).

### P-74 Planes y precios

- **Milestone:** M6
- **Dirección:** `/admin/precios`
- **Muestra:** precios por defecto y por localidad de cada plan, días de Destacado incluidos y paquetes de días destacados. Lo que falta se ve como "sin precio".
- **Nota:** cada cambio pide confirmación mostrando el antes y el después, y no afecta órdenes ya creadas (D-134).

### P-75 Avisos

- **Milestone:** M6
- **Dirección:** `/admin/avisos`, `/admin/avisos/[código]`
- **Muestra:** buscador por código, email del dueño, título, localidad y estado. Detalle con datos, historial (publicación, reportes, cobros y decisiones de admin con quién las tomó), órdenes y la vista previa. Si el aviso se ve, el posteo y la historia para Instagram para descargar (D-160). El texto sugerido no va: está escrito como el dueño.
- **Acciones:** ocultar y revisar (la pausa de admin, D-122) y dar de baja, con la misma opción completa que P-72.

### P-76 Usuarios y bloqueos

- **Milestone:** M6
- **Dirección:** `/admin/usuarios`, `/admin/usuarios/[id]`, `/admin/bloqueos`
- **Muestra:** buscador de cuentas por email, nombre o teléfono; ficha con sus avisos, contactos recientes, marcas de contacto anómalo, DNI oculto e historial de la cuenta; y la lista de teléfonos, DNI y emails bloqueados con las cuentas que los tienen.
- **Acciones:** suspender (ofrece dar de baja sus avisos, D-121), reactivar, bloquear un dato de la cuenta sin verlo, bloquear un dato escribiéndolo, desbloquear.

### P-77 Órdenes y facturación

- **Milestone:** M6
- **Dirección:** `/admin/ordenes`, `/admin/ordenes/[id]`, `/admin/ordenes/exportar`
- **Muestra:** pagos con problemas sin resolver; órdenes con estado, monto, tipo y pagador, con filtro de pagadas sin facturar; detalle con la declaración del pagador y el DNI a pedido.
- **Acciones:** marcar un pago con problemas como resuelto, exportar la planilla para facturar (D-128), marcar como facturada con número de comprobante, anotar el motivo de una devolución.

### P-78 Arrepentimientos

- **Milestone:** M6
- **Dirección:** `/admin/arrepentimientos`, `/admin/arrepentimientos/[id]`
- **Muestra:** pedidos con su código, datos y estado ("Devuelto" cuando Mercado Pago ya informó la devolución), órdenes que pueden ser la del pedido, días entre el pago y el pedido, y un aviso si el email no es el de quien pagó.
- **Acciones:** asociar a una orden, aprobar o rechazar con un mensaje, con un recordatorio de que la devolución se hace en Mercado Pago (D-130).

### P-79 Configuración

- **Milestone:** M6
- **Dirección:** `/admin/configuracion`
- **Muestra:** los valores de `app_settings` agrupados por tema, cada uno con su explicación, su valor legible ("5 MB", "3 por hora") y quién y cuándo lo cambió. Las claves sin cargar aparecen marcadas.
- **Acciones:** editar o cargar un valor con el control que corresponde a su tipo, viendo el antes y el después. Un cambio de 10 veces o más, o a cero, pide una confirmación extra (D-131).
- **Nota:** cada cambio queda registrado con quién y cuándo, y con el valor anterior.

## Pantallas de error

- **No encontrada:** mensaje y accesos a la home y a las localidades.
- **Error del sitio:** mensaje, reintentar y contacto de ayuda. El error se informa solo a Sentry.
- **Sin conexión:** aviso discreto. En el quiz, lo cargado queda guardado y se envía al volver la conexión.
