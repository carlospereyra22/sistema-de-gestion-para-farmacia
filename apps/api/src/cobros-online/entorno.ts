/**
 * Con qué cuentas de Payway y de MODO trabaja este servidor (SISTEMA-225). Lo
 * decide el servidor y no quien conecta: así en la PC y en test sólo entran
 * cuentas de prueba, aunque alguien cargue las reales.
 */
export type EntornoDeCobros = "PRUEBA" | "PRODUCCION";

/** Sin la variable, de prueba: cobrar de verdad se prende a propósito. */
export const entornoDeCobros = (): EntornoDeCobros =>
  process.env.COBROS_ONLINE_REALES?.trim() === "on" ? "PRODUCCION" : "PRUEBA";

/**
 * Dónde avisa MODO que se pagó. Sale de la dirección de la tienda, que ya
 * reenvía a la API todo lo que cuelga de /api/v1/catalogo/: no hay otra
 * variable que cargar. En la PC no hay dirección pública: se consulta.
 */
export function direccionDeAvisos(proveedor: "modo"): string | undefined {
  const sitio = (process.env.CATALOGO_ORIGIN ?? "").trim().replace(/\/+$/, "");
  return sitio.startsWith("https://")
    ? `${sitio}/api/v1/catalogo/avisos/${proveedor}`
    : undefined;
}
