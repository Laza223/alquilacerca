"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { confirmOneTapAction, type OneTapResult } from "@/app/a/[token]/actions";
import { Button } from "@/components/ui/button";

/** El botón que ejecuta la acción del email y, después, el resultado (P-55). */
export function OneTapConfirm({
  token,
  title,
  detail,
  label,
}: {
  token: string;
  title: string;
  detail: string;
  label: string;
}) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<OneTapResult | null>(null);

  if (result) {
    return (
      <div className="flex flex-col gap-4" role="status">
        <h1 className="flex items-center gap-2 type-h1 text-text" data-testid="one-tap-result">
          {result.ok ? <CheckCircle2 className="size-7 shrink-0 text-primary" aria-hidden /> : null}
          {result.message}
        </h1>
        <Button asChild variant="secondary" block>
          <Link href={result.ok ? "/" : "/mi-cuenta"}>
            {result.ok ? "Ir a AlquilaCerca" : "Ir a mi cuenta"}
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <h1 className="type-h1 text-text">{title}</h1>
      {detail ? <p className="type-body text-text-muted">{detail}</p> : null}
      <Button
        block
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setResult(await confirmOneTapAction(token));
        }}
      >
        {pending ? "Un momento…" : label}
      </Button>
    </>
  );
}
