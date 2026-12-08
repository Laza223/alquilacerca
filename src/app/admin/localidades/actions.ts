"use server";

import { z } from "zod";
import { fail, ok } from "@/modules/auth/guards";
import {
  createLocality,
  createLocalityInput,
  createNeighborhood,
  createNeighborhoodInput,
  localityStatusInput,
  setLocalityStatus,
  updateLocality,
  updateLocalityInput,
  updateNeighborhood,
  updateNeighborhoodInput,
} from "@/modules/geo/admin";
import {
  importNeighborhoods,
  importNeighborhoodsInput,
  previewNeighborhoodImport,
  type PreviewLocality,
} from "@/modules/geo/osm-import";
import { adminDeps } from "@/modules/moderation/deps";
import { getDb } from "@/db/client";
import { runAdminAction } from "../_lib/guard";

export async function createLocalityAction(input: z.input<typeof createLocalityInput>) {
  return runAdminAction(createLocalityInput, input, async (data, admin) => {
    const result = await createLocality(adminDeps(), admin, data);
    return result.ok
      ? ok({ id: result.id, slug: result.slug })
      : fail(result.reason, result.message, result.fieldErrors);
  });
}

export async function updateLocalityAction(input: z.input<typeof updateLocalityInput>) {
  return runAdminAction(updateLocalityInput, input, async (data, admin) => {
    const result = await updateLocality(adminDeps(), admin, data);
    return result.ok
      ? ok({ changed: result.changed })
      : fail(result.reason, result.message, result.fieldErrors);
  });
}

export async function setLocalityStatusAction(input: z.input<typeof localityStatusInput>) {
  return runAdminAction(localityStatusInput, input, async (data, admin) => {
    const result = await setLocalityStatus(adminDeps(), admin, data);
    return result.ok
      ? ok({ status: result.status })
      : fail(result.reason, result.message, result.fieldErrors);
  });
}

export async function createNeighborhoodAction(input: z.input<typeof createNeighborhoodInput>) {
  return runAdminAction(createNeighborhoodInput, input, async (data, admin) => {
    const result = await createNeighborhood(adminDeps(), admin, data);
    return result.ok
      ? ok({ id: result.id, slug: result.slug })
      : fail(result.reason, result.message, result.fieldErrors);
  });
}

export async function updateNeighborhoodAction(input: z.input<typeof updateNeighborhoodInput>) {
  return runAdminAction(updateNeighborhoodInput, input, async (data, admin) => {
    const result = await updateNeighborhood(adminDeps(), admin, data);
    return result.ok
      ? ok({ changed: result.changed })
      : fail(result.reason, result.message, result.fieldErrors);
  });
}

const previewSchema = z.object({ file: z.unknown() });

/** Vista previa del archivo de barrios: no escribe nada. */
export async function previewNeighborhoodImportAction(input: z.input<typeof previewSchema>) {
  return runAdminAction(previewSchema, input, async (data) => {
    const preview = await previewNeighborhoodImport(getDb(), data.file);
    if (!preview.ok) return fail("invalid", preview.message);
    const localities: PreviewLocality[] = preview.localities;
    return ok({ attribution: preview.attribution, localities });
  });
}

export async function importNeighborhoodsAction(input: z.input<typeof importNeighborhoodsInput>) {
  return runAdminAction(importNeighborhoodsInput, input, async (data, admin) => {
    const result = await importNeighborhoods(adminDeps(), admin, data);
    return result.ok
      ? ok({ created: result.created, skipped: result.skipped })
      : fail(result.reason, result.message);
  });
}
