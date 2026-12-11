# Textos legales y obligaciones

Última actualización: 28/11/2026

**Esto no es asesoramiento legal.** Este documento lista qué textos hacen falta, qué política sigue cada uno y qué tiene que soportar el sistema. Los borradores están marcados como tales. Ningún texto se publica sin la aprobación de Lazar y la revisión de un abogado.

## Textos necesarios

| Texto | Dónde aparece | Estado |
|---|---|---|
| Términos y condiciones | `/terminos`, enlazado desde el pie y desde el paso de pago | A redactar |
| Política de privacidad | `/privacidad`, enlazado desde el pie y desde el login | A redactar |
| Declaración jurada del dueño | Casilla obligatoria antes de pagar | Borrador abajo |
| Aviso anti-estafa | Antes de abrir WhatsApp y en la ficha | Borrador abajo |
| Botón de arrepentimiento | `/arrepentimiento`, enlazado desde el pie de todas las páginas | Política definida, texto a redactar |
| Política de devoluciones | Dentro de los términos | Política definida abajo |
| Consentimiento de emails | Al crear una alerta | A redactar |
| Leyenda de responsabilidad | Pie del sitio | A redactar |

## Políticas definidas

### Quién puede publicar

- Solo dueños o personas autorizadas por el dueño que **no cobran comisión ni honorarios al inquilino**.
- No pueden publicar inmobiliarias, corredores, martilleros ni intermediarios.
- La regla que se hace cumplir es la del cobro al inquilino. Decir "representante autorizado" a secas no alcanza, porque una inmobiliaria también lo es.

### Baja de avisos y devoluciones

| Situación | Qué pasa con la plata |
|---|---|
| El aviso dispara una alerta antes del pago | No se cobra hasta que se revisa. Si se rechaza, nunca hubo cobro |
| El dueño se arrepiente dentro de los 10 días corridos | Se devuelve lo pagado por el mismo medio y el aviso se da de baja |
| Aviso publicado que incumple los términos (por ejemplo, era una inmobiliaria) | Se da de baja sin devolución |
| Aviso pago dado de baja por un motivo que no es culpa del dueño | Se devuelve la parte proporcional de la vigencia no usada |
| El dueño marca "Ya lo alquilé" antes del vencimiento | No hay devolución ni crédito por los días restantes |

La combinación de "arrepentimiento dentro de los 10 días" y "baja sin devolución por incumplimiento" la tiene que definir el abogado: qué prevalece si alguien incumple y además pide arrepentimiento.

### Arrepentimiento

- Plazo: 10 días corridos desde la contratación.
- Sin dar motivos y sin costo.
- El formulario no exige iniciar sesión.
- Al enviarlo se muestra un código de identificación y se manda por email.
- Normativa de referencia: artículo 34 de la Ley 24.240, artículos 1110 y siguientes del Código Civil y Comercial, y Resolución 424/2020 de la Secretaría de Comercio Interior. El abogado confirma la vigencia de cada una.

### Baja voluntaria

El dueño puede dar de baja su aviso o cerrar su cuenta en cualquier momento desde su panel, por el mismo medio por el que contrató.

## Borradores

### Declaración jurada del dueño (borrador, no final)

> Declaro que soy el dueño de esta propiedad o que tengo su autorización para alquilarla, y que nadie le va a cobrar comisión ni honorarios al inquilino. Entiendo que AlquilaCerca es un sitio sin inmobiliarias ni intermediarios. Si esto no se cumple, el aviso se da de baja y no se devuelve lo pagado.

Lo que el sistema guarda al aceptar: fecha y hora, versión del texto, nombre, apellido y DNI declarados, y datos técnicos de la sesión. Ver `declarations` en [datos](../designs/datos.md).

### Aviso anti-estafa (borrador, no final)

> Nunca transfieras una seña antes de visitar la propiedad y comprobar quién es el dueño. AlquilaCerca no pide plata ni códigos por WhatsApp.

## Obligaciones que el sistema tiene que soportar

### Defensa del consumidor

- Botón de arrepentimiento visible en el pie de todas las páginas, salvo en los pasos del quiz de publicar, el ingreso y la edición de un aviso (D-156); sigue en el plan y el pago. Consultar con el abogado si alcanza (duda #11).
- Baja por el mismo medio por el que se contrató.
- Precios mostrados en pesos, finales, antes de pagar.

### Datos personales

- Se guardan nombre, apellido, DNI, email y teléfono. La ley de referencia es la 25.326.
- El DNI se guarda cifrado y solo lo ve un administrador.
- El teléfono del dueño solo se entrega a usuarios con sesión iniciada, y cada entrega queda registrada.
- La ubicación exacta de una propiedad no se publica salvo que el dueño lo active.
- El abogado define si hay que inscribir la base de datos ante la autoridad de aplicación y qué plazo de conservación corresponde.
- Tiene que existir una forma de pedir acceso, corrección y borrado de los datos propios. En el MVP se atiende por email.

### Facturación

- Por ahora no se emiten comprobantes (D-152). Cuando se facture, en el MVP se emite a mano.
- El panel admin exporta el listado de cobros con fecha, monto, nombre, apellido y DNI del pagador, y permite marcar cada uno como facturado.
- Cobra la persona titular de la cuenta de Mercado Pago del proyecto (D-68). Por ahora el sitio no publica sus datos (D-152).
- La condición fiscal y el tipo de comprobante los define Lazar con su contador.

### Emails

- Los emails de servicio (pago, vencimiento, estado del aviso) se mandan siempre.
- Los emails de alertas de búsqueda llevan un enlace para darse de baja con un toque.

## Qué tiene que revisar el abogado

1. Texto final de la declaración jurada y si alcanza para sostener una baja sin devolución.
2. Cómo conviven el arrepentimiento de 10 días y la baja por incumplimiento.
3. Términos y condiciones completos, incluida la limitación de responsabilidad sobre el contenido de los avisos.
4. Política de privacidad, tratamiento del DNI e inscripción de la base de datos.
5. Si corresponde un aviso de cookies por el uso de medición y publicidad.
6. Uso de la marca "AlquilaCerca" y conveniencia de registrarla.
