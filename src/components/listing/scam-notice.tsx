import { ShieldAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** Aviso anti-estafa: va en la ficha y antes de abrir WhatsApp (DESIGN.md, "Aviso en franja"). */
export function ScamNotice() {
  return (
    <Alert variant="warning">
      <ShieldAlert aria-hidden />
      <AlertTitle>Cuidate de las estafas</AlertTitle>
      <AlertDescription>
        Nunca transfieras plata para “reservar” ni adelantos sin visitar antes la propiedad y
        verificar quién es el dueño.
      </AlertDescription>
    </Alert>
  );
}
