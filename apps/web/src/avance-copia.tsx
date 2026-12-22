import { useSyncExternalStore } from "react";
import type { crearAvance } from "./lib/avance-copia";

/** El ensayo de fluidez observa este dato sin ocupar espacio en la interfaz. */
export function AvanceCopia({
  avance,
}: {
  avance: ReturnType<typeof crearAvance>;
}) {
  const porcentaje = useSyncExternalStore(
    avance.suscribir,
    avance.porcentaje,
    avance.porcentaje,
  );
  return porcentaje === null ? null : (
    <span hidden data-avance-copia={porcentaje} />
  );
}
