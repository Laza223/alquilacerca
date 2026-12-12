# Plan de implementación

Última actualización: 28/11/2026

El MVP se construye en ocho milestones; M8 llega después del lanzamiento. Cada uno termina en algo que se puede mostrar y probar, y tiene su documento con tareas, archivos y criterios de aceptación.

Los blueprints que definen qué se construye están en [docs/designs](../designs/mvp-alquilacerca.md).

## Orden

```mermaid
flowchart LR
    M0[M0 Fundaciones] --> M1[M1 Catálogo]
    M0 --> M2[M2 Publicación]
    M1 --> M2
    M2 --> M3[M3 Pagos]
    M1 --> M4[M4 Contacto y cuenta]
    M3 --> M5[M5 Panel del dueño]
    M2 --> M6[M6 Admin]
    M3 --> M6
    M4 --> M6
    M5 --> M7[M7 Lanzamiento]
    M6 --> M7
```

| Milestone | Qué entrega | Qué se puede mostrar al terminar | Tamaño |
|---|---|---|---|
| [M0 Fundaciones](m0-fundaciones.md) | Proyecto, base, login, diseño, logo, deploy | El sitio vacío en internet con la marca y el login funcionando | Mediano |
| [M1 Catálogo público](m1-catalogo.md) | Búsqueda, filtros, ficha y páginas por zona | Navegar avisos de prueba como lo haría un inquilino | Grande |
| [M2 Publicación](m2-publicacion.md) | Quiz, borrador, fotos y vista previa | Cargar un aviso completo desde el celular hasta la vista previa | Grande |
| [M3 Pagos](m3-pagos.md) | Planes, cupo fundador, Mercado Pago y arrepentimiento | Pagar con una tarjeta de prueba y ver el aviso publicado | Grande |
| [M4 Contacto y cuenta](m4-contacto-y-cuenta.md) | WhatsApp con login, reportes, favoritos y alertas | Contactar a un dueño y recibir una alerta por email | Mediano |
| [M5 Panel del dueño](m5-panel-dueno.md) | Mis avisos, métricas y acciones | Pausar, marcar alquilado, renovar y destacar | Mediano |
| [M6 Admin](m6-admin.md) | Moderación, localidades, precios y tablero | Aprobar un aviso en revisión y abrir una ciudad nueva sin tocar código | Grande |
| [M7 Lanzamiento](m7-lanzamiento.md) | Imagen por aviso, medición, textos legales y pruebas finales | El sitio abierto al público | Mediano |
| [M8 Buscadores](m8-seo.md) | Apertura a Google, página para dueños indexable, texto por localidad, guías y precios | El sitio en los resultados de "alquiler dueño directo" de cada localidad | Mediano |

El tamaño es relativo entre milestones. No es una estimación de tiempo.

## Qué se puede hacer en paralelo

- M1 y M2 comparten la tabla de avisos. M2 arranca cuando M1 ya dejó esa tabla y la lectura pública.
- M4 solo necesita M1. Se puede hacer mientras se trabaja en M2 y M3.
- M5 necesita M3, porque renovar y destacar son cobros.
- M6 necesita casos reales para moderar, así que va después de M2, M3 y M4.

## Qué significa "terminado"

Un milestone está terminado cuando se cumple todo esto:

1. Todos sus criterios de aceptación pasan.
2. `pnpm build`, `pnpm lint`, `pnpm typecheck` y `pnpm test` están en verde.
3. Las reglas nuevas de `src/modules/` tienen pruebas.
4. Las pantallas nuevas se probaron en un celular real, a 360 píxeles de ancho.
5. Lo que cambió respecto del blueprint está actualizado en el blueprint.
6. Está desplegado en una vista previa y Lazar lo probó.

## Reglas que valen en todos los milestones

Son los invariantes del proyecto. Están repetidos en [CLAUDE.md](../../CLAUDE.md) para que cada sesión de desarrollo los tenga presentes.

1. El teléfono, el DNI, el punto exacto y la calle de un aviso no salen por la lectura pública.
2. Solo un pago confirmado por Mercado Pago desde el servidor activa algo.
3. Aplicar un pago dos veces da el mismo resultado que aplicarlo una.
4. Lo que el usuario ve no depende de que una tarea programada haya corrido.
5. Las reglas del negocio viven en `src/modules/`, no en las rutas.
6. Los límites y umbrales salen de `app_settings`, no del código.
7. Paquetes solo con pnpm.

## Lo que necesita cada milestone de Lazar

| Para | Hace falta |
|---|---|
| M0 | Cuentas de Vercel, Supabase, Cloudflare (con el dominio), Resend y Google Cloud. Email que será admin |
| M1 | Lista de barrios de cada localidad |
| M3 | Cuenta de Mercado Pago con credenciales de prueba. Precios de lista y fundador de cada plan |
| M5 | Precio de los paquetes de días destacados |
| M7 | Textos legales aprobados por abogado. Credenciales reales de Mercado Pago. Cuenta de Meta Business con el Pixel |

## Después del MVP

En orden sugerido, a revisar con datos reales:

1. Garantías de alquiler.
2. Verificación del WhatsApp del dueño.
3. Precios por barrio y guías para buscadores: pasaron a [M8](m8-seo.md).
4. Búsqueda "cerca de mí".
5. Facturación automática.
