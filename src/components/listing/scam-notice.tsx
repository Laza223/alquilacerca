import { ShieldAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** Aviso anti-estafa: va en la ficha y antes de abrir WhatsApp (DESIGN.md, "Aviso en franja"). */
export function ScamNotice() {
  return (
    <Alert variant="warning">
      <ShieldAlert aria-hidden />
      <AlertTitle>Cuidate de las estafas</AlertTitle>
      <AlertDescription>
        No transfieras señas ni adelantos antes de visitar la propiedad y comprobar quién es el
        dueño.
      </AlertDescription>
    </Alert>
  );
}
