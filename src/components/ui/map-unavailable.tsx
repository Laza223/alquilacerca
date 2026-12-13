import { MapPinOff } from "lucide-react";
import { Alert, AlertDescription } from "./alert";

/**
 * Va en el lugar del mapa cuando no se puede crear (MapLibre necesita WebGL2: celulares viejos,
 * aceleración gráfica apagada). Sin esto el error tira abajo toda la pantalla.
 */
export function MapUnavailable({ children }: { children: React.ReactNode }) {
  return (
    <Alert role="status" data-testid="map-unavailable">
      <MapPinOff aria-hidden />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
