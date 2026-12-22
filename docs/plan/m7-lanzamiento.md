# M7 · Lanzamiento

## Objetivo

Dejar el sitio listo para abrirlo al público y para invertir en publicidad: que cada aviso se comparta bien, que todo se pueda medir, que los textos legales estén publicados y que los recorridos críticos estén probados de punta a punta.

## Depende de

M5 y M6. Lazar aporta los textos legales aprobados por abogado, las credenciales reales de Mercado Pago, la cuenta de Meta Business con el Pixel y los precios definitivos.

## Alcance

- Imagen para compartir de cada aviso e imagen para Instagram (posteo e historia).
- Medición de producto y de publicidad.
- Páginas legales y de ayuda.
- Pruebas finales, rendimiento, accesibilidad y seguridad.
- Puesta en producción.

## Fuera de alcance

- Garantías de alquiler y todo lo listado en "Después del MVP" del [roadmap](roadmap.md).
- Campañas de publicidad. Este milestone deja la medición lista; las campañas las arma Lazar.

## Pantallas

P-08 Ayuda y páginas legales. Se completan los enganches que dejaron M3, M4 y M5.

## Tareas

### Compartir

1. **Imagen por aviso.** Hecha en M8: se genera al pedirla, con la versión en la dirección. Contenido y formato según [seo](../designs/seo.md).
2. **Imagen por zona.** Hecha en M8: una por localidad, con su nombre, la provincia y el logo.
3. **Imagen para Instagram.** Hecha: posteo e historia de cada aviso para todos los dueños, desde P-51, la pantalla de pago y P-75 (D-160, [seo](../designs/seo.md#imagen-para-instagram)).
4. **Comprobación.** Probar el enlace de un aviso en WhatsApp, en Facebook y en Instagram, y confirmar que muestra la imagen correcta.

### Medición

5. **Meta.** Pixel en el navegador y Conversions API desde el servidor para vista de ficha, llegada a planes, pago y contacto, con el identificador compartido que evita contar dos veces.
6. **PostHog.** Embudo de publicación paso a paso, embudo de contacto y tablero con las métricas de [visión](../producto/vision.md).
7. **Sentry.** Alerta inmediata para errores en el aviso de pago, en la conciliación y en `/api/contact`.
8. **Salud de las tareas.** El tablero de admin muestra cuándo corrió por última vez cada tarea programada y marca las atrasadas.

### Contenido

9. **Legales.** Términos, privacidad y arrepentimiento con los textos aprobados. Versión de la declaración jurada actualizada.
10. **Ayuda.** Preguntas frecuentes para dueños e inquilinos.
11. **Emails.** Revisar todas las plantillas en Gmail desde un celular. Configurar la autenticación del dominio de envío.
12. **Datos reales.** Barrios, precios y cupos definitivos cargados desde admin.

### Calidad

13. **Recorridos críticos.** Pruebas de punta a punta para los siete recorridos de [mvp-alquilacerca](../designs/mvp-alquilacerca.md).
14. **Rendimiento.** Medir home, listado y ficha en un celular de gama media con 4G y corregir hasta cumplir los objetivos.
15. **Accesibilidad.** Revisar contraste, foco, nombres de controles y uso con teclado en las pantallas públicas y en el quiz.
16. **Seguridad.** Revisar cabeceras, límites de uso, protección de `/admin` y de las tareas programadas, secretos y dependencias con fallas conocidas.
17. **Navegadores internos.** Recorrer publicación y contacto dentro de Facebook e Instagram, en Android y en iPhone.

### Producción

18. **Mercado Pago real.** Cambiar a credenciales reales, hacer un pago verdadero de monto bajo, comprobar la publicación y devolverlo.
19. **Respaldo.** Activar las copias de seguridad de la base y hacer una restauración de prueba.
20. **Buscadores.** Alta en Google Search Console y envío del mapa del sitio.
21. **Vuelta atrás.** Probar que reactivar el despliegue anterior funciona.
22. **Lista de salida.** Completar la lista de abajo.

## Archivos principales

| Ruta | Para qué |
|---|---|
| `src/modules/media/og-image.tsx` | Imagen por aviso, por zona y para Instagram |
| `src/modules/tracking/meta.ts` | Pixel y Conversions API |
| `src/modules/tracking/posthog.ts` | Eventos de producto |
| `src/modules/settings/job-health.ts` | Última corrida de cada tarea |
| `src/app/(public)/terminos/`, `privacidad/`, `ayuda/` | P-08 |
| `src/components/tracking/` | Carga del Pixel y de PostHog |
| `tests/e2e/` | Los siete recorridos críticos |
| `docs/plan/lanzamiento-checklist.md` | La lista de salida completada |

## Criterios de aceptación

1. El enlace de un aviso compartido por WhatsApp muestra su foto, su precio y su barrio. Después de cambiar el precio, muestra el precio nuevo.
2. La imagen para compartir pesa menos de 300 KB y no contiene calle, teléfono ni nombre del dueño.
3. Un pago de prueba aparece como compra en Meta una sola vez, y un contacto aparece como contacto una sola vez.
4. El embudo de publicación en PostHog muestra los diez pasos, con el abandono en cada uno.
5. Un error provocado en el aviso de pago genera una alerta en menos de 5 minutos.
6. Las siete pruebas de punta a punta pasan contra una vista previa.
7. Home, listado y ficha cumplen los objetivos de rendimiento en un celular de gama media con 4G.
8. Las pantallas públicas y el quiz se pueden usar completos con teclado, y no hay textos por debajo del contraste mínimo.
9. Un pago real se procesa, publica el aviso y se devuelve correctamente.
10. La base se restaura desde una copia de seguridad en un entorno de prueba.
11. Los términos, la privacidad y el arrepentimiento publicados son los textos aprobados por el abogado.

## Lista de salida

Todo tildado antes de abrir el sitio:

- [ ] Textos legales aprobados y publicados.
- [ ] Precios y cupos definitivos cargados en las 7 localidades.
- [ ] Barrios cargados en las 7 localidades.
- [ ] Credenciales reales de Mercado Pago, con un pago y una devolución probados.
- [ ] Todas las tareas programadas corriendo en producción.
- [ ] Alertas de errores de pago llegando a Lazar.
- [ ] Copias de seguridad activas y restauración probada.
- [ ] Dominio de envío de emails autenticado.
- [ ] Pixel y Conversions API recibiendo eventos.
- [ ] Mapa del sitio enviado a Google.
- [ ] Datos de prueba borrados de producción.
- [ ] Forma de facturar definida.
- [ ] Vuelta atrás probada.
- [ ] Contacto de ayuda atendido.

## Primera semana

- Revisar todos los días la cola de revisión, los pagos con problemas y los errores.
- Mirar el embudo de publicación y anotar en qué paso se pierde más gente.
- Ajustar los valores de los controles según los casos reales que lleguen a la cola.
- No cambiar el flujo de pago salvo por un error.

## Riesgos

- **Textos legales que no llegan a tiempo.** Sin ellos no se abre. Es el pendiente a empujar desde el primer día.
- **Primer pago real.** Las credenciales reales se comportan distinto de las de prueba en algunos detalles. Por eso el pago verdadero forma parte del milestone.
- **Catálogo vacío el día 1.** Con 7 localidades, conviene tener avisos fundadores comprometidos antes de pautar publicidad para inquilinos.
