import { fechaDelInstante } from "./finanzas";

const DIA_MS = 86_400_000;
/** Un certificado se renueva con tiempo: hay que entrar a ARCA a mano. */
export const AVISAR_ANTES_DIAS = 30;

/** Días hasta que vence; cero o negativo si ya venció. */
export const diasHasta = (vence: string, ahora = Date.now()) =>
  Math.ceil((Date.parse(vence) - ahora) / DIA_MS);

/** "Vence el 12/03/2028, en 440 días." */
export function textoDeVencimiento(vence: string, ahora = Date.now()): string {
  const dias = diasHasta(vence, ahora);
  const fecha = fechaDelInstante(vence);
  if (dias <= 0) return `Venció el ${fecha}.`;
  return dias === 1
    ? `Vence mañana (${fecha}).`
    : `Vence el ${fecha}, en ${dias} días.`;
}
