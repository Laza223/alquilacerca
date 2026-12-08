import {
  invalidateListing,
  invalidateZones,
  type InvalidateListing,
} from "@/modules/listings/cache";
import { notificationDeps, type NotificationDeps } from "@/modules/notifications/deps";

/**
 * Lo que necesitan las acciones de admin: base, emails y la invalidación de la caché del
 * catálogo. Se inyecta porque `revalidateTag` solo funciona dentro de un pedido de Next: las
 * pruebas pasan la suya.
 */
export type AdminDeps = NotificationDeps & {
  invalidate: InvalidateListing;
  invalidateZones: () => void;
};

export function adminDeps(): AdminDeps {
  return { ...notificationDeps(), invalidate: invalidateListing, invalidateZones };
}
