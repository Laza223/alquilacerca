import "server-only";
import { getDb } from "@/db/client";
import { serverEnv } from "@/lib/env";
import { createTurnstileVerifier } from "@/lib/turnstile";
import { getStorage } from "@/modules/media/storage";
import type { UploadDeps } from "@/modules/media/uploads";

export function uploadDeps(): UploadDeps {
  return {
    db: getDb(),
    storage: getStorage(),
    verifyTurnstile: createTurnstileVerifier(serverEnv().TURNSTILE_SECRET_KEY),
  };
}
