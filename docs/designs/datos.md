# Modelo de datos

Última actualización: 28/11/2026

Define las tablas, sus estados y las reglas que la base de datos hace cumplir. Los nombres de tablas, columnas y estados están en inglés porque son identificadores de código. Los flujos que mueven estos datos están en [flujos](flujos.md).

## Convenciones

- Base: PostgreSQL con las extensiones PostGIS, `pg_trgm` y `unaccent`.
- Claves primarias `uuid`, salvo donde se indica.
- Fechas en `timestamptz`, guardadas en UTC. Los cálculos de "día" usan la hora de Buenos Aires.
- Plata en enteros, sin decimales. Los cobros son siempre en pesos.
- Los estados son tipos `enum` de Postgres.
- Toda tabla tiene `created_at`. Las que se editan tienen `updated_at`.
- La base solo se accede desde el servidor de la aplicación. La API pública de Supabase queda apagada, todas las tablas tienen RLS activado sin políticas y los roles `anon` y `authenticated` no tienen permisos.
- Las extensiones viven en el esquema `extensions`, como en Supabase.
- Los puntos geográficos usan el dominio `geo_point`, que es `geography(Point, 4326)`. Existe porque Drizzle Kit no sabe escribir ese tipo en una columna.

## Mapa general

```mermaid
erDiagram
    provinces ||--o{ districts : tiene
    provinces ||--o{ localities : tiene
    districts ||--o{ localities : agrupa
    localities ||--o{ neighborhoods : tiene
    localities ||--o{ listings : ubica
    user ||--|| user_profiles : extiende
    user ||--o{ listings : publica
    listings ||--o{ listing_photos : tiene
    listings ||--o{ orders : se_paga_con
    listings ||--o{ leads : recibe
    listings ||--o{ reports : recibe
    listings ||--o{ favorites : guardado_en
    user ||--o{ saved_searches : crea
    plans ||--o{ plan_prices : cuesta
    plans ||--o{ orders : contratado_en
    localities ||--o{ founder_reservations : reserva
    orders ||--o| declarations : respalda
```

## Geografía

### `provinces`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `name` | text | "Buenos Aires" |
| `slug` | text | Único. `buenos-aires` |

### `districts`

Partido o departamento. Sirve para agrupar localidades y para desambiguar nombres repetidos.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `province_id` | uuid | |
| `name` | text | "Luján" |
| `slug` | text | Único dentro de la provincia |

### `localities`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `province_id` | uuid | |
| `district_id` | uuid | |
| `name` | text | "Open Door" |
| `slug` | text | Único dentro de la provincia. `open-door` |
| `status` | `locality_status` | `inactive` o `active` |
| `center` | `geo_point` | Centro del mapa al elegir la localidad |
| `founder_quota_limit` | int | Publicaciones de regalo de la localidad. Por defecto 3 (D-158) |
| `activated_at` | timestamptz | Cuándo se activó |

Una localidad `inactive` no acepta avisos, pero sí acepta alertas de inquilinos. Eso muestra dónde hay demanda antes de abrir una ciudad.

### `neighborhoods`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `locality_id` | uuid | |
| `name` | text | "Centro" |
| `slug` | text | Único dentro de la localidad |
| `center` | `geo_point` | Centro del mapa al elegir el barrio |
| `is_active` | boolean | |

El `slug` de un barrio no puede coincidir con el de un tipo de propiedad (`departamentos`, `casas`, `ph`, `habitaciones`, `locales`, `oficinas`), porque comparten el mismo lugar en la URL. La base lo hace cumplir con la restricción `neighborhoods_slug_not_reserved`.

## Usuarios

### Tablas de Better Auth

`user`, `session`, `account` y `verification` las crea y las maneja Better Auth (esquema generado con su CLI). No se les agregan columnas propias. Sus fechas son `timestamptz` como el resto.

### `user_profiles`

| Columna | Tipo | Notas |
|---|---|---|
| `user_id` | text | Clave primaria y referencia a `user` |
| `first_name` | text | |
| `last_name` | text | |
| `dni_encrypted` | text | Cifrado por la aplicación. Solo lo descifra admin |
| `dni_hash` | text | Huella no reversible, para detectar repetidos y bloqueados |
| `whatsapp_e164` | text | Formato internacional: `+5492323123456` |
| `hide_name` | boolean | Si es verdadero, la ficha muestra "Dueño/a" |
| `role` | `user_role` | `user` o `admin` |
| `banned_at` | timestamptz | Si tiene valor, la cuenta está suspendida |
| `ban_reason` | text | |

El WhatsApp es uno por cuenta, no uno por aviso.

### `blocked_identities`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `kind` | `identity_kind` | `phone`, `dni` o `email` |
| `value` | text | Teléfono o email en claro; huella en el caso del DNI |
| `reason` | text | |
| `created_by` | text | Admin que lo cargó |

Único por (`kind`, `value`).

## Avisos

### `listings`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `code` | bigint | Código público del aviso. Sale de una secuencia que arranca en 1001 |
| `owner_id` | text | Nulo mientras el borrador es anónimo |
| `draft_token_hash` | text | Huella del token del borrador anónimo |
| `status` | `listing_status` | Ver estados |
| `property_type` | `property_type` | Ver tipos |
| `locality_id` | uuid | Nulo solo en `draft`: el borrador nace en el paso 1, antes de elegir la ubicación |
| `neighborhood_id` | uuid | Opcional |
| `exact_point` | geography(Point) | **Privado.** Donde el dueño puso el pin |
| `public_point` | geography(Point) | Punto corrido que se muestra en el mapa |
| `show_exact_address` | boolean | Por defecto falso |
| `street_text` | text | **Privado** salvo `show_exact_address` |
| `title` | text | |
| `description` | text | Opcional |
| `price_amount` | bigint | Alquiler mensual |
| `price_currency` | `currency` | `ARS` o `USD` |
| `expenses_amount` | bigint | Nulo si no informa |
| `no_expenses` | boolean | "Sin expensas" |
| `rooms` | smallint | Ambientes |
| `bedrooms` | smallint | |
| `bathrooms` | smallint | |
| `area_m2` | int | Opcional en vivienda, obligatorio en locales y oficinas |
| `has_garage` | boolean | |
| `has_outdoor` | boolean | Patio o balcón |
| `pets_allowed` | boolean | Nulo en locales y oficinas |
| `furnished` | boolean | Nulo en locales y oficinas |
| `guarantees` | `guarantee[]` | Garantías aceptadas |
| `available_from` | date | Nulo significa disponibilidad inmediata |
| `adjustment_months` | smallint | Cada cuántos meses se ajusta |
| `adjustment_index` | `adjustment_index` | `ipc`, `icl`, `other` o `negotiable` |
| `contract_months` | smallint | Duración del contrato |
| `deposit_months` | numeric(3,1) | Meses de depósito |
| `advance_months` | smallint | Meses por adelantado |
| `attributes` | jsonb | Datos propios de locales y oficinas |
| `review_origin` | `review_origin` | Por qué está en revisión |
| `review_flags` | jsonb | Qué controles saltaron |
| `review_started_at` | timestamptz | |
| `reviewed_by` | text | |
| `reviewed_at` | timestamptz | |
| `rejection_reason` | `rejection_reason` | |
| `rejection_note` | text | |
| `published_at` | timestamptz | Primera vez que salió publicado |
| `expires_at` | timestamptz | Fin de la vigencia |
| `paused_at` | timestamptz | |
| `rented_at` | timestamptz | |
| `featured_until` | timestamptz | Destacado mientras sea futuro |
| `last_checkin_at` | timestamptz | Última respuesta a "¿ya lo alquilaste?" |
| `og_image_key` | text | Imagen para compartir, ya generada |
| `og_image_version` | int | Sube cada vez que se regenera |
| `edit_baseline` | jsonb | **Privado.** Ancla de la edición: `{ exactPoint, photosAt }`, el pin y el momento de las fotos aprobadas. Nulo hasta la primera edición: vale el pin actual y `published_at` (D-102) |
| `deleted_at` | timestamptz | Baja voluntaria de un aviso ya publicado. Con valor, el aviso no se muestra en ningún lado |

Una habitación (`room`) no guarda ambientes ni dormitorios: quedan nulos.

`attributes` para `shop` y `office` guarda `has_storefront` (vidriera), `has_storage` (depósito) y `allowed_use` (rubros permitidos, texto corto).

### `listing_photos`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `listing_id` | uuid | |
| `storage_key` | text | Clave del archivo en R2 |
| `status` | `photo_status` | `pending` hasta que se confirma la subida, después `ready` |
| `position` | smallint | Orden. La posición 0 es la portada |
| `width`, `height` | int | |
| `bytes` | int | |

La fila se crea **antes** de subir el archivo. Así no puede existir un archivo en R2 sin una fila que lo señale, y la limpieza sabe qué borrar.

La clave del archivo es `photos/<listing_id>/<photo_id>`. Una foto `pending` más vieja que `pending_photo_ttl_hours` no cuenta para el tope de fotos ni para el avance del quiz, aunque la limpieza todavía no la haya borrado.

### `listing_daily_stats`

| Columna | Tipo | Notas |
|---|---|---|
| `listing_id` | uuid | |
| `date` | date | Día en hora de Buenos Aires |
| `views` | int | Visitas a la ficha |

Clave primaria: (`listing_id`, `date`).

## Interacción

### `leads`

Un contacto es una persona con cuenta que tocó "Contactar por WhatsApp" en un aviso.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `listing_id` | uuid | |
| `user_id` | text | |
| `first_contact_at` | timestamptz | |
| `last_contact_at` | timestamptz | |
| `contact_count` | int | Cuántas veces pidió el número (empieza en 1) |

Único por (`listing_id`, `user_id`). El número que ve el dueño es la cantidad de filas, es decir personas distintas. Si quien contacta es el dueño del aviso, no se guarda fila. Los límites de contacto cuentan solo las filas nuevas (D-69).

### `reports`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `listing_id` | uuid | |
| `reporter_id` | text | |
| `reason` | `report_reason` | Ver motivos |
| `comment` | text | Opcional |
| `status` | `report_status` | `open`, `upheld` o `dismissed` |
| `resolved_by` | text | |
| `resolved_at` | timestamptz | |
| `created_at` | timestamptz | |

Único por (`listing_id`, `reporter_id`): el segundo intento no inserta nada y la pantalla dice "Ya reportaste este aviso". Índices (`listing_id`, `status`) para sumar el peso de los abiertos y (`reporter_id`, `status`) para contar los descartados de quien reporta. El peso se calcula al sumar, no se guarda (ver [moderación](moderacion-y-privacidad.md#reportes)).

### `favorites`

Clave primaria: (`user_id`, `listing_id`), más `created_at` para ordenarlos. Solo se agrega un aviso visible; si después deja de estarlo, sigue en la lista de P-41 atenuado y sin fotos.

### `saved_searches`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `user_id` | text | |
| `locality_id` | uuid | Obligatorio |
| `neighborhood_id` | uuid | Opcional |
| `property_type` | `property_type` | Opcional |
| `max_price` | bigint | Opcional, mayor que cero |
| `price_currency` | `currency` | Nula si y solo si `max_price` es nulo (restricción en la base) |
| `min_rooms` | smallint | Opcional |
| `pets_allowed` | boolean | Opcional |
| `frequency` | `alert_frequency` | `instant` o `daily` |
| `is_active` | boolean | |
| `last_run_at` | timestamptz | |
| `created_at` | timestamptz | Solo avisan los avisos publicados desde este momento |

Hay un tope por persona (`max_saved_searches_per_user`). Crear una igual a otra existente la reactiva con la frecuencia nueva en lugar de duplicarla (D-72).

### `alert_deliveries`

Clave primaria: (`saved_search_id`, `listing_id`), más `created_at`. Evita avisar dos veces por el mismo aviso: la tarea inserta la fila antes de mandar el email (`on conflict do nothing returning`) y la borra si el envío falla, para reintentar en la corrida siguiente (D-76).

## Precios

### `plans`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `code` | text | `m1`, `m2` o `m3` |
| `duration_days` | int | 30, 60 o 90 |
| `included_featured_days` | int | Nulo significa toda la vigencia. 0 significa sin destacado |
| `is_most_popular` | boolean | Marca "Más elegido" |
| `position` | smallint | Orden en la tabla de precios |
| `is_active` | boolean | |

### `plan_prices`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `plan_id` | uuid | |
| `locality_id` | uuid | Nulo significa precio por defecto |
| `list_price` | int | Precio de lista en pesos |
| `founder_price` | int | Del descuento anterior: se graba igual a `list_price` y no se usa (D-158) |

Único por (`plan_id`, `locality_id`), con los nulos tratados como iguales (un solo precio por defecto por plan). Si una localidad no tiene precio propio, usa el precio por defecto. Sin ninguno de los dos, la localidad no tiene precios y P-30 no deja pagar.

`pnpm db:seed` carga los tres planes, sus precios por defecto y los tres paquetes con precio (D-95), sin pisar lo que haya cambiado admin. `pnpm db:seed:demo` carga además precios de prueba evidentemente falsos por localidad (solo local y vistas previas).

### `featured_packs`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `days` | int | 5, 10 o 15 |
| `price` | int | En pesos. Nulo: el paquete no se vende |
| `is_active` | boolean | |

## Cobros

### `orders`

Una orden es un intento de cobro. Guarda el precio tal como estaba al crearla, para que un cambio de precio posterior no la afecte.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | Viaja a Mercado Pago como referencia externa |
| `user_id` | text | |
| `listing_id` | uuid | |
| `kind` | `order_kind` | `publication`, `renewal` o `featured` |
| `plan_id` | uuid | Para `publication` y `renewal` |
| `featured_pack_id` | uuid | Para `featured` |
| `locality_id` | uuid | |
| `list_price` | int | Precio de lista al crear la orden |
| `amount` | int | Lo que se cobra |
| `days` | int | Días de vigencia o de destacado que compra, congelados al crear la orden (D-92) |
| `included_featured_days` | int | Días de destacado incluidos en el plan al crear la orden. Nulo: toda la vigencia |
| `is_founder` | boolean | Pagó con el descuento de estreno anterior. Las órdenes nuevas van en falso |
| `status` | `order_status` | Ver estados |
| `mp_order_id` | text | Orden de Mercado Pago (`ORD…`) |
| `mp_payment_id` | text | **Único.** Pago que activó la orden (`PAY…`). Impide registrar dos veces el mismo pago |
| `checkout_url` | text | Link de pago, para reintentar con el mismo mientras no venza |
| `checkout_expires_at` | timestamptz | Vencimiento del link de pago |
| `paid_at` | timestamptz | |
| `refunded_at` | timestamptz | |
| `refund_amount` | int | |
| `refund_reason` | `refund_reason` | `withdrawal`, `not_attributable` o `duplicate` |
| `declaration_id` | uuid | |
| `invoiced_at` | timestamptz | Marcado a mano desde admin |
| `invoice_number` | text | |

### `founder_reservations`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `locality_id` | uuid | |
| `listing_id` | uuid | |
| `user_id` | text | |
| `kind` | `reservation_kind` | `gift`: regalo usado. `checkout` y `review_hold` son del descuento anterior y ya no se crean |
| `order_id` | uuid | Solo en las `checkout` viejas |
| `expires_at` | timestamptz | |
| `consumed_at` | timestamptz | En `gift`, cuándo se publicó |

Un regalo usado es una fila `gift` con `consumed_at`.

### `payment_events`

Registro de los avisos de Mercado Pago con firma válida, tal como llegan. Los de firma inválida no se guardan (D-80).

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `event_key` | text | **Único.** Identifica un aviso de Mercado Pago (D-143) |
| `mp_order_id` | text | Orden de Mercado Pago que informa el aviso |
| `payload` | jsonb | |
| `received_at` | timestamptz | |
| `processed_at` | timestamptz | |
| `outcome` | text | Qué se hizo con el aviso |

### `declarations`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `user_id` | text | |
| `listing_id` | uuid | |
| `text_version` | text | Versión del texto aceptado |
| `first_name`, `last_name` | text | Como estaban al aceptar |
| `dni_encrypted` | text | |
| `accepted_at` | timestamptz | |
| `ip_hash` | text | |
| `user_agent` | text | |

### `withdrawal_requests`

Pedidos de arrepentimiento.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `code` | text | Único. Se le muestra a quien lo pide |
| `full_name` | text | |
| `email` | text | |
| `phone` | text | Opcional |
| `reference_text` | text | Código del aviso o dato del pago |
| `comment` | text | Opcional |
| `order_id` | uuid | La completa admin al identificar el cobro |
| `status` | `withdrawal_status` | `received`, `approved`, `rejected` o `refunded` |
| `resolved_by` | text | |
| `resolved_at` | timestamptz | |

## Operación

### `app_settings`

Clave y valor (`jsonb`). Guarda los límites y umbrales que se ajustan sin desplegar: máximo de avisos activos por dueño, límites de contactos, umbral de reportes, mínimo de avisos para indexar una página, palabras clave de alerta y plazos.

| Columna | Tipo | Notas |
|---|---|---|
| `key` | text | Clave primaria |
| `value` | jsonb | Validado contra el esquema de cada clave |
| `updated_by` | text | Quién lo cambió por última vez (`seed` o el admin) |

Las claves, su tipo y su explicación están en `src/modules/settings/definitions.ts`. M3 suma `founder_checkout_minutes` (duración del link de pago), `withdrawal_limit_ip` y `withdrawal_limit_email` (D-90). M5 suma `rented_checkin_days`, `expiry_reminder_days` y `edit_pin_review_meters` (D-108); el tope de intentos de ingreso por IP suma `login_limit_ip` (D-148). Los valores no están en el repositorio: `pnpm db:seed` los toma de un archivo privado (`settings.seed.local.json`, con `settings.seed.example.json` como modelo) y solo inserta las claves que faltan, sin pisar lo que cambió admin. Si una clave obligatoria falta, la lectura falla con un error claro: el código nunca usa un número propio en su lugar.

### `rate_limits`

| Columna | Tipo | Notas |
|---|---|---|
| `key` | text | Por ejemplo `otp:email:<huella>` |
| `window_start` | timestamptz | Inicio de la ventana |
| `count` | int | |

Clave primaria: (`key`, `window_start`). Ventana fija: `src/lib/rate-limit.ts` suma y compara en una sola consulta atómica. Las claves usan una huella con secreto, nunca el email ni la IP en claro.

### `action_tokens`

Enlaces de un toque que llegan por email.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `token_hash` | text | Único |
| `action` | `token_action` | `rented_yes`, `rented_no`, `resume_draft` o `unsubscribe_alert` |
| `entity_id` | uuid | Aviso o búsqueda guardada |
| `expires_at` | timestamptz | |
| `used_at` | timestamptz | |

### `email_log`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `template` | text | Por ejemplo `login_code` |
| `entity_id` | uuid | Aviso o búsqueda guardada. Nulo en los emails que no son recordatorios |
| `occurrence_key` | text | Qué vez es (por ejemplo, la fecha del recordatorio). Nulo si no aplica |
| `to_email` | text | |
| `provider_message_id` | text | Identificador de Resend |
| `sent_at` | timestamptz | Nulo si el envío falló |
| `error` | text | Motivo del fallo |

Único por (`template`, `entity_id`, `occurrence_key`). Es lo que impide mandar dos veces el mismo recordatorio. Los emails sin `entity_id` (como `login_code`) no chocan entre sí.

### `audit_log`

Registra cada acción de admin y cada cambio de estado que involucra plata: quién, qué, sobre qué y cuándo.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `actor_id` | text | Usuario que hizo la acción. Nulo si fue el sistema |
| `action` | text | Qué se hizo |
| `entity_type` | text | Sobre qué tipo de cosa |
| `entity_id` | text | Sobre cuál |
| `data` | jsonb | Detalle: valores anteriores y nuevos |

Acciones de admin (M6), todas con `actor_id`:

| `action` | Sobre | Detalle en `data` |
|---|---|---|
| `listing_approved` | `listing` | De qué estado a qué estado, origen, inicio de la revisión, tiempo oculto, vigencia y Destacado nuevos, qué pasó con los reportes |
| `listing_rejected` | `listing` | De qué estado, motivo, nota interna, mensaje al dueño, origen y si vino de una baja completa o de una suspensión |
| `listing_held` | `listing` | "Ocultar y revisar": de `active` a `pending_review`, con la nota |
| `user_suspended`, `user_reactivated` | `user` | Motivo |
| `identity_blocked`, `identity_unblocked` | `blocked_identity` | Tipo, valor (el DNI nunca: dice "huella del DNI"), motivo y cuenta de origen |
| `dni_viewed` | `user` o `declaration` | De dónde se leyó. Nunca el número |
| `orders_exported` | `orders` | Rango de fechas, si eran solo las sin facturar, cantidad de filas |
| `order_invoiced`, `order_refund_reason_set` | `order` | Antes y después |
| `payment_issue_resolved` | `audit_log` (el `payment_issue`) | Qué hizo admin |
| `withdrawal_linked`, `withdrawal_resolved` | `withdrawal_request` | Orden, decisión y mensaje |
| `setting_updated` | `app_setting` | Clave, antes y después |
| `locality_created`, `locality_updated`, `locality_activated`, `locality_deactivated`, `neighborhood_created`, `neighborhood_updated`, `neighborhoods_imported` | `locality` o `neighborhood` | Antes y después; en la importación, qué barrios se crearon |
| `plan_price_set`, `plan_price_removed`, `plan_featured_days_set`, `featured_pack_set` | `plan` o `featured_pack` | Localidad (o por defecto), antes y después |

El historial de un aviso en P-75 se arma leyendo estas filas, sus órdenes y sus reportes (D-129).

## Estados y tipos

### `listing_status`

| Estado | Significado | Se ve en el catálogo |
|---|---|---|
| `draft` | Borrador en carga | No |
| `pending_review` | Esperando revisión de admin | No |
| `pending_payment` | Listo para pagar | No |
| `active` | Publicado | Sí, mientras `expires_at` sea futuro |
| `paused` | Pausado por el dueño | No |
| `rented` | Marcado como alquilado | Solo su ficha, con cartel "Alquilado", durante 30 días |
| `expired` | Venció la vigencia | No |
| `rejected` | Dado de baja por admin | No |

El prompt original listaba `REJECTED_BROKER`. Acá es `rejected` con `rejection_reason = broker`, porque un aviso también se puede rechazar por otros motivos.

### Otros tipos

| Tipo | Valores |
|---|---|
| `property_type` | `apartment`, `house`, `ph`, `room`, `shop`, `office` |
| `currency` | `ARS`, `USD` |
| `guarantee` | `payslip` (recibo de sueldo), `owner_guarantor` (garante propietario), `surety_insurance` (seguro de caución), `negotiable` (a convenir) |
| `adjustment_index` | `ipc`, `icl`, `other`, `negotiable` |
| `review_origin` | `pre_payment`, `reports`, `edit` |
| `rejection_reason` | `broker`, `fake`, `duplicate`, `prohibited_content`, `other` |
| `report_reason` | `broker`, `charges_commission`, `scam`, `already_rented`, `wrong_info`, `other` |
| `order_kind` | `publication`, `renewal`, `featured` |
| `order_status` | `pending`, `paid`, `expired`, `cancelled`, `refunded` |
| `reservation_kind` | `checkout`, `review_hold`, `gift` |

Vivienda es `apartment`, `house`, `ph` y `room`. Comercial es `shop` y `office`. La categoría se deduce del tipo; no se guarda.

## Reglas que hace cumplir la base

1. **Un pago se registra una sola vez.** `orders.mp_payment_id` es único.
2. **Un aviso de Mercado Pago se procesa una sola vez.** `payment_events.event_key` es único.
3. **Una sola orden de publicación pendiente por aviso.** Índice único parcial sobre `orders(listing_id)` donde `status = 'pending'` y `kind` es `publication` o `renewal`. Otro índice igual para `kind = 'featured'`, así comprar un destacado no choca con una renovación (D-85).
4. **Una sola reserva viva por aviso.** Índice único parcial sobre `founder_reservations(listing_id)` donde `consumed_at` es nulo.
5. **Un contacto por persona por aviso.** `leads` único por (`listing_id`, `user_id`).
6. **Un reporte por persona por aviso.** `reports` único por (`listing_id`, `reporter_id`).
7. **Un aviso `active` está completo.** Restricción que exige `owner_id`, `published_at`, `expires_at`, `public_point`, `title` y `price_amount`.
8. **Un recordatorio no se repite.** `email_log` único.
9. **Un barrio no se llama como un tipo de propiedad.** Restricción `CHECK` sobre `neighborhoods.slug`.
10. **Un aviso tiene precio positivo.** `price_amount > 0` cuando tiene valor.

## Reglas que se calculan al consultar

Estas reglas no dependen de que una tarea programada haya corrido.

- **Visible en el catálogo:** `status = 'active' AND expires_at > now() AND deleted_at IS NULL`.
- **Ficha alquilada visible:** `status = 'rented'` y `rented_at` dentro de los últimos 30 días. Muestra el cartel "Alquilado" y no tiene botón de contacto.
- **Destacado:** `featured_until > now()`.
- **Publicaciones gratis usadas en una localidad:** filas `gift` consumidas.
- **Publicaciones gratis disponibles:** `founder_quota_limit` menos las usadas, con mínimo 0.

## Qué nunca sale al público

Las páginas públicas leen los avisos a través de una única función que devuelve solo los campos permitidos. Estos campos no pasan por esa función:

- `exact_point`.
- `street_text`, salvo que `show_exact_address` sea verdadero.
- `whatsapp_e164`, `dni_encrypted`, `dni_hash` y el email del dueño.
- `last_name` del dueño. La ficha muestra el nombre de pila o "Dueño/a".
- `review_flags`, `rejection_note` y cualquier dato de moderación.
- `edit_baseline` (guarda el pin exacto aprobado).

El teléfono se entrega solo por la llamada de contacto, con sesión iniciada (ver [flujos](flujos.md)).

## Punto público

Cuando el dueño fija el pin, el sistema calcula `public_point` corriendo `exact_point` entre 80 y 250 metros en una dirección al azar, y lo guarda. El mapa dibuja un círculo de 400 metros de radio alrededor del punto público, así que la propiedad siempre queda dentro del círculo pero nunca en el centro.

El punto público no se recalcula en cada visita. Si cambiara cada vez, alguien podría promediar muchas visitas y deducir el punto real. Se conserva si el dueño mueve el pin 100 metros o menos **y** el punto público sigue entre 80 y 250 metros del pin nuevo; si no, se recalcula. La segunda condición evita que varios movimientos chicos seguidos dejen la propiedad fuera del círculo.

## Índices principales

- `listings (locality_id, status, expires_at)` para el catálogo.
- `listings (neighborhood_id, status, expires_at)`.
- `listings (owner_id)`.
- `listings (code)` único.
- GiST sobre `listings.public_point`.
- Trigramas sobre `localities.name` y `neighborhoods.name` con `unaccent` (función inmutable `f_unaccent`), para el buscador de zonas.
- `orders (status, created_at)` para la conciliación.
- `leads (user_id, last_contact_at)` para los límites de contacto y las anomalías.
- `reports (listing_id, status)` y `reports (reporter_id, status)`.
- `saved_searches (frequency, is_active)` para las tareas de alertas y `saved_searches (locality_id)` para contar suscriptores en P-07.

## Datos iniciales

- Provincia Buenos Aires.
- Partidos: Luján, General Rodríguez, Mercedes, Moreno, Pilar, Marcos Paz y Merlo.
- Localidades activas: Luján, Jáuregui, Open Door, General Rodríguez, Mercedes, Moreno, Pilar, Marcos Paz, Merlo, Torres, Pueblo Nuevo, Carlos Keen, Olivera y Cortínez, con su centro tomado de OpenStreetMap.
- Publicaciones gratis: 3 en las ciudades y 0 en las localidades chicas (Jáuregui, Open Door, Torres, Pueblo Nuevo, Carlos Keen, Olivera y Cortínez), que cobran precio de lista (D-155, D-158). Lo fija `founderQuotaLimit` en `src/db/seed-data.ts`; la siembra no pisa lo que admin cambió en P-73.
- Barrios de cada localidad: los carga Lazar (ver decisiones abiertas en [decisiones](../producto/decisiones.md)). Hasta entonces `seedNeighborhoods` queda vacío en `src/db/seed-data.ts`.

### Datos de prueba

`pnpm db:seed:demo` (`src/db/seed-demo.ts`) carga avisos inventados para recorrer el catálogo. Corre solo en local, en vistas previas y en las pruebas de punta a punta; con `VERCEL_ENV=production` se niega a correr. Carga dueños de prueba con teléfono, DNI y apellido falsos, barrios de prueba ("Centro", "Barrio Prueba Norte" y "Barrio Prueba Sur" en cada localidad), una localidad inactiva (General Las Heras) y casos borde: aviso `active` vencido, `expired`, `rented` reciente y viejo, `rejected`, borrado, `paused` y `draft`. Correrlo de nuevo borra y recrea solo lo de prueba.
- Planes `m1`, `m2` y `m3` con sus precios por defecto, y paquetes de 5, 10 y 15 días destacados con precio (D-95).
- Valores de `app_settings`, desde el archivo privado (ver `app_settings`).
