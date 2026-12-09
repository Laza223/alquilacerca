# M1 · Catálogo público

## Objetivo

Que un inquilino pueda buscar, filtrar y ver avisos. Al terminar, el catálogo se navega completo con avisos de prueba.

## Depende de

M0. Lazar aporta la lista de barrios de cada localidad.

## Alcance

- Tablas de avisos y fotos.
- Lectura pública de avisos, con sus filtros y su orden.
- Home, listados por zona, filtros, ficha y buscador libre.
- Servicio de imágenes y galería.
- Mapa con zona aproximada.
- Todo lo de buscadores que no depende de la imagen por aviso.

## Fuera de alcance

- Publicar avisos reales (M2). En M1 los avisos salen de un cargador de datos de prueba.
- El botón de contacto funcionando, favoritos, alertas y reportes (M4). En M1 los botones existen pero no hacen nada fuera de producción.
- La imagen para compartir de cada aviso (M7).

## Pantallas

P-01 Home, P-02 Listado de zona, P-03 Filtros, P-04 Ficha, P-05 Buscador libre, P-06 Aviso no disponible, P-07 Localidad todavía no disponible.

## Tareas

1. **Tablas.** `listings`, `listing_photos` y `listing_daily_stats`, con sus tipos, índices y la restricción de aviso `active` completo.
2. **Barrios.** Cargar los barrios de cada localidad con su centro en el mapa.
3. **Datos de prueba.** Cargador que crea avisos variados en las 7 localidades, con fotos de ejemplo. Solo corre en local y en vistas previas.
4. **Lectura pública.** Una única función que devuelve avisos visibles con solo los campos permitidos. Es el único camino por el que una página pública lee avisos.
5. **Filtros y orden.** Localidad, barrio, tipo, precio con moneda, ambientes, mascotas, sin expensas, garantía y cochera. Destacados primero, después más recientes. Paginación.
6. **Zonas.** Resolver una dirección a provincia, localidad, barrio y tipo. Buscador de localidades y barrios que tolera acentos y errores de tipeo.
7. **Servicio de imágenes.** Subdominio de imágenes sobre el bucket privado, con la lista fija de tamaños. Componente de foto que pide el ancho justo.
8. **Home y listados.** P-01, P-02, P-05 y P-07, con tarjeta de aviso, estados vacíos y de carga.
9. **Filtros.** P-03 como hoja inferior, mostrando cuántos avisos quedan antes de aplicar.
10. **Ficha.** P-04 completa: galería, datos, condiciones, mapa, tarjeta del dueño, aviso anti-estafa, destacados cerca y búsquedas relacionadas. Barra fija inferior en celular.
11. **Mapa.** Círculo de 400 metros sobre el punto público. El mapa se carga al acercarse a esa parte de la página.
12. **Fichas que no están.** P-06 para avisos vencidos, eliminados o rechazados, y la variante "Alquilado".
13. **Buscadores.** Título y descripción de cada página, dirección canónica, datos estructurados, migas de pan, mapa del sitio, `robots.txt` y la regla de no indexar páginas con pocos avisos.
14. **Caché.** Páginas del catálogo en caché por 60 segundos, con invalidación cuando cambia un aviso.
15. **Visitas.** Contador de visitas por ficha y por día, que no cuenta programas automáticos.
16. **Búsqueda por código.** Campo que lleva directo a la ficha.

## Archivos principales

| Ruta | Para qué |
|---|---|
| `src/db/schema/listings.ts` | Tablas de avisos, fotos y visitas |
| `src/db/seed-demo.ts` | Avisos de prueba |
| `src/modules/listings/public.ts` | Lectura pública y lista de campos permitidos |
| `src/modules/listings/filters.ts` | Filtros de la dirección y armado de direcciones (sirve también en el navegador) |
| `src/modules/listings/search.ts` | Condiciones SQL de los filtros, orden y paginación |
| `src/modules/listings/visibility.ts` | La regla de qué aviso se ve |
| `src/modules/listings/stats.ts` | Visitas |
| `src/modules/geo/` | Zonas, direcciones y buscador de zonas |
| `src/modules/media/images.ts` | Direcciones del servicio de imágenes y tamaños permitidos |
| `src/app/(public)/page.tsx` | Home |
| `src/app/(public)/[province]/[locality]/` | Listados por zona y sus variantes |
| `src/app/(public)/propiedad/[slug]/` | Ficha |
| `src/app/(public)/buscar/` | Buscador libre |
| `src/app/sitemap.ts`, `src/app/robots.ts` | Mapa del sitio y robots |
| `src/components/listing/` | Tarjeta, galería, precio, chips, mapa de zona y hoja de filtros |
| `src/lib/seo.ts` | Títulos, descripciones y datos estructurados |
| `tests/integration/listings-public.test.ts` | Prueba de que no salen campos privados |

## Criterios de aceptación

1. Cada filtro, solo y combinado, devuelve los avisos correctos sobre los datos de prueba.
2. Un aviso con vigencia vencida no aparece en ningún listado, aunque su estado siga siendo `active`.
3. Una prueba automática recorre la respuesta de la home, de un listado y de una ficha, y confirma que no contienen el teléfono, el DNI, la calle ni el punto exacto de ningún aviso de prueba.
4. El mapa muestra un círculo que contiene la propiedad sin tenerla en el centro, y el punto no cambia entre visitas.
5. Una página de zona con menos avisos que el mínimo sale marcada para no indexar; con más, se indexa.
6. Los datos estructurados de una ficha pasan la validación de Google.
7. Una ficha vencida responde que ya no existe y muestra avisos de la zona.
8. La dirección `/buenos-aires/lujan/departamentos` muestra departamentos y `/buenos-aires/lujan/centro` muestra el barrio.
9. Una ficha de prueba carga su contenido principal en menos de 2,5 segundos en un celular de gama media con 4G.
10. Todas las pantallas se ven y se usan bien a 360 píxeles de ancho.

## Riesgos

- **Lectura pública.** Es el punto donde se puede filtrar un dato privado. Por eso hay una sola función y una prueba que la vigila.
- **Tipo o barrio en la misma posición de la dirección.** La regla de nombres reservados tiene que estar en la carga de barrios desde el primer día.
- **Peso del mapa.** Si se carga con la página, arruina la velocidad de la ficha.

## Estado al cerrar la implementación

Construido y con pruebas. Lo que queda pendiente:

- **Barrios reales.** `seedNeighborhoods` está vacío hasta que Lazar pase la lista de cada localidad. Los barrios de prueba solo existen en `pnpm db:seed:demo`.
- **Subdominio de imágenes.** El Worker que sirve `<ancho>/<clave>` está en `workers/images`, sin desplegar: falta activar R2, crear el bucket y desplegarlo (README, "Servicio de imágenes"). Mientras tanto anda la ruta local `/api/imagenes`, que no funciona en producción.
- **Criterio 6.** El JSON-LD de una ficha de prueba pasa validator.schema.org sin errores ni advertencias (`RealEstateListing` y `BreadcrumbList`). Google no tiene resultado enriquecido para `RealEstateListing`; la Prueba de resultados enriquecidos sobre una URL pública se hace al desplegar.
- **Criterio 9, sin cumplir en local.** Lighthouse en modo celular sobre el build de producción local: LCP de 2,9 s con la red y la CPU frenadas de verdad, y entre 4,5 y 5,1 s con la simulación. La foto principal aparece en el primer pintado; lo que lo frena es el JavaScript común a todo el sitio, sobre todo Sentry (unos 120 KB comprimidos). Como referencia, `/ingresar` (M0, casi vacía) da 2,5 s. En M1 se sacó del primer pintado PostHog (ahora se carga después) y el esquema de variables del servidor que se colaba en la ficha. Sentry también se carga diferido (D-55), que gana unos 0,3 s más. La medición que vale es con el sitio desplegado en Vercel.
- **Textos.** Los textos de la home, títulos y descripciones son borradores para que Lazar los apruebe.
- **Límite de uso** en `/api/avisos/[code]/visita`: queda para M7 junto con el resto del anti-abuso.
