# Benchmark: SoloDueños

Relevado el 28/11/2026.

## Método y límites

Se recorrió el sitio público de soloduenos.com y, con la sesión de Lazar, el panel del usuario y el paso 1 del asistente de publicación.

No se relevó:

- **Pasos 2, 3 y 4 del asistente de publicación** (Datos, Multimedia, Finalizar). Para avanzar hay que aceptar los términos y declarar ser propietario, y eso no se hizo en nombre de Lazar.
- **El escritorio del dueño.** Solo aparece con un aviso publicado.

El catálogo de datos de una propiedad se reconstruyó a partir de las fichas públicas. Si aparecen capturas de las partes faltantes, se suman acá.

Todo lo de este documento está descripto con palabras propias. Se replica el modelo y la estructura; los textos, el diseño, las fotos y el código de SoloDueños no se copian (sus propios términos lo prohíben).

## Datos generales

- Portal de propiedades publicadas por dueños, activo desde 1999. Opera en todo el país.
- Cubre venta, alquiler y alquiler temporario. Un mismo aviso puede ofrecer más de una operación.
- El 28/11/2026 la página de departamentos en alquiler listaba 72 propiedades en todo el país.
- El sitio actual está construido con Lovable y Supabase, o sea que es una versión reciente. Lo que lleva 27 años validado es el modelo, no esta interfaz en particular.
- No actúa como inmobiliaria: no tasa, no muestra, no negocia y no cobra comisión. Cobra la publicación y servicios adicionales.

## Home

- Mensaje principal centrado en no pagar comisión, con un botón para dueños que lleva a publicar.
- Buscador con operación y tipo de propiedad.
- Bloques en este orden: destacadas, cifras de trayectoria, últimas ingresadas, recorridos 360°, motivos para elegirlos, testimonios y un llamado final a publicar.
- Pie con accesos rápidos, búsquedas frecuentes por operación, tipo y zona, y los enlaces legales, incluido el botón de arrepentimiento.

## Búsqueda

- Campo de ubicación de texto libre y buscador por código de aviso en la barra superior.
- Filtros: operación, tipo de propiedad, precio (con moneda), ambientes, baños, superficie mínima y máxima, antigüedad, y extras (apto crédito, acepta garantía de alquiler, con cochera, con recorrido 360°).
- Orden por defecto: destacados primero. Hay vista de mapa.
- Cada tarjeta muestra tipo, operación, etiquetas (Destacada, Apto crédito, Acepta garantía), título, código de aviso, zona, ambientes, baños, superficie y precio.
- Paginación con anterior y siguiente.

## Ficha de propiedad

- Encabezado con tipo, operación, título, código, zona y cantidad de fotos. Galería con una foto grande y miniaturas.
- Precio con moneda y expensas debajo.
- Características en chips: superficie cubierta y total, ambientes, dormitorios, baños, cocheras y antigüedad.
- Bloques de detalle: descripción, ubicación en el edificio (piso, unidad, vista, luminosidad, orientación), datos del edificio (pisos, ascensores, unidades por piso), amenities, ambientes, y servicios y comodidades.
- **Ubicación:** mapa interactivo con la dirección exacta, calle y altura, a la vista de cualquiera.
- **Tarjeta de contacto:** nombre del dueño o "Dueño/a", precio, dirección, un cartel que dice que el propietario no quiere ser contactado por inmobiliarias, y los botones de contacto.
- **Contacto por WhatsApp:** exige iniciar sesión o crear cuenta para ver el número. El teléfono no está en el código de la página.
- Otras acciones: enviar mensaje, guardar, reportar y compartir.
- Al pie: destacadas cerca, búsquedas relacionadas y un llamado a publicar en esa zona.
- Datos estructurados de tipo aviso inmobiliario y de migas de pan.
- La imagen que aparece al compartir el enlace es la genérica del sitio, no una por propiedad.

## Publicación

- Hay que tener cuenta antes de empezar.
- Asistente de 4 pasos: Plan, Datos, Multimedia y Finalizar. La página de presentación lo describe como 3 pasos y 5 minutos.
- **El plan se elige en el paso 1**, antes de cargar la propiedad. A la derecha hay un resumen con el total.
- En el mismo paso 1 se muestra el aviso de que el sitio es solo para dueños y la casilla para aceptar términos y declarar ser propietario o representante autorizado. Advierte que un aviso que no cumpla se anula sin reintegro.
- El aviso sale publicado cuando se acredita el pago.
- Para publicar piden nombre, apellido, DNI y teléfono.

## Planes y extras

Precios vistos el 28/11/2026, en pesos y con IVA incluido.

| Plan | Precio | Por mes | Incluye |
|---|---|---|---|
| 1 mes | $59.500 | $59.500 | Aviso activo, fotos propias, contacto directo |
| 2 meses ("Más elegido") | $69.500 | $34.750 | Lo anterior + video 360° sin cargo, presencia en la home |
| 3 meses | $79.500 | $26.500 | Lo mismo que el de 2 meses |

Los planes de 2 y 3 meses muestran el porcentaje de ahorro por mes. El video 360° incluido solo se presta en CABA y GBA.

| Extra | Precio |
|---|---|
| Servicio fotográfico | $30.000 |
| Video 360° | $90.000 |
| Combo foto + video 360° | $96.000 (20% menos que por separado) |
| Días destacados (5, 10 o 15 días) | Desde $15.000, se compran con el aviso ya publicado |

Otras reglas de los planes, según sus términos:

- La vigencia corre en días corridos desde que el aviso se publica, no desde el pago.
- Pausar no detiene la vigencia.
- No hay renovación automática. Avisan por email antes del vencimiento y, si no se renueva, el aviso se pausa solo.
- Aceptan Mercado Pago o transferencia bancaria.
- Tienen promociones puntuales, como publicación gratuita por tiempo limitado, una por persona.

## Cuenta del usuario

- Ingreso con Google o con email y contraseña.
- Panel con Inicio, Favoritos, Búsquedas y alertas, Consultas y Mi perfil.
- **Favoritos:** propiedades guardadas.
- **Búsquedas y alertas:** guardar criterios y recibir un aviso cuando aparece algo nuevo.
- **Consultas:** conversaciones con los dueños dentro del sitio.
- **Mi perfil:** nombre, apellido, email, DNI, teléfono y hasta dos teléfonos de contacto. El teléfono se carga con formato guiado: código de área sin el 0 y número sin el 15.
- El dueño elige cómo quiere que lo contacten: todos los medios sin WhatsApp, todos los medios con WhatsApp, o solo WhatsApp.
- Puede ocultar su nombre en los avisos, y entonces se muestra "Dueño/a".
- El perfil muestra dos contadores: propiedades publicadas y contactos recibidos.

## Moderación y reglas

- No aceptan avisos de inmobiliarias, corredores ni de quien cobre comisión.
- No revisan cada aviso antes de publicarlo. Aplican controles automáticos para detectar duplicados e intermediarios, y pueden revisar en cualquier momento.
- Ante un incumplimiento pueden pedir correcciones, pausar, no publicar, dar de baja o suspender la cuenta, informando el motivo.
- Cualquiera puede reportar un aviso desde la ficha.
- Los dueños pueden pedir que no los contacten intermediarios, y el sitio aplica filtros para hacerlo cumplir.
- Aclaran que no verifican la identidad de los usuarios ni la titularidad de las propiedades, y dan recomendaciones contra estafas.

## Devoluciones y arrepentimiento

- **Arrepentimiento:** 10 días corridos desde la contratación, sin dar motivos y sin costo, con un botón al pie de todas las páginas que no exige iniciar sesión. El formulario pide nombre, email, teléfono opcional, código del aviso o dato del pago y un comentario opcional. Devuelven por el mismo medio de pago.
- **Baja por incumplimiento del dueño:** no devuelven lo pagado.
- **Baja por un motivo que no es culpa del dueño:** devuelven la parte proporcional de la vigencia no usada.
- El dueño puede dar de baja su aviso o su cuenta cuando quiera.

## SEO

- Páginas por tipo y operación (`/departamentos-en-alquiler`) y por tipo, operación y zona (`/departamentos-en-alquiler-en-palermo`).
- Páginas por zona (`/buscar/palermo`).
- Cada página de tipo enlaza a otras operaciones, otros tipos y otras zonas.
- Página de precios por barrio calculada con la mediana de sus propios avisos.
- Sección de guías para dueños e inquilinos.
- Las fichas son indexables y tienen dirección canónica.

## Otros servicios

- Garantías de alquiler: una página que deriva consultas a empresas de garantía.
- Asesoramiento legal y modelos de contrato.
- Cartel físico para la propiedad.
- Centro de ayuda con preguntas frecuentes y atención por WhatsApp en horario comercial.

## Qué se copia, qué se cambia y qué se descarta

### Se copia

| De SoloDueños | En AlquilaCerca |
|---|---|
| Tres planes de pago único con el del medio marcado | Igual, con precios por localidad |
| Vigencia en días corridos desde la publicación | Igual |
| Pausar no frena la vigencia, sin renovación automática, aviso por email | Igual |
| Días destacados que se compran aparte | Igual, además del destacado incluido en `m2` y `m3` |
| Nombre, apellido, DNI y teléfono para publicar | Igual |
| WhatsApp que exige cuenta, teléfono fuera de la página | Igual |
| Cartel contra intermediarios, guardar, reportar, compartir, código de aviso | Igual |
| Ocultar el nombre del dueño | Igual |
| Arrepentimiento de 10 días y reglas de devolución | Misma estructura |
| Controles automáticos y reportes en lugar de revisión previa total | Igual, más revisión antes de cobrar cuando salta una alerta |
| Favoritos y búsquedas guardadas con alertas | Igual |
| Páginas por tipo y zona, destacadas cerca, búsquedas relacionadas | Igual |
| Formato guiado de teléfono | Igual |

### Se cambia

| SoloDueños | AlquilaCerca | Motivo |
|---|---|---|
| Cuenta y plan al principio | Datos, fotos, vista previa, plan y pago | Una marca nueva pide el pago cuando el dueño ya ve su aviso armado |
| Venta, alquiler y temporario | Solo alquiler permanente y locales | Foco |
| Video 360° y fotos a domicilio | Destacado, home y pieza para redes | El servicio a domicilio no llega a la zona |
| Dirección exacta pública | Zona aproximada, dirección solo si el dueño quiere | Privacidad |
| Sin promoción por zona | Cupo fundador por localidad | Arranque en frío |
| Chat, llamada, email y WhatsApp | Solo WhatsApp | Menos piezas para construir y moderar |
| Google o email y contraseña | Google o código por email | El login de Google falla dentro de Facebook e Instagram |
| Mercado Pago o transferencia | Mercado Pago con acreditación al instante | Sin pagos colgados |
| Imagen genérica al compartir | Imagen por propiedad | Más clics desde redes |
| Formulario largo | Quiz corto con chips | Tráfico móvil |

### Se descarta por ahora

- Venta y alquiler temporario.
- Bandeja de consultas dentro del sitio.
- Fotografía, video 360° y cartel físico.
- Página de precios por barrio y guías (buenas para SEO, se evalúan después del lanzamiento).
- Garantías de alquiler (fase 2).
