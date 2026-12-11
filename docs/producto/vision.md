# Visión y modelo de negocio

Última actualización: 28/11/2026

## Qué es AlquilaCerca

Un clasificado de alquileres publicado solo por dueños, sin inmobiliarias. Buscar y escribirle al dueño es gratis. El dueño paga una vez por publicar su aviso durante un plazo. El inquilino busca y contacta gratis.

El modelo replica el de SoloDueños (ver [benchmark](benchmark-soloduenos.md)) y lo aplica a una zona donde SoloDueños casi no tiene avisos: Luján, Moreno, Pilar y zona (oeste del Gran Buenos Aires).

## Qué problema resuelve

**Para el inquilino.** Buscar alquiler de dueño directo hoy es recorrer grupos de Facebook y Marketplace. Los avisos viejos siguen publicados aunque la propiedad ya se alquiló, faltan datos básicos (expensas, mascotas, garantías, ajuste), no hay filtros confiables y aparecen pedidos de seña que son estafas. Los portales grandes están dominados por inmobiliarias.

**Para el dueño.** Publicar en un portal tradicional es caro y engorroso. Publicar en Facebook trae decenas de mensajes con las mismas preguntas y llamadas de inmobiliarias que quieren captar la propiedad.

## Quién paga y cuánto

Paga el dueño, una sola vez por aviso, por Mercado Pago. No hay suscripción ni renovación automática. AlquilaCerca no cobra comisión sobre el alquiler.

### Planes

| Código | Duración | Qué incluye | Rol en la tabla de precios |
|---|---|---|---|
| `m1` | 30 días | Aviso activo, hasta 10 fotos, contacto directo por WhatsApp | Ancla: hace que el siguiente parezca barato |
| `m2` | 60 días | Lo anterior + Destacado + presencia en la home + pieza para redes | "Más elegido" |
| `m3` | 90 días | Lo mismo que `m2` por más tiempo | Opción de mayor ahorro por mes |

Los precios los define Lazar y se editan desde admin, por localidad. Como referencia, SoloDueños cobraba el 28/11/2026: $59.500 (1 mes), $69.500 (2 meses) y $79.500 (3 meses). Los precios iniciales están en D-95.

La vigencia se cuenta en días corridos desde que el aviso sale publicado. Pausar el aviso no frena la vigencia. Al vencer, el aviso deja de verse y el dueño puede renovarlo.

### Días destacados

Un aviso ya publicado puede comprar días de Destacado aparte, desde el panel del dueño: paquetes de 5, 10 o 15 días. Los precios los define Lazar.

La cantidad de días de Destacado que incluye cada plan es configurable (`plans.included_featured_days`). Arranca en 15 días para `m2` y 30 para `m3`; `m1` no incluye destacado (D-95).

### Cupo fundador

Cada localidad arranca con 10 cupos fundador (en pantalla, "N% OFF de estreno"). Mientras queden cupos, el dueño ve el precio de lista tachado y paga un precio fundador bajo, que es un pago real por Mercado Pago. La ficha de planes muestra un contador verdadero: "Sos de los primeros en Luján: pagás con descuento. Quedan 3 lugares."

Reglas:

- Un cupo por persona por localidad.
- El cupo se reserva al tocar "Pagar" y la reserva vence sola a los 30 minutos si no se paga.
- La cantidad de cupos y el precio fundador se editan desde admin, por localidad.
- Agotado el cupo, se cobra precio de lista sin intervención manual.
- Las renovaciones van a precio de lista.

El objetivo del cupo es llenar el catálogo de cada localidad y, a la vez, comprobar que los dueños pagan y que el cobro funciona. No es una fuente de ingresos.

## Dónde arranca

Las 7 localidades del día 1 son Luján, Jáuregui, Open Door, General Rodríguez, Mercedes, Moreno y Pilar. Se sumaron Marcos Paz, Merlo y cinco localidades chicas del partido de Luján (Torres, Pueblo Nuevo, Carlos Keen, Olivera y Cortínez): 14 en total, todas en la provincia de Buenos Aires (D-154). Las localidades chicas no tienen cupo de estreno (D-155).

Sumar una ciudad nueva es una tarea de admin: se crea la localidad, se cargan sus barrios, se define su cupo y sus precios y se activa. No requiere tocar código. Las URLs ya están pensadas para todo el país: `/[provincia]/[localidad]`.

## Alcance del MVP

Entra:

- Alquiler de vivienda permanente (departamento, casa, PH, habitación) y de locales comerciales (local, oficina).
- Publicación por quiz corto con vista previa, plan y pago al final.
- Catálogo público con filtros, ficha de propiedad y páginas por localidad, barrio y tipo.
- Contacto por WhatsApp con login obligatorio (Google o código por email).
- Favoritos y alertas por email para el inquilino.
- Panel del dueño con métricas, pausar, "Ya lo alquilé", editar, renovar y destacar.
- Panel admin: localidades, precios, cupos, cola de revisión, reportes y tablero.
- Botón de arrepentimiento y política de devoluciones.

Queda afuera:

- Venta de propiedades y alquiler temporario.
- Mensajes dentro del sitio (chat entre inquilino y dueño).
- Fotos profesionales y video 360°.
- Pago por transferencia o en efectivo.
- Aplicación móvil nativa.
- Facturación automática (en el MVP se factura a mano con un listado exportable).

Fase 2, sin construir pero prevista en la arquitectura:

- Derivación a empresas de garantía de alquiler (seguros de caución) desde la ficha y desde los emails al inquilino.

## Promesas que el producto tiene que cumplir

Son las reglas que distinguen a AlquilaCerca de un grupo de Facebook. Cada una tiene su mecanismo en los blueprints.

1. **Catálogo vivo.** Un aviso vencido deja de verse al vencer, sin depender de una tarea programada, y a los dueños se les pregunta cada 15 días si ya alquilaron.
2. **Sin inmobiliarias.** Nadie le cobra comisión ni honorarios al inquilino. Quien publica lo declara, y un aviso que lo incumple se da de baja.
3. **Datos completos.** Cada aviso dice precio, expensas, garantías aceptadas, ajuste, duración del contrato y si acepta mascotas.
4. **Teléfono protegido.** El número del dueño nunca está en la página. Solo lo ve una persona con cuenta, y queda registrado.
5. **Zona, no dirección.** El mapa muestra un círculo aproximado, salvo que el dueño elija mostrar la dirección.

## Cómo se mide

Métrica principal: **contactos únicos por WhatsApp por aviso activo**. Es lo que el dueño compra y lo que justifica que vuelva a pagar.

| Etapa | Qué se mide |
|---|---|
| Oferta | Avisos activos por localidad, cupos fundador restantes |
| Publicación | Avance paso a paso del quiz, abandono en cada paso, paso a pago, pago aprobado |
| Demanda | Visitas a fichas, contactos únicos, alertas creadas |
| Calidad | Avisos marcados "Ya lo alquilé", días hasta alquilar, reportes confirmados |
| Ingresos | Cobros por plan, renovaciones, días destacados, pedidos de arrepentimiento |

## Riesgos conocidos

- **Arranque en frío repartido en 7 localidades.** Los primeros avisos se distribuyen en siete catálogos. Una localidad con muy pocos avisos no retiene inquilinos. Las páginas con pocos avisos no se indexan hasta pasar un mínimo, y las alertas por email recuperan al inquilino cuando entra un aviso nuevo.
- **La alternativa del dueño es gratis.** Facebook no cobra. Lo que se le vende al dueño es menos mensajes repetidos, ninguna inmobiliaria llamando y un número de contactos que puede ver.
- **Destacado que deja de destacar.** Si casi todos eligen `m2`, casi todos los avisos son destacados. Por eso los días incluidos son configurables.
- **Tamaño del mercado.** SoloDueños tenía 72 departamentos en alquiler en todo el país el 28/11/2026. El modelo lleva 27 años funcionando, pero el volumen es chico.
- **Moderación manual.** La cola de revisión depende de una persona. Con volumen hay que sumar automatización.
- **Textos legales.** La declaración jurada, los términos y la política de devoluciones necesitan revisión de un abogado antes del lanzamiento (ver [legal](legal.md)).
