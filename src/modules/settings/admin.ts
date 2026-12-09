/**
 * Configuración desde admin (P-79; docs/plan/m6-admin.md, tarea 14). Cada cambio se valida con
 * el esquema de la clave, se contrasta con los demás valores, se guarda con quién lo hizo y deja
 * su entrada en `audit_log` con el valor de antes y el de después. Los módulos leen `app_settings`
 * en cada uso (`getSetting`): el cambio rige desde la próxima lectura, sin reiniciar nada.
 */
import { eq } from "drizzle-orm";
import type { Database, Executor } from "@/db/client";
import { appSettings, user } from "@/db/schema";
import { recordAudit } from "@/modules/audit/log";
import { assertAdminActor, type AdminActor } from "@/modules/auth/guards";
import {
  checkCoherence,
  controlForKey,
  formatSettingValue,
  SETTING_GROUPS,
  settingMeta,
  validateSettingValue,
  type SettingGroupId,
  type SettingsValues,
  type SettingUnit,
} from "./admin-meta";
import {
  isSettingKey,
  parseSettingValue,
  settingDefinitions,
  settingKeys,
  type SettingKey,
} from "./definitions";
import type { SettingControl } from "./schema-introspect";

export type SettingItem = {
  key: SettingKey;
  label: string;
  description: string;
  control: SettingControl;
  unit: SettingUnit;
  /** Hay una fila en `app_settings`. Una clave sin fila se puede crear. */
  loaded: boolean;
  /** Lo guardado no pasa el esquema (alguien lo tocó por fuera). Se muestra tal cual. */
  invalid: boolean;
  value: unknown;
  /** El valor como se lee ("5 MB"), o null si no está cargada. */
  display: string | null;
  updatedAt: Date | null;
  /** Email de quien la cambió, o "la carga inicial" si vino del archivo de carga. */
  updatedBy: string | null;
};

export type SettingGroup = {
  id: SettingGroupId;
  title: string;
  description: string;
  items: SettingItem[];
};

const SEED_ACTOR = "seed";

type StoredRow = {
  key: string;
  value: unknown;
  updatedAt: Date;
  updatedBy: string | null;
  updatedByEmail: string | null;
};

async function readRows(db: Executor): Promise<StoredRow[]> {
  return db
    .select({
      key: appSettings.key,
      value: appSettings.value,
      updatedAt: appSettings.updatedAt,
      updatedBy: appSettings.updatedBy,
      updatedByEmail: user.email,
    })
    .from(appSettings)
    .leftJoin(user, eq(user.id, appSettings.updatedBy));
}

function whoChanged(row: StoredRow): string | null {
  if (row.updatedByEmail) return row.updatedByEmail;
  if (row.updatedBy === SEED_ACTOR) return "la carga inicial";
  return row.updatedBy;
}

function buildItem(key: SettingKey, row: StoredRow | undefined): SettingItem {
  const meta = settingMeta(key);
  const base = {
    key,
    label: meta.label,
    description: meta.help ?? settingDefinitions[key].description,
    control: controlForKey(key),
    unit: meta.unit,
  };
  if (!row) {
    return {
      ...base,
      loaded: false,
      invalid: false,
      value: null,
      display: null,
      updatedAt: null,
      updatedBy: null,
    };
  }
  const parsed = settingDefinitions[key].schema.safeParse(row.value);
  return {
    ...base,
    loaded: true,
    invalid: !parsed.success,
    value: row.value,
    display: formatSettingValue(meta.unit, parsed.success ? parsed.data : row.value),
    updatedAt: row.updatedAt,
    updatedBy: whoChanged(row),
  };
}

/** Todas las claves definidas, agrupadas por tema, con su valor actual (o "sin cargar"). */
export async function listSettings(db: Executor): Promise<SettingGroup[]> {
  const rows = new Map((await readRows(db)).map((row) => [row.key, row]));
  const groups: SettingGroup[] = SETTING_GROUPS.map((group) => ({ ...group, items: [] }));
  for (const key of settingKeys) {
    const item = buildItem(key, rows.get(key));
    groups.find((group) => group.id === settingMeta(key).group)?.items.push(item);
  }
  return groups.filter((group) => group.items.length > 0);
}

// --- Cambiar ----------------------------------------------------------------------------------

export type UpdateSettingDeps = {
  db: Database;
  adminEmails: readonly string[];
  /** Invalida lo que se guardó leyendo configuración (por ejemplo el mínimo para indexar). */
  invalidateSettings?: () => void;
};

export type UpdateSettingInput = {
  key: string;
  value: unknown;
  /** `updated_at` que admin vio al abrir la clave; null si estaba sin cargar. */
  expectedUpdatedAt: Date | null;
};

export type UpdateSettingFailureReason =
  "unknown_key" | "invalid" | "incoherent" | "conflict" | "unchanged";

export type UpdateSettingResult =
  | { ok: true; key: SettingKey; before: unknown; after: unknown; updatedAt: Date }
  | { ok: false; reason: UpdateSettingFailureReason; message: string };

function failure(reason: UpdateSettingFailureReason, message: string): UpdateSettingResult {
  return { ok: false, reason, message };
}

const CONFLICT_MESSAGE =
  "Otro admin cambió esta configuración mientras la mirabas. Volvé a abrirla para ver el valor actual.";

function assignValue<K extends SettingKey>(target: SettingsValues, key: K, value: unknown) {
  Object.assign(target, { [key]: parseSettingValue(key, value) });
}

/** Valores válidos de todas las claves cargadas, con `key` reemplazada por el valor nuevo. */
function valuesWith(rows: readonly StoredRow[], key: SettingKey, value: unknown): SettingsValues {
  const values: SettingsValues = {};
  for (const row of rows) {
    if (!isSettingKey(row.key) || row.key === key) continue;
    if (settingDefinitions[row.key].schema.safeParse(row.value).success) {
      assignValue(values, row.key, row.value);
    }
  }
  assignValue(values, key, value);
  return values;
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export async function updateSetting(
  deps: UpdateSettingDeps,
  actor: AdminActor,
  input: UpdateSettingInput,
): Promise<UpdateSettingResult> {
  const result = await deps.db.transaction(async (tx): Promise<UpdateSettingResult> => {
    await assertAdminActor(tx, actor, deps.adminEmails);

    const key = input.key;
    if (!isSettingKey(key)) return failure("unknown_key", "Esa configuración no existe.");

    const checked = validateSettingValue(key, input.value);
    if (!checked.ok) return failure("invalid", checked.message);
    const value = checked.value;

    const [current] = await tx
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, key))
      .for("update");

    if (current) {
      if (
        !input.expectedUpdatedAt ||
        current.updatedAt.getTime() !== input.expectedUpdatedAt.getTime()
      ) {
        return failure("conflict", CONFLICT_MESSAGE);
      }
    } else if (input.expectedUpdatedAt) {
      return failure("conflict", CONFLICT_MESSAGE);
    }

    const rows = await readRows(tx);
    const incoherent = checkCoherence(key, valuesWith(rows, key, value));
    if (incoherent.length > 0) return failure("incoherent", incoherent.join(" "));

    const before = current ? current.value : null;
    if (current && sameValue(settingDefinitions[key].schema.safeParse(before).data, value)) {
      return failure("unchanged", "El valor es el mismo que ya tenía: no hay nada para guardar.");
    }

    // Siempre más nueva que la anterior, así un cambio seguido de otro no se confunde.
    const now = new Date();
    const updatedAt =
      current && now.getTime() <= current.updatedAt.getTime()
        ? new Date(current.updatedAt.getTime() + 1)
        : now;

    if (current) {
      await tx
        .update(appSettings)
        .set({ value, updatedBy: actor.id, updatedAt })
        .where(eq(appSettings.key, key));
    } else {
      const inserted = await tx
        .insert(appSettings)
        .values({ key, value, updatedBy: actor.id, updatedAt })
        .onConflictDoNothing()
        .returning({ key: appSettings.key });
      if (inserted.length === 0) return failure("conflict", CONFLICT_MESSAGE);
    }

    await recordAudit(tx, {
      actorId: actor.id,
      action: "setting_updated",
      entityType: "app_setting",
      entityId: key,
      data: { key, before, after: value },
    });
    return { ok: true, key, before, after: value, updatedAt };
  });

  if (result.ok) {
    try {
      deps.invalidateSettings?.();
    } catch (error) {
      console.error("[admin] no se pudo invalidar la caché de configuración", error);
    }
  }
  return result;
}
