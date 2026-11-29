/**
 * Paleta de 10 colores de cada farmacia (SISTEMA-124). La elige el superadmin en
 * el panel de plataforma; la gestión y el catálogo la aplican con
 * `@gestion/tema` (las mismas claves, ver packages/tema/src/paleta.ts).
 */
export const CLAVES_DE_PALETA = [
  "principal",
  "degrade1",
  "degrade2",
  "degrade3",
  "acento",
  "grafico1",
  "grafico2",
  "grafico3",
  "grafico4",
  "grafico5",
] as const;

export type Paleta = Record<(typeof CLAVES_DE_PALETA)[number], string>;

/** La paleta guardada, sólo si están los 10 colores "#rrggbb"; si no, null. */
export function leerPaleta(valor: unknown): Paleta | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const objeto = valor as Record<string, unknown>;
  const paleta: Partial<Paleta> = {};
  for (const clave of CLAVES_DE_PALETA) {
    const color = objeto[clave];
    if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color))
      return null;
    paleta[clave] = color.toLowerCase();
  }
  return paleta as Paleta;
}

/** Con paleta, los documentos impresos toman el color principal. */
export const acentoDeDocumentos = (
  paleta: unknown,
  acentoDeLaPlantilla: string,
) => leerPaleta(paleta)?.principal ?? acentoDeLaPlantilla;
