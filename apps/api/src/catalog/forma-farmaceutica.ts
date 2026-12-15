/**
 * Forma farmacéutica con un solo nombre (SISTEMA-156). Se carga a mano, desde
 * la factura o desde otra pantalla, y la misma forma llega escrita de muchas
 * maneras ("comp", "COMPRIMIDOS", "Comprimido"): al guardar queda siempre
 * igual. Lo que no se reconoce (por ejemplo las formas del padrón,
 * "Cápsulas/Softgels") se guarda como vino.
 */
const FORMAS: Record<string, string[]> = {
  Comprimidos: ["comp", "compr", "comprimido", "comprimidos", "cpr", "cpd"],
  Tabletas: ["tab", "tabl", "tableta", "tabletas"],
  Grageas: ["grag", "gragea", "grageas"],
  Cápsulas: ["cap", "caps", "capsula", "capsulas"],
  Ampollas: ["amp", "ampolla", "ampollas"],
  Inyectable: ["iny", "inyectable", "inyectables"],
  Óvulos: ["ovulo", "ovulos"],
  Supositorios: ["supos", "supositorio", "supositorios"],
  Sobres: ["sobre", "sobres"],
  Jarabe: ["jbe", "jarabe", "jarabes"],
  Suspensión: ["susp", "suspension", "suspensiones"],
  Gotas: ["gts", "gota", "gotas"],
  Colirio: ["colirio", "colirios"],
  Inhalador: ["inhal", "inhalador", "inhaladores"],
  Crema: ["crema", "cremas"],
  Gel: ["gel", "geles"],
  Pomada: ["pomada", "pomadas"],
};

const POR_VARIANTE = new Map(
  Object.entries(FORMAS).flatMap(([nombre, variantes]) =>
    variantes.map((variante) => [variante, nombre] as const),
  ),
);

function claveDeForma(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLocaleLowerCase("es-AR")
    .replace(/[.\s]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** El nombre único de la forma; vacío si no hay forma. */
export function formaFarmaceutica(texto: string): string {
  const limpio = texto.replace(/\s+/g, " ").trim();
  return POR_VARIANTE.get(claveDeForma(limpio)) ?? limpio;
}
