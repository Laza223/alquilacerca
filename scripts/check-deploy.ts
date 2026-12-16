/**
 * Freno de despliegue (ver README, "Desplegar"). Corre antes de compilar, solo en producción de
 * Vercel: en local y en las vistas previas la base puede estar atrás a propósito. Solo lee.
 */
import "./load-env";
import { createDb } from "../src/db/client";
import { describeDeployGaps, findDeployGaps } from "../src/db/deploy-check";

if (process.env.VERCEL_ENV === "production") {
  // La misma conexión que usa el sitio: la directa de Supabase puede no responder desde Vercel.
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL");
  const db = createDb(url);
  const message = describeDeployGaps(await findDeployGaps(db));
  await db.$client.end();
  if (message) {
    console.error(message);
    process.exit(1);
  }
  console.log("Base al día: migraciones y configuración.");
}
