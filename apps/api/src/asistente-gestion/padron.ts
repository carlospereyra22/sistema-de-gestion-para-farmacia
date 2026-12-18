import type { MedicineReference } from "../catalog/medicine-reference.service";
import { pesos } from "./asistente-gestion-reglas";

/** Cuántas presentaciones del padrón se muestran. */
export const PRESENTACIONES_DEL_PADRON = 5;

/**
 * Lo que contesta el asistente cuando el medicamento no está cargado en la
 * farmacia pero sí en el padrón de medicamentos (SISTEMA-163, pedido del
 * usuario): el PVP de cada presentación, como el buscador de Inicio.
 */
export function textoDelPadron(
  busqueda: string,
  encontrados: readonly MedicineReference[],
): string {
  if (!encontrados.length)
    return `No encontré «${busqueda}» en el catálogo ni en el padrón de medicamentos.`;
  const mostrados = encontrados.slice(0, PRESENTACIONES_DEL_PADRON);
  return [
    `«${busqueda}» no está cargado en la farmacia. En el padrón de medicamentos:`,
    ...mostrados.map((m) =>
      [
        `• ${[m.name, m.presentation].filter(Boolean).join(" ")}`,
        m.laboratory ? `(${m.laboratory})` : null,
        m.priceMinor != null
          ? `PVP ${pesos(String(m.priceMinor))}`
          : "sin precio",
        m.prescriptionRequired ? "bajo receta" : null,
      ]
        .filter(Boolean)
        .join(" "),
    ),
    ...(encontrados.length > mostrados.length
      ? [`Hay ${encontrados.length - mostrados.length} más.`]
      : []),
  ].join("\n");
}
