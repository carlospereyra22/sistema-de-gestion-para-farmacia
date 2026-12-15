/**
 * Forma farmacéutica con un solo nombre (SISTEMA-156). Se carga a mano, desde
 * la factura o desde otra pantalla, y la misma forma llega escrita de muchas
 * maneras ("comp", "COMPRIMIDOS", "Comprimido"): al guardar queda siempre
 * igual. Lo que no se reconoce (por ejemplo las formas del padrón,
 * "Cápsulas/Softgels") se guarda como vino.
 */
const FORMAS: Record<string, string[]> = {
  Comprimidos: [
    "comp",
    "compr",
    "comprim",
    "comprimido",
    "comprimidos",
    "cmp",
    "cpr",
    "cpd",
  ],
  Tabletas: ["tab", "tabl", "tableta", "tabletas"],
  Grageas: ["grag", "gragea", "grageas"],
  Cápsulas: ["cap", "caps", "capsul", "capsula", "capsulas", "cps"],
  Ampollas: ["amp", "ampolla", "ampollas"],
  Inyectable: ["iny", "inyectable", "inyectables"],
  // SISTEMA-158: más formas que traen las facturas y los remitos.
  Vial: ["vial", "viales"],
  Jeringa: ["jga", "jeringa", "jeringas"],
  Óvulos: ["ovul", "ovulo", "ovulos"],
  Supositorios: ["sup", "supos", "supositorio", "supositorios"],
  Sobres: ["sob", "sobre", "sobres"],
  Jarabe: ["jbe", "jarabe", "jarabes"],
  Suspensión: ["susp", "suspension", "suspensiones"],
  Solución: ["sol", "solucion", "soluciones"],
  Gotas: ["gts", "gota", "gotas"],
  Colirio: ["colirio", "colirios"],
  Inhalador: ["inh", "inhal", "inhalador", "inhaladores"],
  Aerosol: ["aer", "aerosol", "aerosoles"],
  Spray: ["spr", "spray"],
  Crema: ["cr", "crem", "crema", "cremas"],
  Gel: ["gel", "geles"],
  Pomada: ["pom", "pomada", "pomadas"],
  Ungüento: ["ung", "unguento", "unguentos"],
  Loción: ["loc", "locion", "lociones"],
  Emulsión: ["emul", "emulsion", "emulsiones"],
  Parches: ["parch", "parche", "parches"],
  Polvo: ["polv", "polvo", "polvos"],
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
