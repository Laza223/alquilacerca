"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { dniKeys } from "@/modules/auth/profile";
import { fail, ok } from "@/modules/auth/guards";
import { adminEmailSet } from "@/modules/auth/session";
import { approveReview, holdListingForReview, rejectListing } from "@/modules/moderation/decisions";
import { adminDeps } from "@/modules/moderation/deps";
import { revealDni } from "@/modules/moderation/identity";
import { REJECTION_REASONS } from "@/modules/moderation/labels";
import { runAdminAction } from "../_lib/guard";

const approveSchema = z.object({
  listingId: z.uuid(),
  expectedReviewStartedAt: z.iso.datetime().nullable(),
  reportsOutcome: z.enum(["dismissed", "upheld"]).optional(),
});

export async function approveCaseAction(input: z.input<typeof approveSchema>) {
  return runAdminAction(approveSchema, input, async (data, admin) => {
    const result = await approveReview(adminDeps(), admin, {
      listingId: data.listingId,
      expectedReviewStartedAt: data.expectedReviewStartedAt
        ? new Date(data.expectedReviewStartedAt)
        : null,
      reportsOutcome: data.reportsOutcome,
    });
    return result.ok ? ok({ status: result.status }) : fail(result.reason, result.message);
  });
}

const rejectSchema = z.object({
  listingId: z.uuid(),
  reason: z.enum(REJECTION_REASONS, { error: "Elegí un motivo." }),
  note: z.string().trim().max(2000).optional(),
  ownerMessage: z.string().trim().max(1000).optional(),
  full: z
    .object({
      suspend: z.boolean(),
      blockPhone: z.boolean(),
      blockDni: z.boolean(),
      rejectOtherListings: z.boolean(),
    })
    .nullable()
    .optional(),
});

export async function rejectCaseAction(input: z.input<typeof rejectSchema>) {
  return runAdminAction(rejectSchema, input, async (data, admin) => {
    const result = await rejectListing(adminDeps(), admin, data);
    return result.ok
      ? ok({ rejectedCodes: result.rejectedCodes, suspended: result.suspended })
      : fail(result.reason, result.message);
  });
}

const holdSchema = z.object({
  listingId: z.uuid(),
  note: z.string().trim().min(1, "Escribí por qué lo mandás a revisión.").max(1000),
});

export async function holdListingAction(input: z.input<typeof holdSchema>) {
  return runAdminAction(holdSchema, input, async (data, admin) => {
    const result = await holdListingForReview(adminDeps(), admin, data);
    return result.ok ? ok(null) : fail(result.reason, result.message);
  });
}

const revealSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("profile"), userId: z.string().min(1).max(200) }),
  z.object({ kind: z.literal("declaration"), declarationId: z.uuid() }),
]);

/** "Ver DNI": descifra y deja registrado quién lo vio. Nunca es un enlace. */
export async function revealDniAction(input: z.input<typeof revealSchema>) {
  return runAdminAction(revealSchema, input, async (data, admin) => {
    const result = await revealDni(
      { db: getDb(), adminEmails: [...adminEmailSet()] },
      admin,
      data,
      dniKeys(),
    );
    if (result.ok) return ok({ dni: result.dni });
    return fail(
      result.reason,
      result.reason === "not_found"
        ? "No hay DNI cargado."
        : "No se pudo leer el DNI. Revisá la clave de cifrado del servidor.",
    );
  });
}
