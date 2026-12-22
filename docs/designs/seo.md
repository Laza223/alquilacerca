# SEO

Última actualización: 11/12/2026

Define las direcciones del sitio, qué se le muestra a los buscadores y cómo se ve un aviso cuando se comparte. La estructura copia lo que funciona en SoloDueños (páginas por tipo y por zona, enlaces entre ellas) sobre direcciones pensadas para todo el país.

## Mapa de direcciones

| Página | Dirección | Ejemplo |
|---|---|---|
| Home | `/` | |
| Localidad | `/[provincia]/[localidad]` | `/buenos-aires/lujan` |
| Tipo en una localidad | `/[provincia]/[localidad]/[tipo]` | `/buenos-aires/lujan/departamentos` |
| Barrio | `/[provincia]/[localidad]/[barrio]` | `/buenos-aires/lujan/centro` |
| Tipo en un barrio | `/[provincia]/[localidad]/[barrio]/[tipo]` | `/buenos-aires/lujan/centro/departamentos` |
| Ficha | `/propiedad/[descripcion]-[codigo]` | `/propiedad/departamento-2-ambientes-lujan-centro-1042` |
| Guías | `/guias` y `/guias/[slug]` | `/guias/publicar-alquiler-sin-inmobiliaria` |
| Buscador libre | `/buscar?...` | No indexable |

### Palabras de tipo

| `property_type` | En la dirección |
|---|---|
| `apartment` | `departamentos` |
| `house` | `casas` |
| `ph` | `ph` |
| `room` | `habitaciones` |
| `shop` | `locales` |
| `office` | `oficinas` |

El tercer tramo de la dirección puede ser un tipo o un barrio. Primero se compara contra las seis palabras de tipo; si no coincide, se busca un barrio. Por eso un barrio no puede llamarse igual que un tipo (ver [datos](datos.md)).

### Reglas de las direcciones

- Minúsculas, sin acentos ni eñes, palabras separadas por guiones.
- El `slug` de una localidad es único dentro de su provincia. Si dos localidades de la misma provincia se llaman igual, la segunda lleva el partido: `san-jose-lujan`.
- La ficha se identifica por el código del final. El texto de adelante es descriptivo: si cambia, la dirección vieja redirige a la nueva.
- La parte descriptiva de la ficha se arma con tipo, ambientes, localidad y barrio. No incluye el título libre del dueño ni la calle.

## Qué se indexa

| Página | Se indexa | Condición |
|---|---|---|
| Home | Sí | |
| Localidad, barrio y sus tipos | Sí | Solo si tiene al menos `min_listings_to_index` avisos visibles. Si no, queda marcada para no indexar, pero sus enlaces se siguen |
| Ficha de aviso visible | Sí | |
| Ficha de aviso `rented` | Sí, durante 30 días | Muestra "Alquilado" y avisos parecidos |
| Ficha de aviso vencido, eliminado o rechazado | No | Responde 404 y muestra "Este aviso ya no está disponible" con avisos de la zona (P-06). Un código que nunca se publicó responde 404 con "No encontramos este aviso" |
| Ficha de aviso `rented` hace más de 30 días | No | Igual que el caso anterior |
| `/buscar` | No | Su dirección canónica apunta a la página de zona más cercana |
| `/publicar` (presentación para dueños) | Sí | Es la página que responde a "publicar alquiler dueño directo" |
| Pasos de publicar, panel, admin, login, pago | No | Bloqueadas también en `robots.txt` |
| Páginas legales y de ayuda | Sí | |
| Guías | Sí | Cada guía se publica cuando Lazar aprueba el texto |

Una página de zona vacía o casi vacía le resta calidad al sitio ante los buscadores. Por eso se indexa recién cuando tiene contenido.

### Paginación y filtros

- Las páginas de zona se paginan con `?pagina=2`. Cada página se indexa y tiene su propia dirección canónica.
- Los filtros extra (precio, ambientes, mascotas) van como parámetros y no generan páginas indexables: la dirección canónica es la de la zona sin filtros.
- El orden por defecto es destacados primero y después más recientes.
- Parámetros, en español y siempre los mismos en zona y en `/buscar`: `tipo`, `localidad`, `barrio`, `moneda` (`ars` o `usd`), `precio_min`, `precio_max`, `ambientes` (mínimo), `mascotas=1`, `sin_expensas=1`, `garantia` (se repite: `recibo`, `garante`, `caucion`, `a-convenir`), `cochera=1`, `superficie_min` (locales y oficinas), `orden` (`recientes`, `menor-precio`, `mayor-precio`), `pagina` y `codigo`.
- Con localidad elegida, los filtros llevan a la dirección de la zona (`/buenos-aires/lujan/departamentos?mascotas=1`). Sin localidad, a `/buscar?…`. Una sola función (`buildCatalogUrl`) arma las dos.
- Si una ficha cambia de título o de zona, la dirección vieja redirige de forma permanente a la nueva.

## Título y descripción de cada página

| Página | Título | Descripción |
|---|---|---|
| Home | Alquileres dueño directo en Luján, Moreno, Pilar y zona · AlquilaCerca | Qué es el sitio y dónde opera |
| Localidad | Alquileres dueño directo en [localidad], [provincia] · AlquilaCerca | Cantidad de avisos, rango de precios y tipos disponibles |
| Tipo en localidad | [Tipo en plural] en alquiler en [localidad], [provincia] · dueño directo | Cantidad y rango de precios |
| Barrio | Alquileres en [barrio], [localidad] · dueño directo | Cantidad y rango de precios |
| Ficha | [Tipo] [ambientes] amb. en alquiler en [barrio], [localidad] · [precio] | Primeras líneas de la descripción y condiciones principales |
| Publicar | Publicá tu alquiler sin inmobiliaria, dueño directo · AlquilaCerca | Qué se publica, dónde y cómo llegan las consultas |

Los textos finales los aprueba Lazar. Los números (cantidad, rango de precios) salen de los avisos visibles y se actualizan solos.

La provincia va en el título de la localidad y de sus tipos, y en todas las descripciones de zona. Varias localidades tienen homónimos en otras provincias (Luján de Cuyo, Merlo de San Luis) y sin la provincia el buscador las confunde.

### Texto de localidad

La página de localidad y la de tipo en localidad muestran, debajo del listado, un bloque de texto armado con los avisos visibles: cantidad, tipos, rango de precios, barrios con avisos y cómo es el contacto. Es lo que distingue una localidad de otra cuando hay pocos avisos. No aparece en páginas de barrio, con filtros, de la página 2 en adelante ni cuando la zona no tiene avisos.

## Datos estructurados

- **Ficha:** aviso inmobiliario con nombre, descripción, fotos, precio, moneda, localidad, provincia, ambientes y superficie.
- **Listados:** lista de elementos con la dirección de cada ficha.
- **Todas las páginas de zona y las fichas:** migas de pan.
- **Home:** organización (con el email de atención) y sitio.
- **Publicar:** sus preguntas frecuentes.
- **Guías:** artículo firmado por el sitio, con fecha de publicación y de actualización, y migas de pan.

Lo que nunca va en los datos estructurados: teléfono, email, nombre completo del dueño, calle y coordenadas exactas. La calle y las coordenadas van solo si el dueño activó "Mostrar la dirección exacta"; en ese caso se usa el punto real.

## Imagen para compartir

Cada aviso tiene su propia imagen para cuando el enlace se comparte en WhatsApp o Facebook. SoloDueños usa una imagen genérica para todos; esta es una mejora deliberada.

| Aspecto | Definición |
|---|---|
| Tamaño | 1200 × 630 píxeles |
| Contenido | Foto de portada, precio grande, tipo y ambientes, barrio y localidad, sello "Dueño directo" y logo |
| Lo que no lleva | Calle, teléfono, nombre del dueño |
| Formato | JPG de menos de 300 KB, para que WhatsApp lo muestre siempre |
| Cuándo se genera | Al pedirla: la primera vez que alguien (o una red social) abre su dirección. La guarda la caché de Vercel |
| Dónde se sirve | `/og/propiedad/[código]?v=[versión]`, armada con la lectura pública del aviso (`src/modules/media/og-image.tsx`) |
| Caché | La versión sale de lo que muestra la imagen (precio, tipo, ambientes, zona, portada y si ya se alquiló). Si algo cambia, cambia la dirección y las redes toman la imagen nueva. Una versión vieja redirige a la vigente sin armar otra imagen. La vigente se guarda un día: si moderación da de baja un aviso, su imagen deja de servirse en menos de 24 horas. Si no se pudo bajar la portada, cinco minutos |

No se guarda en el almacenamiento de fotos: generarla al pedirla evita una tarea más al publicar y sale igual de rápido desde la caché. Las columnas `og_image_key` y `og_image_version` de `listings` quedan sin uso.

Las páginas de localidad (y sus barrios y tipos) usan una imagen propia con el nombre de la localidad, la provincia y el logo, en `/og/zona/[provincia]/[localidad]`. El resto usa la imagen genérica de la marca.

Las tres imágenes usan las tipografías de la marca (Plus Jakarta Sans para el precio y los títulos, Inter para el resto), en TTF y solo con caracteres latinos, desde `src/modules/media/fonts/`. El generador no lee WOFF2.

### Imagen para Instagram

Con el mismo motor sale un posteo y una historia de cada aviso, para que el dueño los suba a Instagram (D-160).

| Aspecto | Definición |
|---|---|
| Tamaños | Posteo 1080 × 1350 (4:5, lo más alto que muestra el feed). Historia 1080 × 1920, con 250 píxeles arriba y 250 abajo sin datos, donde Instagram pone su barra y el campo para responder |
| Idea | El cartel "Dueño alquila" que se cuelga en la calle: se reconoce al instante y dice lo que distingue al sitio |
| Contenido | Sobre petróleo: "Dueño alquila" a todo el ancho, hasta tres fotos, precio con expensas, una frase ("Departamento de 2 ambientes en Centro, Luján"), los datos que entran en un renglón (dormitorios, m², mascotas, cochera, vidriera, depósito, amoblado, baños, patio), logo y "Código N en alquilacerca.com" |
| Fotos | Con tres o más, la portada grande y las dos siguientes chicas. Con una o dos, la portada sola |
| Lo que no lleva | Calle, teléfono, nombre del dueño. Sale de la lectura pública, como la imagen para WhatsApp |
| Dónde se sirve | `/og/propiedad/[código]/posteo?v=[versión]` y `/og/propiedad/[código]/historia?v=[versión]`. La versión se calcula sobre todo lo que muestra (`listingSocialContent`), así que cambia con el precio, las expensas, los datos o las fotos. Misma caché que la imagen para WhatsApp; si falta bajar una foto va una sola, recortada a ese tamaño, y se guarda cinco minutos |
| Para qué avisos | Solo los que se ven en el catálogo. Uno pausado, vencido, alquilado o dado de baja da 404 |
| Texto sugerido | "Alquilo departamento de 2 ambientes en Centro, Luján, a $450.000 por mes. Trato directo con el dueño. Mirá las fotos en alquilacerca.com (código 1002) y escribime por WhatsApp desde ahí." Instagram no deja enlaces en los posteos: el código se busca en el sitio |
| Dónde se baja | Hoja "Imagen para Instagram" (P-64) desde P-51 y desde la pantalla de pago aprobado; admin desde P-75 |

## Enlaces internos

Copiado de SoloDueños, que enlaza cada página con sus vecinas:

- **En la ficha:** migas de pan (provincia, localidad, barrio, tipo), "Destacados cerca", "Búsquedas relacionadas" (mismo tipo en la localidad, otros tipos en el barrio) y un llamado a publicar en esa zona.
- **En una página de zona:** otros tipos en la misma zona, el mismo tipo en zonas vecinas y los barrios de la localidad.
- **En el pie:** las localidades activas y las combinaciones de tipo y localidad con más avisos ("Departamentos en Luján"). El pie no enlaza a `/buscar`.
- **En la home:** localidades activas con su cantidad de avisos.

Solo se enlazan páginas que cumplen la condición para indexarse.

## Mapa del sitio y robots

- El mapa del sitio se genera solo, con las páginas indexables y su fecha de última modificación, en dos archivos: `/sitemap/zonas.xml` (home, zonas con contenido, `/publicar`, ayuda, páginas legales y guías) y `/sitemap/fichas.xml` (fichas visibles y alquiladas recientes). `robots.txt` apunta a los dos.
- `robots.txt` permite el sitio público y bloquea `/api`, `/mi-cuenta`, `/admin`, `/publicar/` (los pasos, no la presentación), `/pago`, `/ingresar`, `/a` y `/buscar`.
- El mapa del sitio se envía a Google Search Console al lanzar.

## Privacidad frente a recolectores

Lo que ve un buscador es lo mismo que ve cualquier visitante sin cuenta: nunca el teléfono, nunca el punto exacto, nunca la calle (salvo que el dueño la active). No hay una versión "para buscadores" con más datos.

El barrio y la localidad alcanzan para posicionar "alquiler en [barrio]". La dirección exacta no suma posicionamiento y sí expone al dueño.

## Rendimiento

Los buscadores miden la velocidad. Los objetivos están en [mvp-alquilacerca](mvp-alquilacerca.md). Lo que más pesa en una ficha:

- La foto de portada se carga con prioridad, en el ancho de la pantalla.
- El resto de las fotos se carga al deslizar.
- El mapa se carga cuando el visitante se acerca a esa parte de la página.
- Las tipografías se sirven desde el propio sitio.

## Para después del lanzamiento

El plan y el calendario están en [M8](../plan/m8-seo.md).

- Guías para dueños e inquilinos de la zona, en `/guias`. El contenido vive en `src/content/guides/` y usa el mismo componente que las páginas legales. El pie y `/publicar` las enlazan.
- Precios por localidad calculados con los propios avisos.
- Páginas por característica ("acepta mascotas", "sin expensas") cuando haya volumen para llenarlas.
