import { LOTE_INTERNO } from "@gestion/contracts";

// Productos sin lote (SISTEMA-183): su stock va en lotes que crea la API
// ("Sin lote", "Sin lote 2"...), uno por costo y vencimiento.

/** Lo que un producto no lleva: son dos opciones separadas. */
export type ReglasDeLote = { sinLote?: boolean; sinVencimiento?: boolean };

export const esLoteInterno = (numero: string) =>
  numero === LOTE_INTERNO ||
  (numero.startsWith(`${LOTE_INTERNO} `) &&
    /^[1-9]\d*$/.test(numero.slice(LOTE_INTERNO.length + 1)));

/** "Lote L-123", o "Sin lote" cuando no lleva. */
export const nombreDelLote = (numero: string) =>
  esLoteInterno(numero) ? numero : `Lote ${numero}`;

/**
 * En la PC, sin conexión, el mismo criterio que la API (lote-interno.ts). Quien
 * no ve costos no los compara: sólo cambia cómo se ve hasta que se envía.
 */
export function elegirLoteInterno(
  lotes: readonly {
    number: string;
    expiresAt: string | null;
    unitCostMinor?: string;
  }[],
  costoMinor: number,
  vence: string | null,
) {
  const mismo = lotes.find(
    (l) =>
      esLoteInterno(l.number) &&
      (l.expiresAt?.slice(0, 10) ?? null) === vence &&
      (l.unitCostMinor === undefined || Number(l.unitCostMinor) === costoMinor),
  );
  if (mismo) return mismo.number;
  const usados = new Set(lotes.map((l) => l.number));
  if (!usados.has(LOTE_INTERNO)) return LOTE_INTERNO;
  let n = 2;
  while (usados.has(`${LOTE_INTERNO} ${n}`)) n += 1;
  return `${LOTE_INTERNO} ${n}`;
}
