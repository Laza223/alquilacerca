import type { Metadata } from "next";
import type * as React from "react";

export const metadata: Metadata = {
  title: { default: "Mi cuenta", template: "%s · Mi cuenta · AlquilaCerca" },
  robots: { index: false, follow: false },
};

/** Mi cuenta (P-40 a P-43). Cada página pide sesión por su cuenta (`requireUser`). */
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-form flex-1 flex-col gap-6 px-4 py-8">{children}</div>
  );
}
