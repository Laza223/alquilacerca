# Sistema de diseño de AlquilaCerca

Última actualización: 28/11/2026

Define cómo se ve y cómo habla el sitio. Es la referencia para construir la interfaz en M0 y para revisar cada pantalla después. Las pantallas están en [docs/designs/pantallas.md](docs/designs/pantallas.md).

Este documento es una especificación previa a la construcción. Cuando exista la interfaz, se actualiza con lo que realmente se construyó.

## Principios

1. **Las fotos mandan.** El sitio es claro y luminoso para que las propiedades sean lo que se ve. Modo claro siempre; no hay modo oscuro.
2. **Primero el celular.** La mayor parte del tráfico llega desde Facebook e Instagram en un teléfono. Cada pantalla se diseña a 360 píxeles de ancho y después se ensancha.
3. **Confianza antes que brillo.** Lo usan un dueño de 55 años que va a pagar con Mercado Pago y un inquilino de 25 cansado de estafas. Nada de efectos que distraigan.
4. **Una acción principal por pantalla.**
5. **Todo lo que se toca mide al menos 44 píxeles.** Los botones principales miden 48.

## Colores

### Base

| Token | Valor | Uso |
|---|---|---|
| `--color-bg` | `#FFFFFF` | Fondo de página |
| `--color-surface` | `#F8FAFC` | Tarjetas, campos, bloques secundarios |
| `--color-border` | `#E2E8F0` | Bordes y divisores |
| `--color-text` | `#0F172A` | Texto principal |
| `--color-text-muted` | `#475569` | Texto secundario y datos de apoyo |

### Marca

| Token | Valor | Uso |
|---|---|---|
| `--color-primary` | `#0F766E` | Botones principales, enlaces, elementos activos |
| `--color-primary-hover` | `#115E59` | Estado al pasar o presionar |
| `--color-primary-tint` | `#F0FDFA` | Fondos suaves de selección |

### Acento ámbar

| Token | Valor | Uso |
|---|---|---|
| `--color-accent` | `#D97706` | Borde o ícono de las tres etiquetas |
| `--color-accent-tint` | `#FEF3C7` | Fondo de las tres etiquetas |
| `--color-accent-text` | `#92400E` | Texto de las tres etiquetas |

El ámbar se usa **solo** en tres etiquetas: "Destacado", "Más elegido" y "Cupo fundador". En ningún otro lugar.

### WhatsApp

| Token | Valor | Uso |
|---|---|---|
| `--color-whatsapp` | `#15803D` | Fondo del botón "Contactar por WhatsApp" |
| `--color-whatsapp-hover` | `#166534` | Estado al pasar o presionar |

Es el único botón relleno de verde de todo el sitio. El prompt original pedía `#16A34A`, pero con texto blanco da un contraste de 3,3 a 1, por debajo del mínimo de 4,5 a 1 para texto normal. `#15803D` da 5 a 1.

### Semánticos

| Token | Valor | Uso |
|---|---|---|
| `--color-success` | `#15803D` | Texto e íconos de confirmación. Nunca como fondo de botón |
| `--color-warning-text` | `#92400E` | Texto de advertencia sobre fondo `#FEF3C7` |
| `--color-danger` | `#DC2626` | Errores, reportes y acciones destructivas |

### Contraste comprobado

| Combinación | Relación | Sirve para |
|---|---|---|
| `#0F172A` sobre blanco | 17,9 a 1 | Todo texto |
| `#475569` sobre blanco | 7,6 a 1 | Todo texto |
| Blanco sobre `#0F766E` | 5,5 a 1 | Todo texto |
| Blanco sobre `#15803D` | 5,0 a 1 | Todo texto |
| `#92400E` sobre `#FEF3C7` | 6,4 a 1 | Todo texto |
| Blanco sobre `#DC2626` | 4,8 a 1 | Todo texto |
| `#D97706` sobre blanco | 3,2 a 1 | Solo íconos y bordes. No usar para texto |

## Tipografía

| Familia | Uso |
|---|---|
| Plus Jakarta Sans | Títulos |
| Inter | Interfaz, cuerpo, filtros y números |

Las dos se sirven desde el propio sitio, en formato variable y solo con los caracteres del español.

Todo precio, expensa y cifra usa números de ancho fijo (`font-variant-numeric: tabular-nums`), para que las columnas de precios queden alineadas.

### Escala

| Nombre | Tamaño / interlineado | Familia y peso | Uso |
|---|---|---|---|
| `display` | 28 / 34 | Jakarta 700 | Mensaje principal de la home |
| `h1` | 24 / 30 | Jakarta 700 | Título de página |
| `h2` | 20 / 26 | Jakarta 600 | Título de sección |
| `h3` | 18 / 24 | Jakarta 600 | Título de tarjeta |
| `price` | 24 / 28 | Inter 700 | Precio en la ficha |
| `body` | 16 / 24 | Inter 400 | Texto general |
| `small` | 14 / 20 | Inter 400 | Datos de apoyo |
| `caption` | 12 / 16 | Inter 500 | Etiquetas |

En escritorio, `display` y `h1` suben un escalón. Los campos de formulario usan 16 píxeles como mínimo: con menos, el iPhone hace zoom al enfocarlos.

## Espaciado y forma

- **Base de espaciado:** 4 píxeles. Se usan 4, 8, 12, 16, 24, 32 y 48.
- **Márgenes laterales en celular:** 16 píxeles.
- **Ancho máximo del contenido:** 1120 píxeles. El quiz y los formularios, 560.
- **Bordes redondeados:** 8 en campos y botones, 12 en tarjetas, 16 en hojas, completo en chips y etiquetas.
- **Sombras:** una sola, suave, para hojas y para la barra fija inferior. Las tarjetas usan borde, no sombra.

## Componentes

| Componente | Descripción |
|---|---|
| Botón principal | Fondo petróleo, texto blanco, 48 de alto. Uno por pantalla |
| Botón secundario | Borde y texto petróleo, fondo blanco |
| Botón de texto | Solo texto petróleo. Para acciones menores |
| Botón WhatsApp | Fondo verde, ícono de WhatsApp y texto blanco. Solo para contactar al dueño |
| Botón de peligro | Texto rojo, fondo blanco. Para eliminar y dar de baja |
| Chip seleccionable | 44 de alto, borde gris. Seleccionado: borde petróleo y fondo petróleo suave |
| Campo | 48 de alto, fondo de superficie, etiqueta arriba, ayuda y error abajo |
| Precio | Monto con números de ancho fijo y expensas debajo en gris |
| Etiqueta ámbar | "Destacado", "Más elegido", "Cupo fundador" |
| Etiqueta de estado | Gris para borrador y pausado, petróleo para publicado, rojo para dado de baja |
| Tarjeta de aviso | Foto en proporción 4:3, datos debajo, corazón sobre la foto |
| Galería | Fotos que se deslizan, con contador. Pantalla completa al tocar |
| Hoja inferior | Sube desde abajo con un tirador. Para filtros, login, contacto y reporte |
| Barra fija inferior | Precio y botón de contacto en la ficha; botón de avanzar en el quiz |
| Barra de avance | Línea fina arriba del quiz, sin números de paso |
| Tarjeta de plan | Duración, precio total, precio por mes, ahorro y lo que incluye |
| Mapa de zona | Círculo petróleo translúcido de 400 metros, sin pin |
| Aviso | Franja con ícono y texto. Para la nota anti-estafa y las aclaraciones |
| Silueta de carga | Bloques grises con la forma del contenido que viene |
| Estado vacío | Ilustración simple, una frase y una acción |

Los componentes parten de shadcn/ui y se ajustan a estos tokens.

## Reglas de uso del color

- En la ficha, el único botón relleno es el de WhatsApp. Guardar, compartir y reportar son botones de texto o íconos.
- El petróleo marca la acción principal en el resto del sitio.
- El ámbar no se usa para advertencias de formulario, para precios ni para enlaces.
- El rojo no se usa para precios ni para descuentos. Un precio tachado va en gris.
- Nunca se comunica algo solo con color: toda etiqueta de estado lleva texto.

## Logo

Archivo de origen: [assets/logo-alquilacerca.webp](assets/logo-alquilacerca.webp), 1024 × 1024, con fondo blanco. En M0 se redibuja como vector.

### Qué es

- **Isotipo:** un pin de mapa plano en petróleo `#0F766E`. Adentro, en blanco, la silueta de una casa con techo a dos aguas. La puerta es un hueco que deja ver el petróleo, con un punto ámbar `#D97706` en el centro.
- **Wordmark:** `alquilacerca` en minúsculas, tipografía geométrica sin serifas. `alquila` en `#0F172A`, `cerca` en `#0F766E` y algo más pesada.

### Cómo se redibuja

El vector se construye con formas geométricas, no con trazado automático. El trazado automático deja curvas irregulares y un archivo más pesado.

| Parte | Construcción |
|---|---|
| Pin | Un círculo unido a una punta inferior por dos rectas tangentes |
| Techo | Un triángulo isósceles cuyos aleros sobresalen del cuerpo |
| Cuerpo | Un rectángulo debajo del techo |
| Puerta | Un rectángulo recortado, centrado, apoyado en la base del cuerpo |
| Punto | Un círculo centrado en la puerta |

Medidas tomadas píxel a píxel del archivo original (1024 × 1024), como punto de partida:

| Parte | Medida |
|---|---|
| Círculo del pin | Centro en (512, 400), radio 143 |
| Punta del pin | (512, 620) |
| Vértice del techo | (511, 312) |
| Aleros | De x = 422 a x = 602, a la altura y = 393 |
| Cuerpo | De x = 446 a x = 577, de y = 395 a y = 475 |
| Puerta | De x = 494 a x = 529, de y = 420 (aproximado) a y = 475 |
| Punto ámbar | Centro en (512, 449), radio 6 |
| Wordmark | De x = 174 a x = 849. Altura de las letras bajas: 62 (de y = 679 a y = 741) |

Al redibujar se ajustan a números redondos y se centra todo sobre el eje vertical.

El wordmark se convierte a trazos dentro del vector. No se escribe como texto con una tipografía del sitio: la "a" del logo es de un solo piso y la de Plus Jakarta Sans es de dos.

### Variantes

| Variante | Componente | Uso |
|---|---|---|
| Vertical | `<Logo />` | Home, login, emails |
| Horizontal | `<LogoHorizontal />` | Barra superior |
| Isotipo | `<LogoMark />` | Avatar, marca de agua, ícono de la aplicación |
| Isotipo simplificado | `<LogoMark simplified />` | Menos de 32 píxeles: sin punto ámbar y con la puerta más ancha |
| Una tinta, blanco | Propiedad `tone="white"` | Sobre fotos y fondos oscuros |

Archivos que derivan del isotipo: ícono de pestaña en vector, íconos de 192 y 512 píxeles, ícono para iPhone e imagen genérica para compartir.

### Reglas

- **Tamaño mínimo:** 24 píxeles de alto para el horizontal y 16 para el isotipo simplificado.
- **Área de respeto:** alrededor del logo queda libre un espacio igual a la altura de la "a" del wordmark.
- No se deforma, no se rota, no se le cambian los colores y no se le agregan sombras.
- Sobre una foto se usa siempre la versión blanca.

## Fotos e imágenes

- Las fotos de propiedades se muestran en proporción 4:3 en tarjetas y completas en la galería. Nunca se deforman: se recortan al centro.
- Mientras carga una foto se ve un bloque del color de superficie.
- Texto alternativo automático: "Foto 2 de 8: departamento en Centro, Luján".
- No se usan fotos de banco de imágenes de personas sonriendo. Las ilustraciones de los estados vacíos son de línea simple en petróleo.

## Movimiento

- Transiciones cortas, de 150 a 200 milisegundos, solo para hojas, cambios de paso del quiz y estados de botones.
- Si la persona pidió reducir el movimiento en su dispositivo, las transiciones se quitan.

## Voz y tono

Español rioplatense con voseo. Frases cortas, sin tecnicismos y sin exclamaciones.

| En vez de | Se escribe |
|---|---|
| Publique su propiedad | Publicá tu propiedad |
| Seleccione un plan | Elegí tu plan |
| Marcar como alquilado | Ya lo alquilé |
| Enviar mensaje | Contactar por WhatsApp |
| Error de validación | Revisá el teléfono: va sin 0 y sin 15 |
| Su aviso ha sido publicado exitosamente | Tu aviso ya está publicado |

### Glosario

| Término | Uso |
|---|---|
| Aviso | La publicación de una propiedad. No "listing", no "anuncio" |
| Dueño | Quien publica. No "propietario" en la interfaz |
| Inquilino | Quien busca |
| Expensas | Siempre en plural |
| Ambientes | Abreviado "amb." en tarjetas |
| Destacado | El aviso con prioridad |
| Cupo fundador | La promoción de lanzamiento por localidad |

### Formatos

- Pesos: `$450.000`. Dólares: `US$ 650`.
- Fechas: `28/11/2026`. En textos: "28 de noviembre".
- Superficie: `45 m²`.

## Accesibilidad

- Contraste mínimo de 4,5 a 1 para texto y de 3 a 1 para íconos y bordes de controles.
- Todo control tiene nombre accesible, y todo campo tiene su etiqueta visible.
- El foco del teclado se ve siempre, con un contorno petróleo.
- Las hojas atrapan el foco mientras están abiertas y se cierran con Escape.
- Los errores de formulario se anuncian junto al campo y no dependen del color.
