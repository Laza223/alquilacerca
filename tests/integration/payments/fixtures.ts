/**
 * Ayudas para las pruebas de pagos (M3). Precios y configuración son **de prueba**: los reales
 * los define Lazar y no viven en el repo. Mercado Pago es el simulado, en memoria.
 */
import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "@/db/client";
import { featuredPacks, listings, localities, orders, planPrices, plans } from "@/db/schema";
import type { PaymentDeps } from "@/modules/payments/deps";
import {
  createFakeProvider,
  memoryFakeStore,
  type FakeProvider,
} from "@/modules/payments/provider-fake";
import type { SettingKey } from "@/modules/settings/definitions";
import { clearEmails, emailDeps, readEmails } from "../interaction-fixtures";
import {
  addReadyPhoto,
  insertListing,
  PUBLISH_TEST_SETTINGS,
  resetPublishData,
  setSettings,
  type TestLocality,
} from "../publish-fixtures";

export const PAYMENT_TEST_SETTINGS = {
  ...PUBLISH_TEST_SETTINGS,
  withdrawal_limit_ip: { max: 5, windowMinutes: 60 },
  withdrawal_limit_email: { max: 2, windowMinutes: 1440 },
} satisfies Partial<Record<SettingKey, unknown>>;

/** Precios de prueba (números repetidos para que se note que no son reales). */
export const TEST_PRICES = {
  m1: { listPrice: 11_111, founderPrice: 1_111 },
  m2: { listPrice: 22_222, founderPrice: 2_222 },
  m3: { listPrice: 33_333, founderPrice: 3_333 },
} as const;

export const MINUTE = 60 * 1000;
export const DAY = 24 * 60 * MINUTE;

export async function resetPaymentData(db: Database, options: { founderLimit?: number } = {}) {
  await resetPublishData(db);
  await setSettings(db, PAYMENT_TEST_SETTINGS);
  await db.update(localities).set({ founderQuotaLimit: options.founderLimit ?? 20 });
  await db.update(plans).set({ includedFeaturedDays: 0, isActive: true });
  await db.update(featuredPacks).set({ price: null, isActive: true });
}

export async function planId(db: Database, code: "m1" | "m2" | "m3"): Promise<string> {
  const [row] = await db.select({ id: plans.id }).from(plans).where(eq(plans.code, code));
  if (!row) throw new Error(`Falta el plan ${code}`);
  return row.id;
}

/** Carga precios para una localidad (o el precio por defecto con `null`). */
export async function setPrices(
  db: Database,
  localityId: string | null,
  prices: Partial<
    Record<"m1" | "m2" | "m3", { listPrice: number; founderPrice: number }>
  > = TEST_PRICES,
) {
  for (const code of ["m1", "m2", "m3"] as const) {
    const price = prices[code];
    if (!price) continue;
    const id = await planId(db, code);
    await db
      .delete(planPrices)
      .where(
        and(
          eq(planPrices.planId, id),
          localityId === null
            ? isNull(planPrices.localityId)
            : eq(planPrices.localityId, localityId),
        ),
      );
    await db.insert(planPrices).values({ planId: id, localityId, ...price });
  }
}

export type TestPayments = {
  deps: PaymentDeps;
  fake: FakeProvider;
  invalidated: number[];
  emailDir: string;
  emails: () => ReturnType<typeof readEmails>;
};

export async function paymentTestDeps(db: Database, name: string): Promise<TestPayments> {
  const emailDir = `.tmp/test-emails-${name}`;
  await clearEmails(emailDir);
  const fake = createFakeProvider({
    store: memoryFakeStore(),
    secret: "fake-mercadopago:solo-para-pruebas",
    siteUrl: "http://localhost:3000",
  });
  const invalidated: number[] = [];
  return {
    deps: {
      ...emailDeps(db, emailDir),
      provider: fake,
      invalidate: (code) => invalidated.push(code),
    },
    fake,
    invalidated,
    emailDir,
    emails: () => readEmails(emailDir),
  };
}

/** Un aviso completo, listo para pagar. */
export async function pendingPaymentListing(db: Database, locality: TestLocality, ownerId: string) {
  const listing = await insertListing(db, locality, { status: "pending_payment", ownerId });
  await addReadyPhoto(db, listing.id);
  return listing;
}

export async function getListing(db: Database, id: string) {
  const [row] = await db.select().from(listings).where(eq(listings.id, id));
  if (!row) throw new Error("Falta el aviso");
  return row;
}

export async function getOrder(db: Database, id: string) {
  const [row] = await db.select().from(orders).where(eq(orders.id, id));
  if (!row) throw new Error("Falta la orden");
  return row;
}

/** Id de la orden de Mercado Pago (simulada) de una orden nuestra. */
export async function mpOrderOf(db: Database, orderId: string): Promise<string> {
  const order = await getOrder(db, orderId);
  if (!order.mpOrderId) throw new Error("La orden no tiene link de pago");
  return order.mpOrderId;
}
