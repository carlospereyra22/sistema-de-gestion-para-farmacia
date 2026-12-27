/** Cuánto cambia un precio que todavía no se guardó (SISTEMA-209). */
export type Diferencia = {
  tipo: "sube" | "baja" | "igual" | "nuevo";
  texto: string;
};

/**
 * Del precio de la lista al que se preparó, los dos en centavos. Sin precio
 * anterior (se agrega a la lista) o si era cero no hay porcentaje que mostrar.
 */
export function diferenciaDePrecio(
  antes: string | null | undefined,
  despues: string,
): Diferencia {
  if (antes == null) return { tipo: "nuevo", texto: "Se agrega" };
  const de = Number(antes);
  const a = Number(despues);
  if (a === de) return { tipo: "igual", texto: "Igual" };
  const tipo = a > de ? "sube" : "baja";
  if (de === 0) return { tipo, texto: "Tenía $ 0" };
  const porcentaje = Math.abs(((a - de) / de) * 100);
  const signo = tipo === "sube" ? "+" : "−";
  // Un cambio de centavos no es «0 %»: se muestra el mínimo.
  if (porcentaje < 0.1) return { tipo, texto: `${signo}0,1 %` };
  return {
    tipo,
    texto: `${signo}${porcentaje.toLocaleString("es-AR", { maximumFractionDigits: 1 })} %`,
  };
}
