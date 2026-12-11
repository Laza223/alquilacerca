"use server";

/**
 * Confirmación de un enlace de un toque (P-55). Recién acá se consume el token: abrir el
 * enlace no hace nada. No pide sesión: lo autoriza el token, que sirve una sola vez.
 */
import { getDb } from "@/db/client";
import { unsubscribeSavedSearch } from "@/modules/alerts/saved-searches";
import { applyCheckinAnswer } from "@/modules/listings/checkin";
import { consumeActionToken } from "@/modules/notifications/action-tokens";

export type OneTapResult = { ok: true; message: string } | { ok: false; message: string };

const EXPIRED = "Este enlace venció o ya se usó.";

export async function confirmOneTapAction(token: unknown): Promise<OneTapResult> {
  if (typeof token !== "string") return { ok: false, message: EXPIRED };
  const db = getDb();
  const consumed = await consumeActionToken(db, token);
  if (!consumed) return { ok: false, message: EXPIRED };
  switch (consumed.action) {
    case "unsubscribe_alert":
      await unsubscribeSavedSearch(db, consumed.entityId);
      return { ok: true, message: "Te diste de baja de esta alerta." };
    case "rented_yes": {
      const result = await applyCheckinAnswer(db, consumed.entityId, "rented");
      return result.ok
        ? { ok: true, message: "Listo, marcamos tu publicación como alquilada." }
        : {
            ok: false,
            message: "Tu publicación ya no está activa, así que no hizo falta marcarla.",
          };
    }
    case "rented_no": {
      const result = await applyCheckinAnswer(db, consumed.entityId, "available");
      return result.ok
        ? { ok: true, message: "Gracias, tu publicación sigue activa." }
        : { ok: false, message: "Tu publicación ya no está activa." };
    }
  }
}
