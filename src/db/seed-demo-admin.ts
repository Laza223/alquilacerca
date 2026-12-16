/**
 * Casos de prueba para el panel de admin (M6): un caso antes de pagar demorado, uno por
 * reportes, una orden cobrada con su declaración y un pedido de arrepentimiento sin responder.
 * Solo local y vistas previas, como `seed-demo.ts`. Correrlo de nuevo borra y recrea lo suyo.
 *
 * El DNI de prueba se cifra con la clave del entorno (si está), para poder probar "Ver DNI" y la
 * exportación. Todos los valores son de prueba.
 */
import { randomUUID } from "node:crypto";
import { eq, like } from "drizzle-orm";
import { encryptText, fingerprint, type SecretKeys } from "@/lib/crypto";
import type { Database } from "./client";
import {
  declarations,
  listingPhotos,
  listings,
  localities,
  orders,
  plans,
  reports,
  user,
  userProfiles,
  withdrawalRequests,
} from "./schema";
import { demoPlanPrices } from "./seed-demo-data";

export const DEMO_ADMIN_PREFIX = "demo-admin-";
const WITHDRAWAL_CODE = "ARR-DEMO01";
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const people = [
  {
    key: "owner-1",
    first: "Elvira",
    last: "Pruebasdemo",
    phone: "+5492323559001",
    dni: "30999001",
  },
  {
    key: "owner-2",
    first: "Ramiro",
    last: "Ejemplovski",
    phone: "+5492323559002",
    dni: "30999002",
  },
  { key: "reporter-1", first: "Ana", last: "Reporta", phone: null, dni: null },
  { key: "reporter-2", first: "Beto", last: "Reporta", phone: null, dni: null },
  { key: "reporter-3", first: "Ceci", last: "Reporta", phone: null, dni: null },
] as const;

const idOf = (key: string) => `${DEMO_ADMIN_PREFIX}${key}`;
const emailOf = (key: string) => `${key}@demo-admin.alquilacerca.test`;

export type DemoAdminReport = { cases: number; orders: number; withdrawals: number };

export async function seedDemoAdmin(
  db: Database,
  keys: SecretKeys | null,
  now: Date = new Date(),
): Promise<DemoAdminReport> {
  return db.transaction(async (tx) => {
    // Borrar lo anterior (órdenes y declaraciones no caen en cascada con el aviso).
    await tx.delete(withdrawalRequests).where(eq(withdrawalRequests.code, WITHDRAWAL_CODE));
    await tx.delete(orders).where(like(orders.userId, `${DEMO_ADMIN_PREFIX}%`));
    await tx.delete(declarations).where(like(declarations.userId, `${DEMO_ADMIN_PREFIX}%`));
    await tx.delete(listings).where(like(listings.ownerId, `${DEMO_ADMIN_PREFIX}%`));
    await tx.delete(user).where(like(user.id, `${DEMO_ADMIN_PREFIX}%`));

    const [lujan] = await tx
      .select({ id: localities.id, center: localities.center })
      .from(localities)
      .where(eq(localities.slug, "lujan"));
    if (!lujan?.center) throw new Error("Primero corré `pnpm db:seed`: falta Luján");
    const [plan] = await tx.select({ id: plans.id }).from(plans).where(eq(plans.code, "m1"));
    if (!plan) throw new Error("Primero corré `pnpm db:seed`: falta el plan m1");

    const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS);
    await tx.insert(user).values(
      people.map((person) => ({
        id: idOf(person.key),
        name: `${person.first} ${person.last}`,
        email: emailOf(person.key),
        emailVerified: true,
        createdAt: thirtyDaysAgo,
      })),
    );
    await tx.insert(userProfiles).values(
      people.map((person) => ({
        userId: idOf(person.key),
        firstName: person.first,
        lastName: person.last,
        whatsappE164: person.phone,
        dniEncrypted: person.dni && keys ? encryptText(person.dni, keys) : null,
        dniHash: person.dni && keys ? fingerprint(person.dni, keys) : null,
      })),
    );

    // Corrido del centro: el centro de la localidad es público (viaja en el inicio), y un punto
    // exacto igual a él haría saltar en falso el control de privacidad.
    const point = { lat: lujan.center.lat + 0.0013, lng: lujan.center.lng + 0.0017 };
    const base = {
      propertyType: "apartment" as const,
      localityId: lujan.id,
      exactPoint: point,
      publicPoint: { lat: point.lat + 0.002, lng: point.lng - 0.001 },
      description: "Aviso de prueba para el panel de admin.",
      priceAmount: 444_444,
      priceCurrency: "ARS" as const,
      rooms: 2,
      bedrooms: 1,
      bathrooms: 1,
      hasGarage: false,
      hasOutdoor: true,
      petsAllowed: true,
      furnished: false,
      guarantees: ["payslip" as const],
    };

    const rows: (typeof listings.$inferInsert)[] = [
      {
        ...base,
        ownerId: idOf("owner-1"),
        title: "Depto 2 ambientes, trato con inmobiliaria",
        status: "pending_review",
        reviewOrigin: "pre_payment",
        reviewStartedAt: new Date(now.getTime() - 30 * HOUR_MS),
        reviewFlags: [{ code: "broker_keywords", detail: { words: ["inmobiliaria"] } }],
      },
      {
        ...base,
        ownerId: idOf("owner-2"),
        title: "Casa con patio cerca de la estación",
        status: "pending_review",
        reviewOrigin: "reports",
        reviewStartedAt: new Date(now.getTime() - 2 * HOUR_MS),
        publishedAt: new Date(now.getTime() - 10 * DAY_MS),
        expiresAt: new Date(now.getTime() + 20 * DAY_MS),
      },
      {
        ...base,
        ownerId: idOf("owner-2"),
        title: "Monoambiente luminoso, pago reciente",
        status: "active",
        publishedAt: new Date(now.getTime() - 3 * DAY_MS),
        expiresAt: new Date(now.getTime() + 27 * DAY_MS),
      },
    ];
    const inserted = await tx
      .insert(listings)
      .values(rows)
      .returning({ id: listings.id, code: listings.code });
    const [prePayment, reported, paid] = inserted;
    if (!prePayment || !reported || !paid) throw new Error("No se cargaron los avisos de admin");

    await tx.insert(listingPhotos).values(
      inserted.map((listing) => ({
        listingId: listing.id,
        storageKey: `demo/admin-${listing.code}`,
        status: "ready" as const,
        position: 0,
        width: 1600,
        height: 1200,
        bytes: 180_000,
      })),
    );

    await tx.insert(reports).values(
      (["reporter-1", "reporter-2", "reporter-3"] as const).map((key, index) => ({
        listingId: reported.id,
        reporterId: idOf(key),
        reason: index === 0 ? ("scam" as const) : ("broker" as const),
        comment: index === 0 ? "Me pidió una seña por transferencia antes de verlo." : null,
        createdAt: new Date(now.getTime() - (3 - index) * HOUR_MS),
      })),
    );

    // Orden cobrada a precio fundador, con su declaración.
    const owner2 = people[1];
    const [declaration] = await tx
      .insert(declarations)
      .values({
        userId: idOf("owner-2"),
        listingId: paid.id,
        textVersion: "demo",
        firstName: owner2.first,
        lastName: owner2.last,
        dniEncrypted: keys ? encryptText(owner2.dni, keys) : "demo-sin-clave",
        acceptedAt: new Date(now.getTime() - 3 * DAY_MS),
      })
      .returning({ id: declarations.id });
    const paidAt = new Date(now.getTime() - 3 * DAY_MS);
    await tx.insert(orders).values({
      userId: idOf("owner-2"),
      listingId: paid.id,
      kind: "publication",
      planId: plan.id,
      localityId: lujan.id,
      listPrice: demoPlanPrices.m1.listPrice,
      amount: demoPlanPrices.m1.founderPrice,
      days: 30,
      isFounder: true,
      status: "paid",
      mpPaymentId: `demo-${randomUUID()}`,
      paidAt,
      checkoutExpiresAt: new Date(paidAt.getTime() + HOUR_MS),
      declarationId: declaration?.id,
      createdAt: new Date(paidAt.getTime() - 10 * 60 * 1000),
    });

    await tx.insert(withdrawalRequests).values({
      code: WITHDRAWAL_CODE,
      fullName: `${owner2.first} ${owner2.last}`,
      email: emailOf("owner-2"),
      referenceText: `Aviso ${paid.code}`,
      comment: "Me arrepentí, ya lo alquilé por otro lado.",
      createdAt: new Date(now.getTime() - DAY_MS),
    });

    return { cases: 2, orders: 1, withdrawals: 1 };
  });
}
