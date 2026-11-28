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
    schema: z.array(z.string().min(1)),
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
    description: "Contactos en poco tiempo que marcan una cuenta para admin.",
  },
  otp_limit_email: {
    schema: rateWindow,
    description: "Pedidos de código de acceso por email: máximo por ventana de minutos.",
  },
  otp_limit_device: {
    schema: rateWindow,
    description: "Pedidos de código de acceso por dispositivo: máximo por ventana de minutos.",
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
