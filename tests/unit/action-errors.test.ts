/** Mensaje de una acción que no salió bien: solo se habla de conexión si fue la conexión. */
import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";
import { redirect } from "next/navigation";
import { describe, expect, it } from "vitest";
import { actionErrorMessage, classifyActionError } from "@/lib/action-errors";

const serverThrew = Object.assign(new Error("An error occurred in the Server Components render."), {
  digest: "123456",
});

describe("classifyActionError", () => {
  it("sin conexión según el navegador, es eso", () => {
    expect(classifyActionError(serverThrew, false)).toBe("offline");
  });

  it.each(["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource."])(
    "un pedido que no salió (%s) es la red",
    (message) => {
      expect(classifyActionError(new TypeError(message), true)).toBe("network");
    },
  );

  it("una falla del servidor no es la conexión", () => {
    expect(classifyActionError(serverThrew, true)).toBe("server");
    expect(classifyActionError(new Error("An unexpected response was received"), true)).toBe(
      "server",
    );
    // Aunque el mensaje hable de un pedido que falló: con `digest`, el pedido llegó.
    const inside = Object.assign(new TypeError("fetch failed: failed to fetch"), { digest: "9" });
    expect(classifyActionError(inside, true)).toBe("server");
  });

  it("después de un despliegue pide recargar", () => {
    const stale = new UnrecognizedActionError('Server Action "abc" was not found on the server.');
    expect(classifyActionError(stale, true)).toBe("outdated");
    expect(actionErrorMessage(stale, true)).toContain("Recargala");
  });
});

describe("actionErrorMessage", () => {
  it("deja pasar las redirecciones de Next", () => {
    let thrown: unknown;
    try {
      redirect("/publicar");
    } catch (error) {
      thrown = error;
    }
    expect(() => actionErrorMessage(thrown, true)).toThrow("NEXT_REDIRECT");
  });
});
