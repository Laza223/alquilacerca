"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { fail, ok } from "@/modules/auth/guards";
import { adminEmailSet } from "@/modules/auth/session";
import {
  removePlanPrice,
  setFeaturedPack,
  setPlanFeaturedDays,
  setPlanPrice,
} from "@/modules/payments/prices-admin";
import { runAdminAction } from "../_lib/guard";

function pricesDeps() {
  return { db: getDb(), adminEmails: [...adminEmailSet()] };
}

const amount = z.number().int("Es un número entero.").positive("Tiene que ser mayor a cero.");

const priceSchema = z
  .object({
    planId: z.uuid(),
    localityId: z.uuid().nullable(),
    listPrice: amount,
    founderPrice: amount,
  })
  .refine((data) => data.founderPrice <= data.listPrice, {
    path: ["founderPrice"],
    message: "El precio fundador no puede superar al de lista.",
  });

export async function setPlanPriceAction(input: z.input<typeof priceSchema>) {
  return runAdminAction(priceSchema, input, async (data, admin) => {
    const result = await setPlanPrice(pricesDeps(), admin, data);
    return result.ok ? ok(null) : fail(result.reason, result.message);
  });
}

const removeSchema = z.object({ planId: z.uuid(), localityId: z.uuid() });

export async function removePlanPriceAction(input: z.input<typeof removeSchema>) {
  return runAdminAction(removeSchema, input, async (data, admin) => {
    const result = await removePlanPrice(pricesDeps(), admin, data);
    return result.ok ? ok(null) : fail(result.reason, result.message);
  });
}

const featuredDaysSchema = z.object({
  planId: z.uuid(),
  includedFeaturedDays: z.number().int().min(0, "No puede ser negativo.").nullable(),
});

export async function setPlanFeaturedDaysAction(input: z.input<typeof featuredDaysSchema>) {
  return runAdminAction(featuredDaysSchema, input, async (data, admin) => {
    const result = await setPlanFeaturedDays(pricesDeps(), admin, data);
    return result.ok ? ok(null) : fail(result.reason, result.message);
  });
}

const packSchema = z.object({
  packId: z.uuid(),
  days: amount,
  price: amount.nullable(),
  isActive: z.boolean(),
});

export async function setFeaturedPackAction(input: z.input<typeof packSchema>) {
  return runAdminAction(packSchema, input, async (data, admin) => {
    const result = await setFeaturedPack(pricesDeps(), admin, data);
    return result.ok ? ok(null) : fail(result.reason, result.message);
  });
}
