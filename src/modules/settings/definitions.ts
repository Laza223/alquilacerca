import { z } from "zod";

/**
 * Claves de `app_settings`. Cada una tiene su esquema y su explicación.
 * Los valores no viven en el repositorio: se cargan desde un archivo privado
 * (`pnpm db:seed`) y, desde M6, desde admin.
 */
const positiveInt = z.number().int().positive();
const nonNegativeInt = z.number().int().nonnegative();
const rateWindow = z.object({ max: positiveInt, windowMinutes: positiveInt });

export const settingDefinitions = {
  max_active_listings_per_owner: {
    schema: positiveInt,
    description:
      "Avisos activos de una cuenta o teléfono antes de que el siguiente vaya a revisión.",
  },
  broker_keywords: {
    schema: z.array(z.string().trim().min(1)).min(1),
    description: "Palabras que mandan un aviso a revisión por parecer de inmobiliaria.",
  },
  price_outlier_ratio: {
    schema: z.number().gt(0).lt(1),
    description: "Qué tan abajo de la mediana de la zona se considera sospechoso un precio.",
  },
  price_outlier_min_sample: {
    schema: positiveInt,
    description: "Cuántos avisos parecidos hacen falta para comparar el precio.",
  },
  report_hide_threshold: {
    schema: z.number().positive(),
    description: "Peso de reportes que oculta un aviso y lo manda a revisión.",
  },
  report_new_account_days: {
    schema: nonNegativeInt,
    description: "Antigüedad de la cuenta a partir de la cual un reporte pesa completo.",
  },
  report_scam_weight: {
    schema: z.number().min(1),
    description: "Cuánto pesa un reporte por «parece una estafa» frente a uno común (que pesa 1).",
  },
  report_new_account_weight: {
    schema: z.number().gt(0).max(1),
    description:
      "Cuánto pesa el reporte de una cuenta más nueva que report_new_account_days (entre 0 y 1).",
  },
  report_dismissed_limit: {
    schema: positiveInt,
    description:
      "Reportes descartados a partir de los cuales una cuenta deja de contar para el umbral.",
  },
  contact_limit_hour: {
    schema: positiveInt,
    description: "Contactos por persona por hora.",
  },
  contact_limit_day: {
    schema: positiveInt,
    description: "Contactos por persona por día.",
  },
  contact_anomaly_threshold: {
    schema: positiveInt,
    description:
      "Avisos distintos contactados en 24 horas que marcan una cuenta para admin (queda en audit_log).",
  },
  otp_limit_email: {
    schema: rateWindow,
    description: "Pedidos de código de acceso por email: máximo por ventana de minutos.",
  },
  otp_limit_device: {
    schema: rateWindow,
    description: "Pedidos de código de acceso por dispositivo: máximo por ventana de minutos.",
  },
  login_limit_ip: {
    schema: rateWindow,
    description:
      "Intentos de ingreso por IP (probar un código o abrir Google): máximo por ventana de minutos.",
  },
  max_photos_per_listing: {
    schema: positiveInt,
    description: "Fotos por aviso.",
  },
  max_drafts_per_device_day: {
    schema: positiveInt,
    description: "Borradores por dispositivo por día.",
  },
  min_listings_to_index: {
    schema: positiveInt,
    description: "Avisos mínimos para que una página de zona se indexe.",
  },
  max_photo_bytes: {
    schema: positiveInt,
    description: "Tamaño máximo, en bytes, de una foto ya comprimida en el celular.",
  },
  max_original_photo_bytes: {
    schema: positiveInt,
    description:
      "Tamaño máximo, en bytes, de una foto original (plan B, cuando el celular no la pudo comprimir).",
  },
  draft_retention_days: {
    schema: positiveInt,
    description: "Días sin actividad después de los cuales un borrador se borra con sus fotos.",
  },
  draft_reminder_hours: {
    schema: z.array(positiveInt).min(1),
    description:
      "Horas sin actividad a las que se manda cada recordatorio de borrador (solo si tiene dueño).",
  },
  pending_photo_ttl_hours: {
    schema: positiveInt,
    description: "Horas después de las cuales se borra una foto cuya subida nunca se confirmó.",
  },
  max_saved_searches_per_user: {
    schema: positiveInt,
    description: "Búsquedas guardadas (alertas) por cuenta.",
  },
  action_token_days: {
    schema: positiveInt,
    description:
      "Días que vale un enlace de un toque de un email (baja de una alerta, consulta de alquiler).",
  },
  review_target_hours: {
    schema: positiveInt,
    description: "Plazo de respuesta de una revisión que se le muestra al dueño.",
  },
  founder_checkout_minutes: {
    schema: positiveInt,
    description:
      "Minutos que dura una reserva de cupo fundador al ir a pagar, y el link de pago de Mercado Pago.",
  },
  founder_review_hold_days: {
    schema: positiveInt,
    description:
      "Días que se guarda un cupo fundador mientras el aviso está en revisión antes de pagar (tope).",
  },
  founder_post_approval_hours: {
    schema: positiveInt,
    description:
      "Horas que sigue guardado el cupo fundador después de que admin aprueba la revisión.",
  },
  withdrawal_limit_ip: {
    schema: rateWindow,
    description: "Pedidos de arrepentimiento por dispositivo en la ventana.",
  },
  withdrawal_limit_email: {
    schema: rateWindow,
    description: "Pedidos de arrepentimiento por email en la ventana.",
  },
  rented_checkin_days: {
    schema: positiveInt,
    description:
      'Cada cuántos días se le pregunta al dueño de un aviso publicado si ya lo alquiló. También es lo que dura en la ficha el cartel "Disponible, confirmado el…".',
  },
  expiry_reminder_days: {
    schema: positiveInt,
    description: "Cuántos días antes de vencer sale el recordatorio para renovar.",
  },
  edit_pin_review_meters: {
    schema: positiveInt,
    description:
      "Metros que puede moverse el pin de un aviso publicado, desde donde estaba al aprobarse, antes de que la edición pida una nueva revisión.",
  },
} as const;

export type SettingKey = keyof typeof settingDefinitions;

export type SettingValue<K extends SettingKey> = z.infer<(typeof settingDefinitions)[K]["schema"]>;

export const settingKeys = Object.keys(settingDefinitions) as SettingKey[];

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(settingDefinitions, key);
}

export function parseSettingValue<K extends SettingKey>(key: K, value: unknown): SettingValue<K> {
  const result = settingDefinitions[key].schema.safeParse(value);
  if (!result.success) {
    throw new Error(`Valor inválido para la configuración "${key}": ${result.error.message}`);
  }
  return result.data as SettingValue<K>;
}
