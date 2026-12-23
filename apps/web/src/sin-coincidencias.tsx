import { Espera } from "./espera";
import type { EstadoDeBusqueda } from "./lib/buscar-al-escribir";

/**
 * Lo que dice un buscador sin nada para mostrar: sólo afirma que no hay cuando
 * el servidor ya contestó (SISTEMA-194).
 */
export function SinCoincidencias({
  estado,
  texto = "Sin coincidencias.",
}: {
  estado: EstadoDeBusqueda;
  texto?: string;
}) {
  if (estado === "buscando") return <Espera>Buscando…</Espera>;
  if (estado === "fallo")
    return "No se pudo buscar. Revisá la conexión y probá de nuevo.";
  return texto;
}
