import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Búsqueda por código: lleva directo a la ficha (lo resuelve `/buscar?codigo=`). */
export function CodeSearch({ defaultValue }: { defaultValue?: string }) {
  return (
    <form action="/buscar" method="get" className="flex flex-col gap-2" role="search">
      <label htmlFor="codigo-propiedad" className="type-small font-medium text-text">
        Número de propiedad
      </label>
      <div className="flex gap-2">
        <Input
          id="codigo-propiedad"
          name="codigo"
          inputMode="numeric"
          autoComplete="off"
          placeholder="Por ejemplo, 1042"
          defaultValue={defaultValue}
          className="tabular-nums"
        />
        <Button type="submit" variant="secondary" size="lg" className="shrink-0">
          Ir a la propiedad
        </Button>
      </div>
    </form>
  );
}
