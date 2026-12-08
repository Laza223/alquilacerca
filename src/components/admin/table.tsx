import { cn } from "cn";
import type * as React from "react";

/**
 * Tabla del panel. Pensada para escritorio: en celular se desliza de costado dentro de su caja,
 * sin desbordar la página.
 */
export function AdminTable({
  caption,
  children,
  className,
}: {
  caption: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("relative overflow-x-auto rounded-xl border border-border", className)}>
      <table className="w-full min-w-max border-collapse text-left type-small">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export function Th({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "border-b border-border bg-surface px-3 py-2 font-semibold whitespace-nowrap text-text",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      className={cn("border-b border-border px-3 py-2 align-top text-text", className)}
      {...props}
    />
  );
}

export function Tr({ className, ...props }: React.ComponentProps<"tr">) {
  return <tr className={cn("hover:bg-surface last:[&>td]:border-b-0", className)} {...props} />;
}
