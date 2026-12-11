import type { Metadata } from "next";
import Link from "next/link";
import { OneTapConfirm } from "@/components/account/one-tap-confirm";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { getSavedSearch } from "@/modules/alerts/saved-searches";
import { peekActionToken } from "@/modules/notifications/action-tokens";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Confirmar",
  robots: { index: false, follow: false },
  // El token va en la dirección: no se manda a otros sitios.
  referrer: "no-referrer",
};

type Props = { params: Promise<{ token: string }> };

/**
 * P-55: enlace de un toque de un email. Abrir la página no cambia nada (algunos servicios de
 * correo abren los enlaces solos): muestra un botón, y la acción corre al tocarlo.
 */
export default async function OneTapPage({ params }: Props) {
  const { token } = await params;
  const db = getDb();
  const info = await peekActionToken(db, token);

  if (!info) {
    return (
      <div className="mx-auto flex w-full max-w-form flex-1 flex-col gap-4 px-4 py-12">
        <h1 className="type-h1 text-text">Este enlace venció o ya se usó</h1>
        <p className="type-body text-text-muted">
          Desde tu cuenta podés hacer lo mismo cuando quieras.
        </p>
        <Button asChild block>
          <Link href="/mi-cuenta">Ir a mi cuenta</Link>
        </Button>
      </div>
    );
  }

  let title = "";
  let detail = "";
  let label = "";
  if (info.action === "unsubscribe_alert") {
    const alert = await getSavedSearch(db, info.entityId);
    title = "¿Te damos de baja de esta alerta?";
    detail = alert ? alert.description.join(" · ") : "";
    label = "Darme de baja";
  } else if (info.action === "rented_yes") {
    title = "¿Ya alquilaste tu propiedad?";
    detail = "Tu publicación deja de recibir contactos y muestra el cartel “Alquilado”.";
    label = "Sí, ya lo alquilé";
  } else {
    title = "¿Tu propiedad sigue disponible?";
    detail = "Tu publicación sigue activa y muestra que lo confirmaste hoy.";
    label = "Sí, sigue disponible";
  }

  return (
    <div className="mx-auto flex w-full max-w-form flex-1 flex-col gap-4 px-4 py-12">
      <OneTapConfirm token={token} title={title} detail={detail} label={label} />
    </div>
  );
}
