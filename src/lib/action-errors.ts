import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";

/**
 * Por qué no llegó a buen puerto una acción del servidor llamada desde el navegador. Solo
 * "offline" y "network" son problemas de conexión: lo demás no se arregla esperando a que vuelva
 * internet, y decir "sin conexión" deja a la persona esperando algo que no va a pasar.
 */
export type ActionFailure = "offline" | "network" | "outdated" | "server";

/** Cómo llaman Chrome, Safari y Firefox a un pedido que no salió o no volvió. */
const FETCH_FAILURE =
  /failed to fetch|load failed|networkerror|network request failed|connection was lost|appears to be offline/i;

function isOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

export function classifyActionError(error: unknown, online: boolean = isOnline()): ActionFailure {
  if (!online) return "offline";
  // Hubo un despliegue con la pantalla abierta: el servidor ya no conoce esa acción.
  if (unstable_isUnrecognizedActionError(error)) return "outdated";
  // Con `digest`, el pedido llegó y lo que falló fue el servidor, diga lo que diga el mensaje.
  if (error instanceof Error && !("digest" in error) && FETCH_FAILURE.test(error.message)) {
    return "network";
  }
  return "server";
}

const MESSAGES: Record<ActionFailure, string> = {
  offline: "No hay conexión a internet. Probá de nuevo cuando vuelva.",
  network: "Se cortó la conexión. Probá de nuevo.",
  outdated: "Actualizamos el sitio mientras tenías la página abierta. Recargala y probá de nuevo.",
  server: "Algo falló de nuestro lado. Probá de nuevo en un momento.",
};

/**
 * El mensaje para mostrar en el `catch` de una acción. Las redirecciones de Next también llegan
 * ahí: las vuelve a tirar, para que sigan su camino.
 */
export function actionErrorMessage(error: unknown, online?: boolean): string {
  unstable_rethrow(error);
  return MESSAGES[classifyActionError(error, online)];
}
