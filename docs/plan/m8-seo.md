# M8 · Buscadores

Última actualización: 11/12/2026

## Objetivo

Que AlquilaCerca aparezca en la primera página de Google para "alquiler dueño directo en [localidad]" en cada localidad activa, y para las búsquedas de dueños ("publicar alquiler sin inmobiliaria").

## Punto de partida

Relevado el 11/12/2026 contra el sitio en producción y el código.

| Qué | Estado |
|---|---|
| Sitio visible para los buscadores | No. El interruptor `SITE_INDEXABLE` está apagado: `robots.txt` bloquea todo y cada página lleva la marca de no indexar |
| Direcciones, títulos, descripciones y direcciones canónicas | Hechos |
| Datos estructurados de ficha, listado, migas y organización | Hechos |
| Mapa del sitio | Hecho, pero solo trae la home mientras no haya zonas con avisos suficientes |
| Imagen propia por aviso y por zona al compartir | Pendiente de M7 |
| Alta en Google Search Console y en Bing | Pendiente |

Lo que frenaba antes de abrir:

1. `/publicar` es la página de presentación para dueños y estaba bloqueada entera en `robots.txt`.
2. El pie enlazaba los tipos de propiedad a `/buscar`, que no se indexa.
3. Los títulos no decían la provincia. Luján, Merlo, Mercedes y Pilar tienen homónimos en otras provincias.
4. Las páginas de localidad no tenían texto propio: con pocos avisos, una era casi igual a la otra.
5. El mapa del sitio no incluía la ayuda, las páginas legales ni `/publicar`.

## Competencia

Búsquedas hechas el 11/12/2026. Los conteos son una foto del día.

| Sitio | Qué tiene en la zona | Dónde le ganamos |
|---|---|---|
| Mercado Libre Inmuebles | Ocupa casi todos los resultados de "dueño directo + localidad". En Luján, entre 14 y 21 avisos de dueño sobre 453 alquileres; en Moreno, unos 30 sobre 1.200; en Pilar, 78 sobre 2.476 | Su "dueño directo" es un filtro donde se mezclan temporarios, quintas e inmobiliarias. Acá hay solo alquiler permanente, con los datos completos y avisos vigentes |
| Zonaprop | Una página "dueño directo en Luján" con 3 propiedades. Muestra el precio promedio en la página | Con pocos avisos reales ya hay más oferta de dueño que la suya |
| Argenprop | 14 departamentos en Luján, de inmobiliarias | No compite por "dueño directo" |
| Agregadores (Mitula y parecidos) | Repiten avisos de otros sitios | Contenido propio y al día |
| SoloDueños | No aparece en las búsquedas de la zona | Confirma el hueco descripto en [visión](../producto/vision.md) |
| Sitios de guías | Rankean por "alquilar sin inmobiliaria" y "modelo de contrato" | Guías con mirada local |

"Alquiler en Luján" a secas es de los portales grandes y no se les gana el primer año. "Alquiler dueño directo en [localidad]" sí se puede ganar: ahí los grandes tienen muy poca oferta real y sus páginas son filtros genéricos.

No se midieron volúmenes de búsqueda: no hay una herramienta conectada. Los datos reales salen de Search Console al mes de abrir el sitio, y con eso se reordenan las prioridades.

## A qué búsquedas se apunta

| Grupo | Ejemplos | Página que responde |
|---|---|---|
| Inquilino: dueño directo y lugar | "alquiler dueño directo luján", "alquiler sin inmobiliaria moreno" | Localidad |
| Inquilino: tipo y lugar | "departamentos en alquiler general rodríguez", "casas en alquiler open door" | Tipo en localidad y en barrio |
| Dueño | "publicar alquiler dueño directo", "dónde publicar mi departamento en alquiler" | `/publicar` y una guía |
| Precio | "cuánto sale un alquiler en luján" | Bloque de precios en la localidad |
| Informativas | "cómo evitar estafas al alquilar", "qué pedirle a un inquilino" | Guías |
| Característica y lugar | "alquiler acepta mascotas pilar" | Páginas por característica, recién cuando haya avisos para llenarlas |

## Depende de

M7. Lazar aporta: la decisión de abrir el sitio a los buscadores, el registro de verificación en el DNS, los valores de configuración y la aprobación de cada texto.

## Alcance

- Arreglos previos a la apertura.
- Apertura a los buscadores y alta en sus consolas.
- Guías y bloque de precios por localidad.
- Piezas para conseguir enlaces locales.

## Fuera de alcance

- Publicidad paga.
- Páginas por característica o por rango de precio mientras no haya avisos para llenarlas. Una página vacía resta.
- Ficha en Google Maps: es para negocios con local o atención presencial.
- Imagen propia por aviso y por zona: sigue en M7.

## Tareas

### Fase 1 · Antes de abrir

1. **Página para dueños.** `/publicar` se indexa, con su dirección canónica y sus preguntas frecuentes en datos estructurados. Los pasos del quiz (`/publicar/…`) siguen bloqueados.
2. **Pie.** La columna de tipos enlaza combinaciones de tipo y localidad que cumplen la condición para indexarse ("Departamentos en Luján"). Si no hay ninguna, la columna no se muestra.
3. **Provincia.** El título de la localidad y de sus tipos, y todas las descripciones de zona, nombran la provincia.
4. **Mapa del sitio.** Suma `/publicar`, `/ayuda`, `/terminos` y `/privacidad`, y la fecha de última modificación de la home.
5. **Texto de localidad.** La página de localidad y la de tipo en localidad muestran un bloque armado con datos reales: cantidad, tipos, rango de precios, barrios con avisos y cómo es el contacto. No aparece con filtros, en páginas siguientes ni sin avisos.
6. **Organización.** Los datos estructurados de la home suman el email de atención.

### Fase 2 · Apertura

7. **Chequeo previo.** Comprobar que en producción no queden avisos ni barrios de prueba y que la ayuda y las páginas legales muestren los textos definitivos.
8. **Interruptor.** Prender `SITE_INDEXABLE` en producción y volver a desplegar. Lo decide Lazar.
9. **Comprobación.** `robots.txt` abierto, páginas sin la marca de no indexar y mapas del sitio con contenido.
10. **Consolas.** Alta en Google Search Console y en Bing Webmaster Tools, y envío de los dos mapas del sitio.
11. **Mínimo para indexar.** Revisar `min_listings_to_index` desde admin. Conviene un valor bajo: en este nicho el competidor rankea con muy pocos avisos.
12. **Foto de partida.** Páginas indexadas y rendimiento medido en visitas reales. A los 30 días, las primeras búsquedas.

### Fase 3 · Contenido propio

13. **Guías.** `/guias` y `/guias/[slug]`, con datos estructurados de artículo, migas, enlaces desde el pie, la home y `/publicar`, y lugar en el mapa del sitio. Reusa el componente que muestra las páginas legales.
14. **Precios por localidad.** Bloque con la mediana de los avisos visibles, solo donde haya una muestra suficiente. El mínimo sale de `app_settings`.
15. **Aviso inmediato a Bing.** Cuando un aviso se publica, cambia lo que muestra o deja de estar, se informa su dirección por IndexNow (no por el nombre del dueño ni por cada foto suelta).

Calendario:

| Semana | Pieza | Para quién |
|---|---|---|
| 3 y 4 | Guía "Cómo publicar tu alquiler sin inmobiliaria" | Dueño |
| 4 y 5 | Guía "Cómo evitar estafas al buscar alquiler" | Inquilino |
| 6 y 7 | Guía "Qué pedirle a un inquilino: garantías y requisitos" | Dueño |
| 8 | Guía "Alquilar en Luján siendo estudiante" | Inquilino |
| 9 y 10 | Bloque de precios por localidad | Los dos |
| 11 y 12 | Aviso inmediato a Bing | |

Ritmo: dos guías por mes. Cada una se publica recién cuando Lazar aprueba el texto; las que tocan contratos o garantías, con más razón.

### Fase 4 · Enlaces y autoridad

No es código. Lo hace Lazar con piezas preparadas para cada caso:

16. **Medios locales.** Nota de lanzamiento y, después, un informe trimestral de cuánto sale alquilar en cada localidad con datos propios.
17. **Universidad y centros de estudiantes de Luján.** Que enlacen la página de Luján como recurso para alumnos.
18. **Grupos de Facebook de alquileres.** Esos enlaces no cuentan para Google, pero traen las primeras visitas y las búsquedas por el nombre del sitio.
19. **Páginas por característica.** "Acepta mascotas", "sin expensas", cuando una localidad tenga avisos para llenarlas.

## Archivos principales

| Ruta | Para qué |
|---|---|
| `src/lib/seo.ts` | Títulos, descripciones, texto de localidad y datos estructurados |
| `src/app/robots.ts`, `src/app/sitemap.ts` | Qué se rastrea y qué se informa |
| `src/modules/listings/sitemap.ts` | Páginas de zona, páginas fijas y enlaces del pie |
| `src/components/layout/site-footer.tsx` | Pie |
| `src/app/publicar/page.tsx` | Página para dueños |
| `src/app/(public)/[province]/[locality]/zone-page.tsx` | Páginas de zona |
| `src/app/(public)/guias/` | Guías |

## Criterios de aceptación

1. Con el interruptor prendido, `robots.txt` deja pasar `/publicar` y bloquea `/publicar/tipo`.
2. El pie no tiene enlaces a `/buscar`.
3. El título de `/buenos-aires/lujan` nombra la provincia.
4. El mapa del sitio incluye `/publicar`, `/ayuda`, `/terminos` y `/privacidad`.
5. La página de una localidad con avisos muestra su bloque de texto, y no lo muestra con filtros ni en la página 2.
6. Nada de lo nuevo lee avisos por fuera de `src/modules/listings/public.ts`.
7. Después de abrir: Search Console informa como indexables la home, una localidad, una ficha y `/publicar`.

## Cómo se mide

| Métrica | Hoy | Mes 3 | Mes 6 | Mes 12 |
|---|---|---|---|---|
| Páginas indexadas | 0 | Todas las que cumplen la condición | Las mismas y las guías | Las mismas y las de característica |
| "alquiler dueño directo [localidad]" | No aparece | Indexado en las localidades con avisos | Primera página en Luján y dos o tres más | Entre los tres primeros donde haya catálogo |
| Búsqueda por "AlquilaCerca" | No aparece | Primer resultado | Primer resultado | Primer resultado con enlaces internos |
| Clics desde buscadores por mes | 0 | Se fija con Search Console al mes 1 | Según el mes 1 | Según el mes 6 |
| Rendimiento en visitas reales | Sin datos | Dentro de los objetivos | Dentro de los objetivos | Dentro de los objetivos |
| Sitios que enlazan | 0 | 3 a 5 locales | 10 | 20 |

No se fijan números de tráfico hasta tener datos de Search Console.

## Riesgos

- **Catálogo vacío.** Sin avisos no hay páginas que indexar. Los buscadores acompañan al cupo fundador, no lo reemplazan: los primeros meses las visitas vienen de Facebook y de la publicidad.
- **Dominio nuevo.** Google tarda entre tres y seis meses en confiar en un sitio nuevo. El efecto de la fase 1 se ve recién ahí.
- **Abrir con datos de prueba.** Un barrio o un aviso inventado quedaría indexado. Por eso la tarea 7 va antes del interruptor.
