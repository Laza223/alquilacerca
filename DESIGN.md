# Sistema de diseño de AlquilaCerca

Última actualización: 28/11/2026

Define cómo se ve y cómo habla el sitio. Es la referencia para construir la interfaz en M0 y para revisar cada pantalla después. Las pantallas están en [docs/designs/pantallas.md](docs/designs/pantallas.md).

Desde M0 refleja lo construido: tokens en `src/app/globals.css`, componentes base en `src/components/ui/` y logo en `src/components/brand/`. Se revisan en `/dev/componentes` (solo en desarrollo).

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
| `--color-bg` | `#FCFBF9` | Lienzo general cálido de página |
| `--color-surface` | `#F3F1EC` | Bloques secundarios, campos en reposo y pie |
| `--card` (`bg-card`) | `#FFFFFF` | Tarjetas, hojas, menús y campos enfocados |
| `--color-border` | `#E4E2DA` | Bordes estructurales y divisores |
| `--color-border-strong` | `#C8C4B8` | Bordes de campos, chips y botones secundarios |
| `--color-text` | `#111827` | Texto principal y botones secundarios |
| `--color-text-muted` | `#4B5563` | Texto secundario, datos de apoyo e íconos decorativos |
| `--color-text-placeholder` | `#71717A` | Placeholders de campos |

### Marca y CTA primario

| Token | Valor | Uso |
|---|---|---|
| `--color-primary` | `#0F766E` | CTA principal (uno por pantalla), foco y selección activa |
| `--color-primary-hover` | `#115E59` | Estado al pasar sobre el CTA principal |
| `--color-primary-active` | `#134E4A` | Estado al presionar el CTA principal |
| `--color-primary-tint` | `#F0FDFA` | Fondos suaves de chip o tarjeta seleccionada |

### Acento ámbar

| Token | Valor | Uso |
|---|---|---|
| `--color-accent` | `#D97706` | Borde o ícono de las tres etiquetas |
| `--color-accent-tint` | `#FEF3C7` | Fondo de las tres etiquetas |
| `--color-accent-text` | `#92400E` | Texto de las tres etiquetas |

El ámbar se usa **solo** en tres etiquetas: "Destacado", "Más elegido" y "N% OFF de estreno". En ningún otro lugar.

### WhatsApp

| Token | Valor | Uso |
|---|---|---|
| `--color-whatsapp` | `#15803D` | Fondo del botón "Contactar por WhatsApp" |
| `--color-whatsapp-hover` | `#166534` | Estado al pasar o presionar |

Es el único botón relleno de verde de todo el sitio. El prompt original pedía `#16A34A`, pero con texto blanco da un contraste de 3,3 a 1, por debajo del mínimo de 4,5 a 1 para texto normal. `#15803D` da 5 a 1.

### Semánticos y favoritos

| Token | Valor | Uso |
|---|---|---|
| `--color-favorite` | `#E11D48` | Relleno del corazón de favoritos guardado |
| `--color-success` | `#15803D` | Texto e íconos de confirmación. Nunca como fondo de botón |
| `--color-warning-text` | `#92400E` | Texto de advertencia sobre fondo `#FEF3C7` |
| `--color-danger` | `#DC2626` | Errores, reportes y acciones destructivas |
| `--color-warning-tint` | `#FEF3C7` | Fondo de los avisos de advertencia |

### En el código

Los tokens viven en `src/app/globals.css` (Tailwind 4, bloque `@theme`). La paleta de Tailwind está desactivada: solo existen estos colores.

| Token | Clase de Tailwind |
|---|---|
| `--color-bg`, `--color-surface`, `--color-border` | `bg-bg`, `bg-surface`, `border-border` |
| `--color-text`, `--color-text-muted` | `text-text`, `text-text-muted` |
| `--color-primary*` | `bg-primary`, `bg-primary-hover`, `bg-primary-tint` |
| `--color-accent*` (ámbar) | `border-highlight`, `bg-highlight-tint`, `text-highlight-text` |
| `--color-whatsapp*` | `bg-whatsapp`, `bg-whatsapp-hover` |
| Semánticos | `text-success`, `text-warning-text`, `bg-warning-tint`, `text-danger` |

El ámbar se llama `highlight` en el código porque shadcn/ui usa la palabra `accent` para el gris de los estados de hover. Así el ámbar nunca aparece por accidente en un componente.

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

### Escala fluida

| Nombre | Mobile / Desktop | Familia y peso | Uso |
|---|---|---|---|
| `eyebrow` | 12 / 16 | Jakarta 700 (mayúsculas) | Ancla de sección |
| `display` | 30 → 44 (`clamp`) | Jakarta 700 | Mensaje principal de la home y de publicar |
| `h1` | 24 → 34 (`clamp`) | Jakarta 700 | Título de página |
| `h2` | 20 → 24 (`clamp`) | Jakarta 600 | Título de sección |
| `h3` | 18 / 24 | Jakarta 600 | Título de tarjeta o bloque |
| `price` | 26 → 32 (`clamp`) | Jakarta 700 (`tabular-nums`) | Precio en la ficha y planes |
| `price-card` | 21 / 26 | Jakarta 700 (`tabular-nums`) | Precio en la tarjeta de listado |
| `body` | 16 / 24 | Inter 400 | Texto general |
| `small` | 14 / 20 | Inter 400 | Datos de apoyo |
| `caption` | 12 / 16 | Inter 500 | Etiquetas |

Cada nombre es una clase: `type-eyebrow`, `type-display`, `type-h1`, `type-h2`, `type-h3`, `type-price`, `type-price-card`, `type-body`, `type-small` y `type-caption`.

En escritorio, `display` y `h1` suben un escalón. Los campos de formulario usan 16 píxeles como mínimo: con menos, el iPhone hace zoom al enfocarlos.

## Espaciado y forma

- **Base de espaciado:** 4 píxeles. Se usan 4, 8, 12, 16, 24, 32 y 48.
- **Márgenes laterales en celular:** 16 píxeles.
- **Ancho máximo del contenido:** 1120 píxeles. El quiz y los formularios, 560.
- **Bordes redondeados:** 8 en campos y botones, 12 en tarjetas, 16 en hojas, completo en chips y etiquetas.
- **Sombras:** `--shadow-card` y `--shadow-card-hover` para dar elevación sutil a tarjetas blancas (`#FFFFFF`) sobre el lienzo cálido (`#FCFBF9`), y `--shadow-soft` para hojas y barras fijas inferiores.

## Componentes

| Componente | Descripción |
|---|---|
| Botón principal | Fondo petróleo `#0F766E`, texto blanco, 48 de alto, respuesta táctil `scale-[0.98]`. Uno por pantalla |
| Botón secundario | Borde cálido `#C8C4B8` y texto oscuro `#111827` sobre fondo blanco `#FFFFFF` (sin petróleo, para no competir) |
| Botón Google | Fondo blanco `#FFFFFF`, borde `#C8C4B8`, texto `#111827` e ícono oficial de Google |
| Botón de texto | Texto neutro oscuro `#111827`. Para acciones menores |
| Botón WhatsApp | Fondo verde, ícono de WhatsApp y texto blanco. Solo para contactar al dueño |
| Botón de peligro | Texto rojo, fondo blanco. Para eliminar y dar de baja |
| Chip seleccionable | 44 de alto, borde gris. Seleccionado: borde petróleo y fondo petróleo suave |
| Campo | 48 de alto, fondo de superficie, etiqueta arriba, ayuda y error abajo |
| Precio | Monto con números de ancho fijo y expensas debajo en gris |
| Etiqueta ámbar | "Destacado", "Más elegido", "N% OFF de estreno" |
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

Los componentes parten de shadcn/ui (base Radix) y se ajustan a estos tokens. Construidos en M0: botones (`primary`, `secondary`, `text`, `whatsapp`, `danger`), campo, chip, etiquetas (`HighlightBadge` solo acepta sus tres textos), hoja inferior, aviso, silueta de carga y estado vacío.

Construidos en M1, en `src/components/listing/`: tarjeta de aviso, grilla con su silueta, precio, chips de características, galería (pantalla completa con un diálogo), mapa de zona (MapLibre, se carga al entrar en pantalla), hoja de filtros con la cantidad en vivo, orden, buscador de zonas, búsqueda por código, paginación, botón de compartir, hoja "Muy pronto" para lo que llega en M4 y la pantalla de localidad inactiva. Las fotos de ejemplo de los datos de prueba llevan la leyenda "Foto de ejemplo".

Construidos en M2, en `src/components/publish/`: marco de paso (barra de avance, "Atrás", título y botón fijo abajo), chips de una opción, de varias y Sí/No, campo de monto que agrega los puntos mientras se escribe, mapa con pin fijo en el centro, cargador de fotos (grilla 4:3 con portada, manija para arrastrar, flechas, borrar y reintentar, avance por foto), línea de subidas en curso, aviso de sin conexión y la barra de la vista previa (Editar en hoja inferior y Continuar). La ficha (`ListingDetail`) tiene un modo `preview` para P-28.

## Reglas de uso del color

- En la ficha, el único botón relleno es el de WhatsApp. Guardar, compartir y reportar son botones de texto o íconos.
- El petróleo marca la acción principal en el resto del sitio.
- El ámbar no se usa para advertencias de formulario, para precios ni para enlaces.
- El rojo no se usa para precios ni para descuentos. Un precio tachado va en gris.
- Nunca se comunica algo solo con color: toda etiqueta de estado lleva texto.

## Logo

Archivo de origen: [assets/logo-alquilacerca.webp](assets/logo-alquilacerca.webp), 1024 × 1024, con fondo blanco. En M0 se redibujó como vector: la versión construida vive en `src/components/brand/` y copias en `public/brand/`.

### Qué es

- **Isotipo:** un pin de mapa plano en petróleo `#0F766E`. Adentro, en blanco, la silueta de una casa con techo a dos aguas y aleros. La puerta es un hueco que llega hasta la base y deja ver el petróleo, con un punto ámbar `#D97706` en el centro.
- **Wordmark:** `alquilacerca` en minúsculas, en Plus Jakarta Sans (su "a" es de un solo piso, como la del original). `alquila` en `#0F172A` y peso 600; `cerca` en `#0F766E` y peso 700. Espaciado entre letras de -0,035 em.

### Cómo está construido

Formas geométricas, sin trazado automático. Isotipo redibujado por Lazar sobre una grilla de 100 × 116 (`src/components/brand/logo-geometry.ts`):

| Parte | Construcción |
|---|---|
| Pin | Círculo de radio 44 con centro en (50, 48), unido a la punta (50, 112) por dos curvas |
| Techo | Triángulo con vértice en (50, 20) y aleros de x = 20 a x = 80, a la altura y = 44 |
| Cuerpo | De x = 29 a x = 71, de y = 44 a y = 70 |
| Puerta | Hueco de x = 44 a x = 56, de y = 53 hasta la base |
| Punto ámbar | Centro en (50, 61,5), radio 3,4 |
| Isotipo simplificado | Puerta de x = 41 a x = 59 desde y = 51, techo apenas más ancho y sin punto |

El wordmark son los contornos de las letras de Plus Jakarta Sans (licencia OFL) convertidos a trazos con `pnpm brand:wordmark`. No se escribe como texto: así el logo se ve igual en el sitio, en los emails y en las imágenes, sin depender de que cargue la fuente.

Proporciones de las composiciones (en unidades de 1 em = tamaño de letra del wordmark):

| Composición | Isotipo | Separación | Alineación |
|---|---|---|---|
| Horizontal | 1,6 em de alto | 0,4 em | El centro de las letras coincide con el centro del círculo del pin |
| Vertical | 2,16 em de alto | 0,36 em hasta las letras altas | Todo centrado |

### Variantes

| Variante | Componente | Uso |
|---|---|---|
| Vertical | `<Logo variant="vertical" />` | Home, login, emails |
| Horizontal | `<Logo variant="horizontal" />` o `<LogoHorizontal />` | Barra superior y pie |
| Isotipo | `<Logo variant="mark" />` o `<LogoMark />` | Avatar, marca de agua, ícono de la aplicación |
| Isotipo simplificado | `<LogoMark simplified />` | Menos de 32 píxeles. Se activa solo por debajo de ese alto |
| Una tinta | `theme="mono"` | Toma el color del texto (`currentColor`): blanco sobre fotos y fondos oscuros. La casa y el punto quedan perforados |

Tamaños: `size` en `sm`, `md` o `lg`, o `height` en píxeles. El componente no baja de los mínimos de abajo.

Archivos que derivan del isotipo (`pnpm brand:assets`): ícono de pestaña en vector (`src/app/icon.svg`) y `favicon.ico` de 16, 32 y 48, ícono para iPhone de 180, íconos de 192 y 512 y uno "maskable" para Android, imagen genérica para compartir de 1200 × 630 y el logo en PNG para emails.

### Reglas

- **Tamaño mínimo:** 24 píxeles de alto para el horizontal y 16 para el isotipo simplificado.
- **Área de respeto:** alrededor del logo queda libre un espacio igual a la altura de la "a" del wordmark.
- No se deforma, no se rota, no se le cambian los colores y no se le agregan sombras.
- Sobre una foto se usa siempre la versión de una tinta en blanco.
- El pie del sitio es claro (fondo de superficie) y lleva el logo normal.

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

**Regla del abuelo:** una persona de 70 años, o un dueño que nunca publicó online, tiene que entender cada botón, título y aclaración a la primera lectura. Sin lenguaje de clasificado viejo ni de inmobiliaria, y sin muletillas ("sin fricción", "experiencia única", "solución integral"). Las frases tienen que tener un referente claro: "¿Tenés una casa, depto o local para alquilar? Publicalo vos", no "¿Sos dueño? Publicala vos".

| En vez de | Se escribe |
|---|---|
| Publique su propiedad | Publicá tu propiedad |
| Seleccione un plan | Elegí tu plan |
| Marcar como alquilado | Ya lo alquilé |
| Enviar mensaje | Contactar por WhatsApp |
| Error de validación | Revisá el teléfono: va sin 0 y sin 15 |
| Su aviso ha sido publicado exitosamente | Tu publicación ya está en línea |
| Alquilá sin comisión inmobiliaria | Alquilá sin inmobiliarias |

### Glosario

| Término | Uso |
|---|---|
| Propiedad | Lo que ve, busca y contacta el inquilino ("Número de propiedad", "Reportar esta propiedad"). No "aviso", no "listing", no "anuncio" |
| Publicación | Lo que gestiona el dueño: estado, panel, pago y emails ("Mis publicaciones", "Tu publicación está en revisión") |
| Dueño | Quien publica. No "propietario" en la interfaz |
| Inquilino | Quien busca |
| Expensas | Siempre en plural |
| Ambientes | Siempre completo ("2 ambientes", "Monoambiente"), nunca "amb." |
| Destacado | La publicación con prioridad |
| Cantidades | "1 propiedad", "2 propiedades"; nunca "1 propiedades". Una localidad vacía muestra solo su nombre, sin "0 propiedades" |
| Gratis y precio | Buscar y escribirle al dueño es gratis. Publicar es pago: se dice con claridad ("Armalo sin costo y pagás recién cuando lo publicás") |
| Evitar | "sin comisión", "0% comisión", "honorarios" en títulos, hero y beneficios (decir "sin inmobiliarias" o "sin gastos de inmobiliaria"); "Corredor Oeste" (decir "tu zona" o Luján, Moreno, Pilar y zona); "corredores", "sitio de avisos" |
| N% OFF de estreno | La promoción de lanzamiento por localidad (D-153). En el código y en el panel admin sigue siendo "cupo fundador" |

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
