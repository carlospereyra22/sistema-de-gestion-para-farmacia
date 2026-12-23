import {
  categoryKey,
  equivalentCategory,
  type CategoryEvidence,
} from "./category-classification";
import type { CategoryNode } from "./category-tree";

/**
 * Dónde va, en una pañalera, un producto elegido de la base (SISTEMA-194).
 * Pedido del usuario: no llenarla de categorías. Se usan las que ya tiene; una
 * principal no se crea nunca y, como mucho, estas subcategorías, una vez.
 */
export const SUBCATEGORIAS_QUE_SUMA = [
  "Maquillaje y uñas",
  "Cuidado del cabello",
  "Cuidado de la piel",
  "Primeros auxilios",
  "Higiene del hogar",
] as const;

type Destino = readonly [principal: string, subcategoria?: string];

const ADULTOS: Destino = ["Pañales", "Pañales para adultos"];
const DEL_BEBE: Destino = ["Higiene", "Higiene del bebé"];
const PERSONAL: Destino = ["Higiene", "Higiene personal"];
const DEL_HOGAR: Destino = ["Higiene", "Higiene del hogar"];
const CABELLO: Destino = ["Higiene", "Cuidado del cabello"];
const PIEL: Destino = ["Cremas y óleos", "Cuidado de la piel"];
const MAQUILLAJE: Destino = ["Perfumería", "Maquillaje y uñas"];

/** Los grupos de la base que van siempre al mismo lugar. */
const POR_GRUPO: Record<string, Destino> = {
  "adultos e incontinencia": ADULTOS,
  "maquillaje y unas": MAQUILLAJE,
  perfumeria: ["Perfumería"],
  cabello: CABELLO,
  "tinturas y coloracion": CABELLO,
  dermocosmetica: PIEL,
  "proteccion solar": ["Cremas y óleos", "Protección solar"],
  desodorantes: PERSONAL,
  "higiene corporal": PERSONAL,
  "higiene bucal": PERSONAL,
  "higiene femenina": PERSONAL,
  "afeitado y depilacion": PERSONAL,
  "insumos y primeros auxilios": ["Higiene", "Primeros auxilios"],
  "nutricion infantil y especializada": ["Leches y alimentación"],
};

export function destinoEnPanalera(evidencia: CategoryEvidence): Destino | null {
  const nombre = categoryKey(evidencia.name ?? "");
  const ruta = categoryKey((evidencia.category_path ?? []).join(" / "));
  const grupo = categoryKey(evidencia.scope_group ?? "");
  const deBebes =
    grupo === "bebes y maternidad" ||
    grupo === "nutricion infantil y especializada";

  // Primero, lo que el producto dice que es.
  if (/papel higienico|rollos? de cocina|servilletas/.test(`${nombre} ${ruta}`))
    return DEL_HOGAR;
  const esPanal =
    /\bpanal(es)?\b/.test(nombre) &&
    !/\b(cremas?|unguento|pomada|bolsas?)\b/.test(nombre);
  const marcaDeBebe = /pampers|huggies|babysec|recien nac/.test(nombre);
  if (
    esPanal &&
    !marcaDeBebe &&
    /\badultos?\b|incontinencia|\btena\b|plenitud/.test(`${nombre} ${ruta}`)
  )
    return ADULTOS;
  if (
    /\btoall(it)?as? humedas?\b/.test(nombre) &&
    !/desmaquill|intim/.test(nombre)
  )
    return ["Toallitas húmedas"];
  if (/mamari[oa]s?\b|pezon|\blacti\b|embarazo|ovulacion/.test(nombre))
    // El sacaleche se busca con las mamaderas, aunque traiga pezonera.
    return /sacaleche/.test(nombre)
      ? ["Mamaderas y chupetes"]
      : ["Mamá y maternidad"];
  if (
    deBebes &&
    /mamadera|chupete|tetina|sacaleche|leche materna|\bvasos?\b|mordillo|esteriliza/.test(
      nombre,
    )
  )
    return ["Mamaderas y chupetes"];
  if (
    esPanal ||
    (deBebes && /^panales(:|$)/.test(categoryKey(evidencia.subcategory ?? "")))
  )
    return ["Pañales", "Pañales para bebé"];
  if (/protector(es)? solar|\b(fps|spf) ?\d|bloqueador solar/.test(nombre))
    return ["Cremas y óleos", "Protección solar"];
  if (/leches (&|y) (alimentos|formulas)/.test(ruta))
    return ["Leches y alimentación"];
  if (/\b(edt|edp|edc|eau de|perfumes?|colonias?)\b/.test(nombre))
    return ["Perfumería"];
  if (deBebes || /\b(bebes?|baby|ninos|ninas|infantil|kids)\b/.test(nombre)) {
    if (/juguete/.test(ruta) && !/sexual/.test(ruta))
      return ["Juguetes y accesorios"];
    if (/\b(cremas?|unguento|pomada|aceite|oleo)\b/.test(nombre))
      return ["Cremas y óleos"];
    if (
      /shampoo|champu|acondicionador|\bsha\b|jabon|\bban(o|ito)\b|locion|algodon|hisopo|cotonete|nasal|cepillo|talco|repelente/.test(
        nombre,
      )
    )
      return DEL_BEBE;
  }

  if (/repelente|piojo/.test(nombre)) return PERSONAL;
  if (/shampoo|champu\b|acondicionador/.test(nombre)) return CABELLO;
  const fijo = POR_GRUPO[grupo];
  if (fijo) return fijo;
  if (grupo === "hogar y alimentos") {
    if (/jabon/.test(nombre)) return PERSONAL;
    return /limpieza|aromati|desodorantes de ambiente|insecticida|papeles/.test(
      ruta,
    ) && !/electric/.test(ruta)
      ? DEL_HOGAR
      : null;
  }
  if (grupo === "otros productos de farmacia") {
    if (
      /repelente|pediculosis|piojo|hisopo|cotonete|algodon|panuelo|preservativo/.test(
        `${nombre} ${ruta}`,
      )
    )
      return PERSONAL;
    if (/maquillaj|belleza/.test(ruta)) return MAQUILLAJE;
  }
  return null;
}

/**
 * El destino, sobre las categorías que la pañalera tiene hoy: una suya, o la
 * principal donde crear la subcategoría. Si sacó la que correspondía, queda en
 * la principal; si tampoco está, la elige la persona.
 */
export function ubicarEnPanalera(
  nodes: readonly CategoryNode[],
  destino: Destino,
): { id: string } | { parentId: string; crear: string } | null {
  const [principal, subcategoria] = destino;
  const activas = nodes.filter((node) => node.active);
  const igual = (a: string, b: string) => categoryKey(a) === categoryKey(b);
  const padre =
    activas.find((n) => !n.parentId && igual(n.name, principal)) ??
    activas.find((n) => igual(n.name, principal));
  if (subcategoria) {
    const suma = (SUBCATEGORIAS_QUE_SUMA as readonly string[]).includes(
      subcategoria,
    );
    const suyas = activas.filter((n) => igual(n.name, subcategoria));
    // «Maquillaje» ya sirve como «Maquillaje y uñas», esté donde esté.
    const parecidas = suma
      ? activas.filter((n) => equivalentCategory(n.name, subcategoria))
      : [];
    const propia =
      suyas.find((n) => n.parentId === padre?.id) ?? suyas[0] ?? parecidas[0];
    if (propia) return { id: propia.id };
    const archivada = nodes.some(
      (n) =>
        !n.active && n.parentId === padre?.id && igual(n.name, subcategoria),
    );
    if (padre && suma && !archivada)
      return { parentId: padre.id, crear: subcategoria };
  }
  return padre ? { id: padre.id } : null;
}
