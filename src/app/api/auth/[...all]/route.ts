import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/modules/auth/auth";

// La instancia se crea en el primer pedido, no al compilar.
export async function GET(request: Request) {
  return toNextJsHandler(getAuth()).GET(request);
}

export async function POST(request: Request) {
  return toNextJsHandler(getAuth()).POST(request);
}
