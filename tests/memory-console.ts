/**
 * Cambia la consola por una de verdad que escribe a memoria y arranca el servidor encima
 * (`register()`), para leer lo que quedaría en los registros.
 */
import { Console } from "node:console";
import { Writable } from "node:stream";
import { vi } from "vitest";

const METHODS = ["debug", "error", "info", "log", "warn"] as const;

export function memoryConsole() {
  let output = "";
  const sink = new Writable({
    write(chunk, _encoding, done) {
      output += String(chunk);
      done();
    },
  });
  const memory = new Console({ stdout: sink, stderr: sink });
  const originals = { ...console };

  return {
    async register(nodeEnv: "production" | "development") {
      for (const method of METHODS) console[method] = memory[method].bind(memory);
      vi.stubEnv("NODE_ENV", nodeEnv);
      vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
      const { register } = await import("@/instrumentation");
      await register();
    },
    text: () => output,
    clear() {
      output = "";
    },
    restore() {
      for (const method of METHODS) console[method] = originals[method];
      vi.unstubAllEnvs();
    },
  };
}
