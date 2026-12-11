# Registro de decisiones

Última actualización: 09/12/2026

Cada decisión dice qué se eligió, qué se descartó y por qué. La columna "Origen" indica quién la tomó:

- **Lazar:** decisión explícita del dueño del proyecto.
- **Benchmark:** copiada de SoloDueños (ver [benchmark](benchmark-soloduenos.md)).
- **Supuesto:** valor por defecto propuesto durante el diseño. Sigue abierto a objeción.

## Negocio

| # | Decisión | Descartado | Motivo | Origen |
|---|---|---|---|---|
| D-01 | Paga el dueño, pago único por aviso, sin suscripción | Suscripción mensual | Modelo comprobado por SoloDueños | Lazar |
| D-02 | Tres planes: 30, 60 y 90 días, con el del medio marcado "Más elegido" | Un solo plan | Efecto ancla hacia el plan del medio | Lazar |
| D-03 | Cupo fundador de 20 avisos por localidad con pago simbólico real | 5 cupos con 60 a 75% de descuento; 20 cupos gratis | 5 cupos dejan un catálogo demasiado chico. Gratis no prueba que alguien pague y atrae spam | Lazar |
| D-04 | Un cupo fundador por persona por localidad | Sin límite por persona | Evita que una sola cuenta se lleve los cupos | Supuesto |
| D-05 | Las renovaciones van a precio de lista | Mantener precio fundador al renovar | El cupo es de lanzamiento | Supuesto |
| D-06 | Días destacados comprables aparte (5, 10 o 15 días) | Destacado solo dentro de los planes | Ingreso adicional sobre avisos ya publicados | Benchmark |
| D-07 | Los días de Destacado incluidos en cada plan son configurables | Fijos en el código | Si casi todos los avisos son destacados, el destacado no vale nada | Supuesto |
| D-08 | Las 7 localidades activas el día 1 | Solo el partido de Luján; Luján más General Rodríguez | Decisión comercial de Lazar | Lazar |
| D-09 | Solo alquiler: vivienda permanente y locales comerciales | Sumar quintas temporarias; solo vivienda | Los temporarios son otro producto. Los locales amplían la oferta | Lazar |
| D-10 | "Quinta" entra solo como vivienda permanente, dentro del tipo Casa | Tipo propio para quintas | Evita mezclar alquiler por día con alquiler mensual | Supuesto |
| D-11 | Garantías de alquiler quedan para la fase 2 | Incluirlas en el MVP | Foco | Lazar |
| D-12 | La pieza para redes de cada aviso se genera sola; publicarla es manual | Prometer difusión en Reels sin definir | Una promesa vaga y manual no se sostiene con volumen | Supuesto |

## Publicación

| # | Decisión | Descartado | Motivo | Origen |
|---|---|---|---|---|
| D-13 | El plan se elige al final: datos, fotos, vista previa, plan y pago | Plan en el paso 1, como SoloDueños | Una marca nueva pide el pago cuando el dueño ya ve su aviso armado. Es una apuesta, no un dato medido | Lazar |
| D-14 | La página de publicar dice "desde $X" desde el inicio | Ocultar que es pago hasta el final | Esconder el precio está bien; esconder que es pago genera enojo | Supuesto |
| D-15 | Quiz con chips y guardado automático del borrador | Formulario largo | Tráfico móvil | Lazar |
| D-16 | El quiz pide ajuste, duración del contrato y costo de ingreso | Solo precio y expensas | Son las condiciones que más se preguntan | Supuesto |
| D-17 | Ubicación con un pin que el dueño mueve en el mapa | Geocodificar calle o intersección | Menos tipeo, más privacidad y una dependencia externa menos | Supuesto |
| D-18 | Se pide nombre, apellido, DNI y WhatsApp para publicar | Solo WhatsApp | Le da peso a la declaración jurada y permite bloquear reincidentes | Benchmark |
| D-19 | El WhatsApp del dueño no se verifica con código en el MVP | Código por SMS o por WhatsApp | El aviso es pago, y un estafador verificaría su propio número igual. Hay un botón "Probá tu WhatsApp" para evitar errores de tipeo | Supuesto |
| D-20 | Hasta 10 fotos, mínimo 1 | Fotos opcionales | Un aviso sin fotos baja la calidad del catálogo | Supuesto |

## Contacto y cuenta

| # | Decisión | Descartado | Motivo | Origen |
|---|---|---|---|---|
| D-21 | Login obligatorio para ver el WhatsApp | Primeros contactos sin login | Contactos con identidad y con registro por persona | Lazar |
| D-22 | Login con Google o con código por email | Solo Google; email y contraseña | Google está bloqueado dentro del navegador de Facebook e Instagram. El código por email funciona ahí y no hay contraseñas que guardar | Lazar |
| D-23 | Único canal de contacto: WhatsApp | Chat interno, llamada, email | Menos piezas para construir y moderar | Lazar |
| D-24 | Favoritos y alertas por email | Solo alertas; sumar bandeja de consultas | Las dos son baratas. La bandeja es la parte más cara | Lazar |
| D-25 | El dueño puede ocultar su nombre | Nombre siempre visible | Privacidad del dueño | Benchmark |
| D-69 | Los límites de contacto cuentan solo avisos nuevos para esa persona | Contar cada toque de "Contactar" | Quien vuelve a abrir un aviso que ya contactó ya tiene el número. Contarlo lo dejaría sin poder escribirle a avisos nuevos | Supuesto |
| D-70 | Una sola hoja de ingreso para todas las acciones; el código por email se completa adentro y la acción sigue sola | Mandar a `/ingresar` y volver | Cada recarga pierde contactos. Con Google, la vuelta trae la acción en la dirección (`?accion=…`) y se retoma | Supuesto |
| D-71 | Los favoritos de la sesión se piden desde el navegador | Leerlos en el servidor al armar la página | Las páginas públicas siguen en caché y no dependen de quién mira | Supuesto |
| D-72 | Tope de alertas por persona (`max_saved_searches_per_user`); crear una igual a una existente la reactiva con la frecuencia nueva | Sin tope; duplicarla | Evita que una cuenta use las alertas para mandar emails en masa. Duplicar mandaría dos emails iguales | Supuesto |

## Moderación, privacidad y legal

| # | Decisión | Descartado | Motivo | Origen |
|---|---|---|---|---|
| D-26 | Si salta una alerta anti-inmobiliaria, el aviso se revisa antes de cobrar | Cobrar y devolver; cobrar y no devolver | No se cobra un servicio que quizá no se va a prestar | Lazar |
| D-27 | La regla central es "nadie le cobra comisión ni honorarios al inquilino" | Basarla en "propietario o representante autorizado" | Una inmobiliaria es, justamente, un representante autorizado | Supuesto |
| D-28 | Tres avisos activos por cuenta o teléfono; el cuarto va a revisión | Sin límite; bloqueo directo | Hay dueños con varias unidades. La revisión los deja pasar | Supuesto |
| D-29 | Arrepentimiento de 10 días con botón al pie. Sin devolución si la baja es por incumplimiento; proporcional si no es culpa del dueño | "Sin reintegro" en todos los casos | Es lo que exige la ley de defensa del consumidor y lo que hace SoloDueños | Benchmark |
| D-30 | Zona aproximada por defecto; dirección exacta solo si el dueño la activa | Dirección exacta pública | Privacidad y seguridad del dueño | Lazar |
| D-31 | Editar localidad, tipo o todas las fotos de un aviso pago obliga a nueva revisión | Edición libre | Evita reciclar un aviso pago con otra propiedad | Supuesto |
| D-32 | Reportar exige tener cuenta | Reportes anónimos | Evita campañas de reportes falsos | Supuesto |
| D-33 | El repo queda público | Pasarlo a privado | Decisión de Lazar. Los umbrales anti-abuso van como configuración, sin números en los documentos | Lazar |
| D-73 | El peso de un reporte se multiplica si es por estafa, se reduce si la cuenta es nueva y es cero si quien reporta acumula reportes descartados | Todos los reportes pesan igual | Cuentas recién creadas o que reportan de más no pueden ocultar un aviso solas. Los factores salen de `app_settings` | Supuesto |
| D-74 | Una cuenta que contacta demasiados avisos en 24 horas queda anotada en `audit_log` (`contact_anomaly`), una vez por día | Bloquearla automáticamente | Puede ser alguien buscando mucho. La revisa admin en M6 | Supuesto |
| D-75 | El perfil nunca descifra el DNI: muestra "Cargado ••••••••" y no se edita | Mostrar los últimos números | Descifrar para mostrar abre un camino de fuga sin ganancia para la persona | Supuesto |

## Pagos

| # | Decisión | Descartado | Motivo | Origen |
|---|---|---|---|---|
| D-34 | Mercado Pago Checkout Pro, solo medios de acreditación al instante | Sumar efectivo o transferencia | El aviso se publica en segundos y no quedan cupos reservados por días | Lazar |
| D-35 | El cupo fundador se reserva al tocar "Pagar" y vence por fecha, sin tarea que lo libere | Validar recién al confirmar el pago; liberar con un cron | Una reserva vencida deja de contar sola. No hay nada que se pueda olvidar de ejecutar | Supuesto |
| D-36 | Un pago aprobado siempre se respeta, aunque el cupo se pase por uno | Devolver pagos que llegan tarde | Menos devoluciones y ningún dueño enojado por haber pagado | Supuesto |
| D-37 | Las devoluciones se hacen a mano desde el panel de Mercado Pago; el sistema las detecta | Botón de devolución en admin | Menos código que mueve plata | Supuesto |
| D-38 | Facturación manual con listado exportable | Facturación automática | Fuera del alcance del MVP | Supuesto |
| D-68 | Cobra y factura la persona titular de la cuenta de Mercado Pago del proyecto, que no es Lazar | Cobrar y facturar desde una cuenta de Lazar | La cuenta de Mercado Pago (y la de Cloudflare) es de esa persona. Los textos legales la tienen que nombrar como quien presta el servicio y cobra | Lazar |
| D-79 | Tocar "Pagar" de nuevo reemplaza la orden pendiente y extiende la reserva hasta el vencimiento del nuevo link (`founder_checkout_minutes`). Una reserva `review_hold` que vence más tarde conserva su vencimiento | Que la reserva venza siempre a la hora del primer toque | El link de pago y la reserva duran lo mismo, así nadie paga precio fundador con la reserva ya vencida por haber vuelto atrás | Supuesto |
| D-80 | Un aviso de pago con firma inválida responde 401 y no se guarda. Un aviso guardado que no se terminó de procesar se vuelve a procesar en el reintento. La clave del aviso se arma como dice D-143. `payment_events` no guarda `signature_valid` | Guardar todo aviso y marcar si la firma era válida | Guardar avisos sin firma dejaría que cualquiera ocupe claves y llene la tabla. La clave por `data.id` y acción perdería la devolución de un pago ya aprobado | Supuesto |
| D-81 | Si el cupo fundador desaparece entre ver P-30 y tocar "Pagar", no se crea orden ni link: P-30 avisa y ofrece pagar el precio de lista o esperar | Cobrar el precio de lista sin avisar | El dueño vio un precio; cobrarle otro sin avisar rompe la confianza | Supuesto |
| D-82 | Una orden fundador devuelta (total o parcial) deja de contar como cupo usado y también como "ya usó un cupo" para esa persona | Mantener la marca de "ya usó" | La devolución deshace la compra. Si la baja fue por incumplimiento no hay devolución, así que la marca queda | Supuesto |
| D-83 | Una devolución total de una publicación termina la vigencia del aviso (para renovación y destacado, ver D-118). Una devolución parcial no cambia la vigencia | Terminar el aviso en cualquier devolución | Devolver un destacado no tiene por qué bajar el aviso que el dueño pagó aparte | Supuesto |
| D-84 | Renovar con un plan aplica también los días de destacado que incluye ese plan | Destacado solo en la primera publicación | El dueño compra el mismo plan; tiene que recibir lo mismo | Supuesto |
| D-85 | Una sola orden pendiente de destacado por aviso, con su propio índice único (aparte del de publicación y renovación) | Un solo índice para los tres tipos | Un dueño puede tener una renovación y un destacado en curso a la vez | Supuesto |
| D-86 | P-31 usa los parámetros con los que vuelve Mercado Pago solo para elegir el texto ("El pago no se aprobó"), nunca para cambiar un estado | Ignorarlos | Sin ellos, un pago rechazado mostraría "Estamos confirmando" durante un minuto | Supuesto |
| D-87 | Sin precios cargados para una localidad, se avisa a admin con `admin_payment_issue` una vez por localidad y por día | Un aviso por cada intento | Evita llenar el correo de admin si un dueño insiste | Supuesto |
| D-88 | Una reserva `review_hold` que venció antes de la aprobación no se recrea al aprobar | Recrearla si quedan cupos | El tope de la revisión existe para no guardar un cupo indefinidamente. Si quedan cupos, el dueño igual los toma al pagar | Supuesto |
| D-89 | Mercado Pago se usa detrás de una interfaz. Sin credenciales, fuera de producción, se usa un Mercado Pago simulado con su propio checkout (`/dev/mercadopago`) que manda avisos firmados a la ruta real. En producción sin credenciales, cobrar falla | Esperar las credenciales para programar | Se puede construir y probar todo M3 sin la cuenta. La simulación nunca corre en producción | Supuesto |
| D-90 | Los plazos del cupo fundador (reserva al pagar, tope durante la revisión y plazo después de aprobar) y los límites del formulario de arrepentimiento salen de `app_settings` | Escribirlos en el código | Regla 6 de CLAUDE.md. Se ajustan sin desplegar | Supuesto |
| D-91 | Un pago cuya referencia externa no es una orden de AlquilaCerca se ignora sin avisar a admin | Avisar todo pago desconocido | La cuenta de Mercado Pago (D-68) puede tener otras ventas | Supuesto |
| D-92 | La orden guarda los días que compra, los días de destacado del plan y el link de pago, además del precio | Leerlos del plan al aplicar el pago | Un cambio de plan en admin no afecta una orden ya creada, igual que el precio | Supuesto |
| D-93 | La firma de los avisos se verifica sin tolerancia de tiempo | Rechazar avisos con más de unos minutos | No está documentado si los reintentos de Mercado Pago traen la hora original. Procesar un aviso viejo es inofensivo: el pago se vuelve a consultar y aplicar es idempotente | Supuesto |
| D-94 | Sin la cookie del dispositivo, la cuenta retoma su último borrador o su aviso listo para pagar | Retomar solo borradores, como en M2 | Al volver de Mercado Pago el dueño puede caer en otro navegador (de Instagram a Chrome). Sin esto, "Volver a intentar" lo mandaba a empezar otro aviso y no podía pagar el suyo | Decidida |
| D-95 | Precios iniciales por defecto (todas las localidades): `m1` $49.900, `m2` $59.900 y `m3` $69.900; fundador $4.990 en los tres planes. Destacado incluido: `m1` sin destacado, `m2` 15 días y `m3` 30 días. Paquetes de destacado: 5 días $9.900, 10 días $16.900 y 15 días $22.900. Los carga `pnpm db:seed` y no pisa lo que cambie admin | Igual que SoloDueños; toda la vigencia destacada en `m2` y `m3` | Unos $10.000 abajo de SoloDueños en cada plan. Fundador simbólico pero real (D-03), que empuja al plan largo. Destacado acotado para que siga valiendo (D-07) | Lazar |
| D-140 | Se cobra con la API de Orders de Mercado Pago (Checkout Pro). Reemplaza entera a la de Preferences, antes del primer cobro real | Lanzar con Preferences y migrar después; soportar las dos | El panel de Mercado Pago anuncia que Preferences se discontinúa. Sin cobros reales todavía, no queda nada viejo que sostener (los pagos se pueden devolver hasta 180 días después) | Lazar |
| D-141 | La orden de Mercado Pago se traduce a un pago por intento. `mp_payment_id` guarda el id del pago (`PAY…`) | Guardar el id de la orden de Mercado Pago | La función que aplica pagos no cambia, y un segundo intento aprobado se detecta como duplicado | Supuesto |
| D-142 | La orden de Mercado Pago permite reintentar | Un solo intento por link | Mantiene lo de siempre: después de un rechazo se vuelve a probar con el mismo link (D-86). Mercado Pago lo trae apagado | Supuesto |
| D-143 | La clave de un aviso junta su `id` (o la orden), el `x-request-id`, la acción y la fecha | Solo el `id` de la notificación | Una misma orden avisa varias veces (acreditación, devolución). Juntar dos cambios distintos perdería uno; procesar uno repetido no hace daño | Supuesto |
| D-144 | La firma de un aviso se acepta con el id en minúsculas o tal como llega | Elegir una de las dos formas | La documentación y el validador oficial no coinciden. Las dos exigen conocer la clave secreta | Supuesto |
| D-145 | Un estado que no conocemos, o una devolución parcial sin monto, no cambia nada y avisa a admin. Con dos pagos en una orden, el estado de la orden no arrastra al otro | Interpretar por aproximación | Equivocarse acá activa sin cobrar o baja un aviso pago | Supuesto |
| D-146 | La fecha de pago es la última modificación de la orden recién acreditada; si no se puede, la hora en que se aplicó | Usar siempre la hora en que se aplicó | La API de Orders no informa la fecha de aprobación. Con la conciliación, aplicar puede ser bastante después de cobrar | Supuesto |
| D-147 | Si no se puede confirmar en Mercado Pago una orden con el link vencido, sigue pendiente; pasada una hora se avisa a admin una vez | Darla por vencida, o dejarlo solo en los registros del servidor | Puede haber plata cobrada sin aplicar y nadie lee los registros | Supuesto |

## Panel del dueño

| # | Decisión | Descartado | Motivo | Origen |
|---|---|---|---|---|
| D-100 | Un aviso que todavía no se pagó no se edita desde el panel: se edita una vez publicado | Editar también "Falta pagar" y "En revisión" antes de pagar | Antes de pagar ya se puede corregir desde la vista previa del quiz. Un solo camino de edición, con sus reglas de revisión | Lazar |
| D-101 | Un aviso en revisión no se edita | Dejar editar mientras espera | Admin aprueba lo que vio. Un cambio durante la revisión aprobaría algo que nadie miró | Supuesto |
| D-102 | El pin y las fotos se comparan contra un ancla (`edit_baseline`: el pin y el momento de la última aprobación), no contra el último guardado | Comparar con el guardado anterior | Varios movimientos chicos del pin sumados llevan el aviso a otra propiedad sin pasar por revisión. Al pasar a revisión solo se renueva el ancla de lo que se revisó (pin si cambió la ubicación, fotos si se reemplazaron) | Supuesto |
| D-103 | Al editar, un título o descripción nuevos pasan por los controles de texto (palabras de inmobiliaria y datos de contacto). Si saltan, el cambio va a revisión | Controlar el texto solo antes de pagar | Si no, el texto se cambia después de aprobado y los controles no sirven | Supuesto |
| D-104 | Un cambio que manda a revisión pide confirmación antes de guardarse | Guardarlo y avisar después | El aviso deja de verse: el dueño tiene que poder arrepentirse antes | Supuesto |
| D-105 | Un cambio que manda a revisión solo se guarda con el aviso `active` y vigente. Pausado, alquilado o vencido, se explica y no se guarda | Sumar transiciones desde `paused`, `rented` o `expired` a `pending_review` | Sin transiciones nuevas, la aprobación de admin siempre vuelve a `active` y no hay que decidir a qué estado vuelve cada caso | Supuesto |
| D-106 | Cambiar el tipo de propiedad se guarda junto con las características, en un solo paso | Guardar el tipo solo | Cada tipo pide características distintas: guardar el tipo solo dejaría un aviso publicado con datos incompletos | Supuesto |
| D-107 | "Reemplazar todas las fotos" es quedarse sin ninguna foto anterior al ancla. Las fotos borradas se borran: admin no ve las anteriores | Contar fotos; guardar las borradas para admin | Contar se esquiva subiendo y borrando de a una. Guardar fotos borradas suma almacenamiento y datos que el dueño quiso sacar | Supuesto |
| D-108 | Las cadencias de la consulta de alquiler y del recordatorio de vencimiento, y la distancia del pin que manda a revisión, salen de `app_settings` (`rented_checkin_days`, `expiry_reminder_days`, `edit_pin_review_meters`) | Escribir 15 días, 3 días y una distancia en el código | Regla 6 de CLAUDE.md | Supuesto |
| D-109 | La consulta "¿Ya lo alquilaste?" se cuenta en días de Buenos Aires desde lo último entre la publicación, la última respuesta y el último email enviado. Cada corrida tiene un tope y empieza por los más viejos | Contar solo desde la publicación | El dueño que ya respondió o recibió el email no lo vuelve a recibir antes de tiempo, y un atraso no manda todo de golpe | Supuesto |
| D-110 | El recordatorio de vencimiento sale una vez por fecha de vencimiento: después de renovar vuelve a salir para la fecha nueva | Una vez por aviso | El dueño que renovó también necesita el aviso la próxima vez | Supuesto |
| D-111 | Email nuevo `listing_renewed` al renovar. `featured_activated` y `listing_renewed` salen desde `applyPayment` según el efecto aplicado, uno por orden, y ninguno si el pago quedó como caso para admin | Sin email al renovar; mandarlos desde el hook `onPaid` | El dueño que paga necesita la confirmación. Desde `applyPayment` se sabe qué se aplicó de verdad, y las pruebas lo ejercitan | Supuesto |
| D-112 | Un paquete de destacado que termina después del vencimiento no se ofrece y `createOrder` lo rechaza (`exceeds_validity`). Un aviso pausado o vencido no se puede destacar: `createOrder` lo frena (`listing_not_active`) y el mensaje le dice que primero lo reanude o lo renueve | Ofrecerlo y cortarlo al vencer; cobrar el destacado de un aviso pausado | Se cobraría por días en los que el aviso no se ve | Lazar |
| D-113 | Volver a publicar por encima de `max_active_listings_per_owner` se permite y queda anotado para admin | Bloquearlo | Igual que al publicar: el límite es una señal para revisar, no un freno para el dueño legítimo | Supuesto |
| D-114 | "Ya lo alquilé" queda en `audit_log` igual desde el panel y desde el email, con el origen | Registrar solo lo del panel | Es un cambio de estado que saca el aviso del catálogo: hay que poder ver quién y desde dónde | Supuesto |
| D-115 | Eliminar un borrador lo borra con sus fotos. Eliminar un aviso que ya salió lo deja con `deleted_at`, libera la reserva del cupo fundador y cancela las órdenes pendientes | Borrar todo; dejar las órdenes abiertas | Lo publicado tiene pagos y registros que se conservan. Una orden abierta podría cobrar un aviso dado de baja | Supuesto |
| D-116 | "Me contactó una inmobiliaria" anota los contactos más recientes del aviso y avisa a admin con un email. Se registra una vez por aviso y por día | Un registro y un email por cada toque | El dueño puede tocar varias veces; admin necesita el dato, no una avalancha | Supuesto |
| D-117 | La ficha muestra "Disponible, confirmado el [fecha]" solo si la respuesta tiene menos de `rented_checkin_days` días | Mostrar la última respuesta siempre | Una confirmación vieja no dice nada sobre si sigue disponible | Supuesto |
| D-118 | La devolución total de una renovación saca solo los días que compró esa orden (y los de destacado que traía el plan); si la vigencia que queda ya pasó, el aviso vence. La de un destacado saca solo los días de ese paquete. Reemplaza a D-83 para esos dos casos | Terminar toda la vigencia (D-83) | El aviso ya tenía días pagos por otra orden: devolver una renovación no los borra | Lazar |
| D-119 | Al editar, cambiar de barrio no borra el pin, y una fecha de disponibilidad que ya pasó se precarga como "Ya" | Comportarse igual que al publicar | El pin ya está puesto y aprobado; una fecha pasada no deja guardar ningún cambio de condiciones | Supuesto |

## Admin

| # | Decisión | Descartado | Motivo | Origen |
|---|---|---|---|---|
| D-120 | El acceso a `/admin` se comprueba en tres capas: cada página y ruta empieza con `requireAdmin` (rol `admin` en la base, email en `ADMIN_EMAILS` y cuenta sin suspender), cada acción empieza con `runAdminAction` y cada función de módulo vuelve a comprobar con `assertAdminActor`. A quien no es admin se le responde 404. Una prueba lee `src/app/admin/` y falla si algo se saltea la guarda | Comprobar solo en el layout; ocultar los botones | Un layout no se vuelve a ejecutar al navegar y una acción se puede llamar sin pasar por la pantalla. Sacar un email de `ADMIN_EMAILS` corta el acceso en el acto, sin esperar a que venza la sesión | Supuesto |
| D-121 | Suspender una cuenta es un corte total: no publica, no paga, no contacta y no reporta. Al suspender, el panel ofrece dar de baja sus otros avisos, con la casilla tildada. Si igual paga con un link que ya tenía abierto, el pago se registra (la orden queda paga), el aviso no cambia y admin recibe el caso para devolver la plata | Suspensión que solo frena publicar; rechazar el pago | Una cuenta suspendida por estafa no puede seguir cobrando ni publicando. El pago no se puede frenar en Mercado Pago: se registra para poder devolverlo | Lazar |
| D-122 | "Pausar" desde admin es ocultar y mandar a revisión: el aviso pasa de `active` a `pending_review` sin origen ("revisión manual"), el dueño recibe un email y no lo puede deshacer. Si se aprueba, recupera el tiempo oculto | Una pausa de admin que el dueño puede levantar | Si admin pausa, es porque hay algo que revisar | Lazar |
| D-123 | Al aprobar un aviso que ya estaba publicado, la vigencia y el Destacado que estuviera corriendo se corren el tiempo que estuvo oculto | Devolver solo la vigencia | El dueño pagó los dos y no los usó mientras estuvo oculto | Lazar |
| D-124 | Aprobar un caso antes de pagar manda `review_approved` con un enlace para retomar (`/publicar/retomar/…`) | Mandar a `/publicar/plan` | Sin la cookie del navegador original, el aviso que ya no es borrador no se encuentra: el dueño tiene que poder pagar desde otro dispositivo | Supuesto |
| D-125 | Dar de baja un aviso no cancela su orden pendiente: solo deja de ofrecer el link de pago. Si alguien paga igual, `applyPayment` deja la orden paga sin publicar y avisa a admin | Cancelar la orden | La conciliación solo mira órdenes pendientes: cancelada, un pago que llegue igual no se detectaría | Supuesto |
| D-126 | Un caso está demorado cuando lleva en la cola más que `review_target_hours`, el mismo plazo que se le promete al dueño. La tarea `review-sla` corre una vez por día y le escribe a cada admin una sola vez por día, solo si hay casos demorados | 24 horas fijas | Regla 6 de CLAUDE.md. El plazo que se promete y el que se controla tienen que ser el mismo | Supuesto |
| D-127 | "Ver DNI" es una acción con confirmación, nunca un enlace. Se registra `dni_viewed` antes de descifrar. Solo dos archivos descifran DNI (`moderation/identity.ts` y `payments/export.ts`) y una prueba lo vigila. Bloquear el DNI de una cuenta se hace sin verlo y se guarda solo su huella | Mostrar el DNI en la ficha | El DNI es el dato más sensible que guarda el sitio | Supuesto |
| D-128 | La exportación de órdenes va por `POST` con rango de fechas obligatorio (un año como máximo), sin caché, con `;`, marca BOM y celdas protegidas contra fórmulas. Cada descarga queda en `audit_log` (`orders_exported`). El DNI sale de la declaración y, si la orden no tiene, del perfil | Un enlace `GET` | Un navegador puede precargar un enlace: dejaría DNI descifrados y registros que nadie pidió | Supuesto |
| D-129 | M6 no agrega tablas ni columnas. El historial de un aviso se arma con `audit_log`, sus órdenes, sus reportes y sus fechas; cada decisión de admin guarda de qué estado a qué estado pasó | Una tabla de historial de estados | Todo lo necesario ya estaba. Sin migraciones no hay choque con M5 | Supuesto |
| D-130 | Aprobar un arrepentimiento exige asociarlo antes a una orden cobrada y le anota a la orden el motivo `withdrawal`. "Devuelto" no se guarda: se deduce cuando la orden ya está `refunded`. El panel avisa si el email del pedido no es el de quien pagó | Marcar "devuelto" a mano | La devolución la informa Mercado Pago; el formulario no pide sesión | Supuesto |
| D-131 | La configuración se edita sin JSON: el control sale del esquema de cada clave. Al guardar se valida con el esquema, con la coherencia entre claves (por hora no supera por día, la foto procesada no pesa más que la original, los recordatorios llegan antes del borrado) y contra la versión que se abrió (`updated_at`). Un cambio de 10 veces o más, o a cero, pide una confirmación extra. 1 MB = 1.000.000 bytes | Topes máximos escritos en el código | Regla 6 de CLAUDE.md: no se escriben umbrales. El esquema de cada clave valida solo la forma (enteros positivos, proporciones entre 0 y 1, listas no vacías); qué valor es razonable lo decide quien lo carga | Supuesto |
| D-132 | Los barrios se traen de OpenStreetMap con un script (`pnpm geo:barrios`) que busca por radio alrededor del centro de cada localidad y asigna cada barrio a la localidad más cercana. El script no carga nada: deja `data/barrios/` para revisar. Se cargan desde P-73 con casillas; los sospechosos (cuarteles, repetidos, con nombre de otra localidad o de un tipo de propiedad) vienen destildados y el servidor recalcula el slug | Buscar por el área de cada localidad; cargar directo en la base | Buscar por área daba 0 barrios en Luján. Lo que entra al sitio lo revisa una persona. Los datos de OpenStreetMap piden atribución (ODbL), que va en el pie | Supuesto |
| D-133 | Una localidad o un barrio se desactiva, nunca se borra, y su slug no cambia. El cupo fundador no puede bajar de lo usado más lo reservado. Crear una localidad exige su centro y su cupo; activarla no exige precios, pero la pantalla avisa si faltan | Borrar; permitir cambiar el slug | Cambiar o borrar una dirección rompe enlaces e indexación | Supuesto |
| D-134 | En P-74 el precio por defecto de un plan no se borra; el fundador no supera al de lista; los días de Destacado incluidos no superan la vigencia del plan; un paquete sin precio no se vende | Permitir dejar un plan sin precio por defecto | Una localidad sin precio propio usa el por defecto: borrarlo dejaría sin poder cobrar | Supuesto |
| D-135 | El tablero cuenta los ingresos por fecha de pago (aunque después se devuelvan) y las devoluciones aparte, por fecha de devolución. Contactos son personas distintas que escribieron a un aviso por primera vez. Los períodos (hoy, 7 y 30 días) se cuentan en hora de Buenos Aires | Restar las devoluciones de los ingresos | Así cada número coincide con una consulta directa y no cambia hacia atrás | Supuesto |
| D-136 | Desactivar una localidad saca su página y no deja empezar avisos nuevos ahí, pero los avisos ya publicados siguen visibles hasta vencer (están pagos) y un aviso que ya está esperando el pago lo puede completar | Ocultar también los publicados | Ocultarlos sería quitarle a un dueño algo que ya pagó | Lazar |
| D-137 | Si mientras un aviso estaba oculto en revisión se devolvió un pago suyo, al aprobarlo no recupera el tiempo oculto | Correr la vigencia igual | Recuperar días es compensar algo pagado; si la plata se devolvió, serían días gratis | Supuesto |
| D-138 | El cupo fundador de una localidad no tiene un tope máximo escrito en el código: solo no puede ser negativo ni bajar de lo usado más lo reservado | Un tope fijo de 1000 | Regla 6 de CLAUDE.md: el número lo decide Lazar en P-73 | Supuesto |
| D-139 | Aprobar un caso que entró a revisión por una edición del dueño (M5) también le devuelve el tiempo oculto en la vigencia y el Destacado, igual que D-123. La única excepción es la de D-137: si la plata se devolvió, no recupera días | No devolver tiempo porque la revisión la provocó el dueño | El dueño pagó ese tiempo y no lo pudo usar | Lazar |

## Técnicas

| # | Decisión | Descartado | Motivo | Origen |
|---|---|---|---|---|
| D-39 | Next.js (App Router) con TypeScript estricto, Tailwind y shadcn/ui | Otro framework | SEO por servidor, una sola base de código y componentes accesibles | Lazar |
| D-40 | Postgres en Supabase São Paulo, usado como Postgres pelado con Drizzle | Supabase con su API y su auth; Neon | Lazar ya tiene cuenta. La API pública se apaga para que la base solo se toque desde el servidor | Supuesto |
| D-41 | Better Auth con Google y código por email | Supabase Auth; Clerk | Los usuarios viven en la base propia, sin costo por usuario | Lazar |
| D-42 | Hosting en Vercel São Paulo, sin Cloudflare delante del sitio | Cloudflare como CDN delante de Vercel | Vercel ya trae su CDN. Dos en cadena complican la caché | Supuesto |
| D-43 | Fotos en Cloudflare R2, servidas con transformaciones de Cloudflare en un subdominio | Almacenamiento de Supabase; optimizador de imágenes de Vercel | Sin costo por tráfico de salida | Lazar |
| D-44 | Sin Redis: los límites de uso se cuentan en Postgres | Upstash Redis | Un proveedor menos. El volumen del MVP no lo necesita | Supuesto |
| D-45 | Tareas programadas con Vercel Cron y barridos que leen la base | Inngest; Trigger.dev | Un barrido relee la verdad en cada corrida y se corrige solo. Un proveedor menos | Supuesto |
| D-46 | El vencimiento de un aviso es un filtro por fecha en la consulta | Depender de un cron que cambie el estado | El aviso deja de verse en el segundo exacto aunque el cron falle | Supuesto |
| D-47 | MapLibre con OpenFreeMap, cargado solo cuando hace falta | Google Maps | Sin costo por uso | Lazar |
| D-48 | Meta Pixel más Conversions API desde el servidor | Solo Pixel | El tráfico viene de Meta. Sin los eventos de contacto y de pago, la publicidad no se puede optimizar | Supuesto |
| D-49 | PostHog para producto y Sentry para errores | Una sola herramienta | Embudos del quiz por un lado, alertas de pagos por el otro | Lazar |
| D-50 | La imagen para compartir de cada aviso se genera al publicar o editar y se guarda | Generarla en cada visita | Rapidez y menos costo | Supuesto |
| D-51 | El filtro de ambientes es un mínimo ("2 o más") | Cantidad exacta | Es lo que espera quien busca y coincide con `saved_searches.min_rooms`, así las alertas de M4 filtran igual que el catálogo | Supuesto |
| D-52 | Los barrios de prueba solo existen en los datos de prueba | Cargar barrios inventados en producción | Un barrio inventado en producción quedaría indexado y confundiría. Los reales los carga Lazar | Supuesto |
| D-53 | La caché del catálogo usa `unstable_cache` con etiquetas, sin "Cache Components" de Next.js 16 | Activar Cache Components | Activarlo cambiaría cómo se comporta todo lo hecho en M0 | Supuesto |
| D-54 | Una ficha que ya no está responde 404 y muestra avisos de la zona en la misma respuesta | Redirigir a la zona; responder 410 | El 404 saca la ficha del índice sin perder al visitante. Next.js no permite 410 sin trucos | Supuesto |
| D-55 | Sentry y PostHog se cargan en el navegador después de pintar la página | Cargarlos antes, como cualquier script | La ficha tiene que mostrar su contenido en menos de 2,5 s. Un error que ocurra antes de que termine de cargar la página no se registra, salvo que llegue a una pantalla de error | Lazar |
| D-56 | El borrador nace en el paso 1 sin localidad: `locality_id` es nulo solo en `draft` (restricción en la base) | Crear el borrador en el paso 2 | Guardar desde el primer toque es lo que permite retomar | Supuesto |
| D-57 | El borrador anónimo se abre con un token en una cookie; la base guarda su huella. Con dueño, hace falta la sesión de esa cuenta | Borrador solo en el navegador hasta el login | Las fotos suben al servidor antes del login, así que el borrador tiene que existir en la base | Supuesto |
| D-58 | La asociación al iniciar sesión pasa en `/publicar/continuar`, el destino del login | Hooks de Better Auth | Funciona igual con Google y con código, y no ata la regla a la librería de login | Supuesto |
| D-59 | El enlace de `draft_resume` no inicia sesión: pide ingresar con la cuenta dueña | Enlace mágico que inicia sesión | El borrador tiene DNI y WhatsApp. Un email reenviado no tiene que abrirlos | Supuesto |
| D-60 | El punto público se conserva si el pin se movió 100 m o menos y el punto sigue a 80–250 m del pin nuevo | Conservarlo solo por la distancia movida | Varios movimientos chicos podían dejar la propiedad fuera del círculo | Supuesto |
| D-61 | Subida directa con permiso de un solo uso (tipo, tamaño e `If-None-Match: *` firmados) y confirmación que compara el tamaño | Subir a través del servidor | Las fotos no pasan por Vercel. R2 no documenta si hace cumplir el tamaño firmado, por eso se vuelve a comprobar | Supuesto |
| D-62 | El servidor limpia los metadatos de toda foto al confirmarla | Confiar en la compresión del celular | El plan B sube la original; la ubicación del dueño no puede depender de eso | Supuesto |
| D-63 | Sin R2, fuera de producción las fotos van a una carpeta local con un permiso que imita a R2 | Exigir R2 para desarrollar | Se puede probar todo sin la cuenta de Cloudflare. En producción, sin R2 la subida falla | Supuesto |
| D-64 | En M2, `/publicar/plan` muestra "sin precios cargados" y P-20 dice el precio sin cifra | Mostrar precios de ejemplo | No hay precios aprobados hasta M3 | Lazar |
| D-65 | Las tareas `draft-reminders` y `photo-cleanup` corren una vez por día | Cada hora | Límite del plan Hobby de Vercel. Los recordatorios se calculan por fecha, así que un día de demora no rompe nada | Supuesto |
| D-66 | Las fotos se reordenan arrastrando desde una manija y también con flechas | Solo arrastrar | Arrastrar con el dedo choca con el scroll y no sirve con lector de pantalla | Supuesto |
| D-67 | Cada paso respalda lo escrito en el navegador, salvo el DNI, y sin conexión espera a que vuelva | Perder lo escrito si se corta | Los dueños cargan desde el celular, muchas veces con datos móviles | Supuesto |
| D-76 | El envío de alertas reserva cada aviso en `alert_deliveries` antes de mandar el email y libera la reserva si el envío falla. Solo cuenta avisos publicados después de crear la alerta | Marcar como enviado después de mandar | Dos corridas a la vez no pueden mandar el mismo aviso dos veces, y un email que falla se reintenta en la corrida siguiente | Supuesto |
| D-77 | La página de enlaces de un toque (P-55), los tokens `rented_yes`/`rented_no` y el email `rented_checkin` se hacen en M4 | Dejarlos para M5 | El reporte "ya está alquilado" (M4) necesita la consulta al dueño. M5 reusa lo mismo para su tarea | Supuesto |
| D-78 | `send-alerts` corre cada 30 minutos y `send-alert-digests` una vez por día | Las dos diarias (D-65) | Una alerta instantánea que llega al día siguiente no sirve. Necesita Vercel Pro: el plan Hobby solo permite tareas diarias | Supuesto |
| D-148 | Los intentos de ingreso (probar un código o abrir Google) tienen un tope por IP propio, sobre `rate_limits` y con el valor de `app_settings` (`login_limit_ip`). El limitador de Better Auth se apaga en esas rutas. Las rutas del plugin de código que el sitio no usa (recuperar contraseña, cambiar email, verificar email, comprobar código) quedan apagadas | Dejar el limitador de Better Auth; sacarlo sin reemplazo | El de Better Auth cuenta en la memoria de cada instancia con valores de la librería: el tope real cambia con las instancias de Vercel y en una red de celular desconocidos se frenan entre sí. Contra adivinar códigos ya protegen los intentos por código y los límites del pedido de código. Las rutas sin uso mandaban emails sin anti-bot ni límites. Si el dominio pasa por un proxy (la nube naranja de Cloudflare), todos compartirían pocas IP y hay que revisar este tope | Lazar |
| D-149 | Los textos legales del sitio viven en `src/content/legal/` y los datos de quien presta el servicio en variables de entorno. Se publican solo las herramientas que están construidas | Guardarlos en la base; publicar el texto completo con herramientas futuras | El repositorio es público y esos datos no van en él. Declarar algo que el sitio no hace es información falsa | Supuesto |
| D-150 | La medición (PostHog) arranca solo si la persona acepta las cookies | Medir desde la primera visita | Es lo que dice la política de privacidad | Lazar |
| D-151 | La baja de servicio se guarda junto a los arrepentimientos con código `BAJA-` y se hace a mano desde admin, sin orden de pago | Tabla propia; dar de baja sola al enviar | El formulario no pide sesión, así que no prueba quién pide; con el prefijo no hace falta cambiar la base | Supuesto |
| D-152 | Por ahora no se factura y el sitio no publica nombre, CUIT, condición fiscal ni domicilio de quien cobra. El único contacto publicado es `hola@alquilacerca.com`. Reemplaza lo de D-149 sobre variables de entorno | Cargar esos datos antes de cobrar | Todavía no se factura | Lazar |
| D-153 | En pantalla el cupo fundador se llama "N% OFF de estreno", con el porcentaje calculado de los precios cargados (el menor entre los planes). El cupo pasa de 20 a 10 avisos por localidad. El código y el panel admin lo siguen llamando cupo fundador | Seguir con "precio fundador"; escribir el 90% fijo | El nombre anterior no atraía. Calculado, el número nunca miente si cambian los precios | Lazar |
| D-157 | La voz del sitio sigue la "regla del abuelo": una persona de 70 años entiende cada botón, título y aclaración a la primera lectura. A lo que se ve o se busca le decimos "propiedad", a lo que el dueño gestiona le decimos "publicación"; "aviso" no se usa como sustantivo. No se usa "sin comisión", "honorarios" ni "0% comisión" en títulos, hero ni beneficios (se dice "sin inmobiliarias" o "sin gastos de inmobiliaria"), ni "Corredor Oeste" (se nombran Luján, Moreno, Pilar y zona). Una localidad sin propiedades no muestra "0 propiedades". Los botones de arrepentimiento y de baja quedan solo en el pie, sin la tira de la portada | Seguir con "aviso", "0% comisión" y "Corredor Oeste"; dejar la tira de arrepentimiento y baja arriba de la portada | "Aviso" y "comisión" generan dudas ("¿comisión de qué?") y la zona no la nombra nadie así. La tira duplicaba el pie. Queda abierta la duda #11 de [legal](legal.md): el abogado confirma si el pie alcanza. La declaración jurada y los términos conservan "comisión" en sentido legal y la declaración sigue diciendo "aviso" hasta que el abogado la revise | Lazar |

## Decisiones abiertas

Las tiene que cerrar Lazar. Ninguna frena la documentación.

| Tema | Qué falta |
|---|---|
| Textos legales | Revisión de un abogado (ver [legal](legal.md)) |
| Barrios | Revisar la lista de `data/barrios/barrios-osm.md` (sacada de OpenStreetMap) y cargarla desde P-73 |
| Facturación | Condición fiscal de quien factura (D-68) y tipo de comprobante |
