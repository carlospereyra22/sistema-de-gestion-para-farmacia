/**
 * Si toca mostrar la ventana de entrada: nunca se vio, cambió la promo o, con
 * "una vez por día", se vio otro día. Lo guardado puede venir roto (lo escribe
 * el navegador): ahí se muestra.
 */
export function tocaVentanaDeEntrada(
  guardado: string | null | undefined,
  huella: string,
  cada: "VISITA" | "DIA",
  hoy = new Date().toDateString(),
): boolean {
  if (!guardado) return true;
  try {
    const visto = JSON.parse(guardado) as { huella?: unknown; dia?: unknown };
    if (visto.huella !== huella) return true;
    return cada === "DIA" && visto.dia !== hoy;
  } catch {
    return true;
  }
}
