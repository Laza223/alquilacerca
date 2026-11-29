import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export function BackToAccount() {
  return (
    <Link
      href="/mi-cuenta"
      className="-ml-2 inline-flex min-h-11 items-center gap-1 self-start rounded-lg px-2 text-primary"
    >
      <ArrowLeft className="size-5" aria-hidden="true" />
      Mi cuenta
    </Link>
  );
}
