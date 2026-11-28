import { Logo } from "@/components/brand/logo";
import { getActiveLocalities } from "@/components/layout/active-localities";

/** Home provisoria de M0: la marca. La home completa llega en M1. */
export default async function HomePage() {
  const localities = await getActiveLocalities();
  const names = localities.map((l) => l.name);
  const list =
    names.length > 1 ? `${names.slice(0, -1).join(", ")} y ${names.at(-1)}` : (names[0] ?? "");

  return (
    <section className="mx-auto flex w-full max-w-form flex-1 flex-col items-center justify-center gap-6 px-4 py-12 text-center">
      <Logo variant="vertical" size="md" />
      <h1 className="type-display text-balance text-text">
        Alquileres de dueño directo, sin comisión
      </h1>
      <p className="type-body text-pretty text-text-muted">
        Estamos preparando el sitio.
        {list ? ` Muy pronto vas a poder buscar alquileres en ${list}.` : ""}
      </p>
    </section>
  );
}
