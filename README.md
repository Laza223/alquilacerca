# AlquilaCerca

Clasificado de alquileres publicado solo por dueños, sin inmobiliarias y sin comisión para el inquilino. Arranca en el Corredor Oeste de Buenos Aires: Luján, Jáuregui, Open Door, General Rodríguez, Mercedes, Moreno y Pilar.

<img src="assets/logo-alquilacerca.webp" alt="Logo de AlquilaCerca" width="240">

## Estado

Etapa de diseño terminada. Todavía no hay código de la aplicación: este repositorio contiene la documentación completa para construir el MVP.

## Documentación

En orden de lectura sugerido.

### Producto

| Documento | Qué responde |
|---|---|
| [Visión y modelo de negocio](docs/producto/vision.md) | Qué es, quién paga, qué entra en el MVP y cómo se mide |
| [Benchmark de SoloDueños](docs/producto/benchmark-soloduenos.md) | Qué hace el producto que se toma como modelo, y qué se copia o se cambia |
| [Registro de decisiones](docs/producto/decisiones.md) | Qué se eligió, qué se descartó y por qué |
| [Textos legales y obligaciones](docs/producto/legal.md) | Qué textos hacen falta y qué tiene que revisar un abogado |

### Blueprints

| Documento | Qué define |
|---|---|
| [Arquitectura](docs/designs/mvp-alquilacerca.md) | Piezas, rutas, seguridad y recorridos críticos. Es el documento maestro |
| [Modelo de datos](docs/designs/datos.md) | Tablas, estados y reglas de la base |
| [Flujos](docs/designs/flujos.md) | Qué pasa paso a paso en cada recorrido |
| [Pantallas](docs/designs/pantallas.md) | Pantalla por pantalla |
| [Pagos](docs/designs/pagos.md) | Mercado Pago, cupo fundador y devoluciones |
| [Moderación y privacidad](docs/designs/moderacion-y-privacidad.md) | Anti-inmobiliaria, reportes, teléfono, ubicación y fotos |
| [SEO](docs/designs/seo.md) | Direcciones, indexación e imagen para compartir |
| [Sistema de diseño](DESIGN.md) | Colores, tipografía, componentes, logo y tono |

### Plan de implementación

| Documento | Qué entrega |
|---|---|
| [Roadmap](docs/plan/roadmap.md) | Los ocho milestones, su orden y qué necesita cada uno |
| [M0 Fundaciones](docs/plan/m0-fundaciones.md) | Proyecto, base, login, diseño y deploy |
| [M1 Catálogo público](docs/plan/m1-catalogo.md) | Búsqueda, filtros, ficha y páginas por zona |
| [M2 Publicación](docs/plan/m2-publicacion.md) | Quiz, borrador, fotos y vista previa |
| [M3 Pagos](docs/plan/m3-pagos.md) | Planes, cupo fundador, Mercado Pago y arrepentimiento |
| [M4 Contacto y cuenta](docs/plan/m4-contacto-y-cuenta.md) | WhatsApp con login, reportes, favoritos y alertas |
| [M5 Panel del dueño](docs/plan/m5-panel-dueno.md) | Mis avisos, métricas y acciones |
| [M6 Admin](docs/plan/m6-admin.md) | Moderación, localidades, precios y tablero |
| [M7 Lanzamiento](docs/plan/m7-lanzamiento.md) | Imagen por aviso, medición, legales y pruebas finales |

## Para desarrollar

Las reglas para las sesiones de desarrollo están en [CLAUDE.md](CLAUDE.md). Las instrucciones para levantar el proyecto se agregan acá al terminar M0.
