"use server";

import { revalidateTag } from "next/cache";
import { z } from "zod";
import { fail, ok } from "@/modules/auth/guards";
import { adminDeps } from "@/modules/moderation/deps";
import { updateSetting } from "@/modules/settings/admin";
import { runAdminAction } from "../_lib/guard";

const updateSchema = z.object({
  key: z.string().min(1).max(100),
  value: z.unknown(),
  expectedUpdatedAt: z.iso.datetime().nullable(),
});

export async function updateSettingAction(input: z.input<typeof updateSchema>) {
  return runAdminAction(updateSchema, input, async (data, admin) => {
    const deps = {
      ...adminDeps(),
      invalidateSettings: () => revalidateTag("settings", { expire: 0 }),
    };
    const result = await updateSetting(deps, admin, {
      key: data.key,
      value: data.value,
      expectedUpdatedAt: data.expectedUpdatedAt ? new Date(data.expectedUpdatedAt) : null,
    });
    if (result.ok) return ok({ key: result.key, updatedAt: result.updatedAt.toISOString() });
    return fail(
      result.reason,
      result.message,
      result.reason === "invalid" || result.reason === "incoherent"
        ? { value: result.message }
        : undefined,
    );
  });
}
