import type { Rubro } from "@gestion/contracts";

/**
 * Las categorías con las que arranca cada empresa, según su rubro
 * (SISTEMA-189). Después cada una las cambia, archiva o agrega como quiera.
 */
export type CategoriaInicial = {
  name: string;
  icon?: string;
  color?: string;
  subcategorias?: readonly CategoriaInicial[];
};

export const CATEGORIAS_DE_FARMACIA = [
  "Medicamentos",
  "Dermocosmética",
  "Perfumería",
  "Accesorios",
  "Suplementos",
  "Higiene",
] as const;

/**
 * Pocas principales: lo parecido va adentro, como subcategoría (SISTEMA-194,
 * pedido del usuario). Antes de sumar una principal, ver si entra en otra.
 */
export const CATEGORIAS_DE_PANALERA: readonly CategoriaInicial[] = [
  {
    name: "Pañales",
    icon: "baby",
    color: "blue",
    subcategorias: [
      { name: "Pañales para bebé", icon: "baby", color: "blue" },
      { name: "Pañales para adultos", icon: "shield", color: "slate" },
    ],
  },
  { name: "Toallitas húmedas", icon: "drops", color: "cyan" },
  {
    name: "Higiene",
    icon: "shield",
    color: "emerald",
    subcategorias: [
      { name: "Higiene del bebé", icon: "shield", color: "emerald" },
      { name: "Higiene personal", icon: "shield", color: "teal" },
    ],
  },
  {
    name: "Cremas y óleos",
    icon: "sparkles",
    color: "amber",
    subcategorias: [{ name: "Protección solar", icon: "sun", color: "yellow" }],
  },
  { name: "Leches y alimentación", icon: "bottle", color: "orange" },
  { name: "Mamaderas y chupetes", icon: "bottle", color: "rose" },
  { name: "Ropa de bebé", icon: "bag", color: "violet" },
  { name: "Juguetes y accesorios", icon: "box", color: "yellow" },
  { name: "Mamá y maternidad", icon: "heart", color: "fuchsia" },
  { name: "Perfumería", icon: "spray", color: "indigo" },
];

/** Una veterinaria (SISTEMA-202), con el mismo criterio: pocas principales. */
export const CATEGORIAS_DE_VETERINARIA: readonly CategoriaInicial[] = [
  {
    name: "Alimentos",
    icon: "bag",
    color: "orange",
    subcategorias: [
      { name: "Alimento para perros", icon: "bag", color: "orange" },
      { name: "Alimento para gatos", icon: "bag", color: "amber" },
      // La bolsa se abre en unidades de 1 kg (docs/BOX_SPLIT.md).
      { name: "Alimento suelto", icon: "box", color: "brown" },
      { name: "Aves, peces y roedores", icon: "leaf", color: "lime" },
      { name: "Snacks y premios", icon: "heart", color: "rose" },
    ],
  },
  {
    name: "Farmacia veterinaria",
    icon: "pill",
    color: "teal",
    subcategorias: [
      { name: "Antiparasitarios", icon: "shield", color: "emerald" },
      { name: "Vacunas", icon: "syringe", color: "blue" },
      { name: "Medicamentos veterinarios", icon: "pill", color: "teal" },
      { name: "Insumos y descartables", icon: "bandage", color: "slate" },
    ],
  },
  { name: "Higiene y estética", icon: "drops", color: "cyan" },
  { name: "Piedras y arena sanitaria", icon: "box", color: "brown" },
  {
    name: "Accesorios",
    icon: "tag",
    color: "violet",
    subcategorias: [
      { name: "Collares y correas", icon: "tag", color: "violet" },
      { name: "Camas y transportadoras", icon: "box", color: "indigo" },
      { name: "Comederos y bebederos", icon: "drops", color: "blue" },
      { name: "Ropa para mascotas", icon: "bag", color: "fuchsia" },
    ],
  },
  { name: "Juguetes", icon: "sparkles", color: "yellow" },
];

/** Una óptica (SISTEMA-206), con el mismo criterio. */
export const CATEGORIAS_DE_OPTICA: readonly CategoriaInicial[] = [
  {
    name: "Armazones",
    icon: "glasses",
    color: "teal",
    subcategorias: [
      { name: "Armazones de mujer", icon: "glasses", color: "fuchsia" },
      { name: "Armazones de hombre", icon: "glasses", color: "blue" },
      { name: "Armazones infantiles", icon: "glasses", color: "orange" },
    ],
  },
  { name: "Anteojos de sol", icon: "sun", color: "amber" },
  { name: "Lentes de contacto", icon: "eye", color: "cyan" },
  { name: "Líquidos y soluciones", icon: "drops", color: "blue" },
  { name: "Anteojos de lectura", icon: "glasses", color: "indigo" },
  { name: "Cristales", icon: "sparkles", color: "slate" },
  {
    name: "Accesorios",
    icon: "tag",
    color: "violet",
    subcategorias: [
      { name: "Estuches y paños", icon: "box", color: "violet" },
      { name: "Cadenas y cordones", icon: "tag", color: "rose" },
      { name: "Repuestos y plaquetas", icon: "box", color: "slate" },
    ],
  },
];

/**
 * Un comercio general (SISTEMA-215): salía con las de farmacia, Medicamentos
 * incluida. Las de un negocio de barrio, con lo parecido adentro.
 */
export const CATEGORIAS_DE_COMERCIO: readonly CategoriaInicial[] = [
  {
    name: "Alimentos",
    icon: "bag",
    color: "orange",
    subcategorias: [
      { name: "Almacén", icon: "box", color: "amber" },
      { name: "Golosinas y snacks", icon: "heart", color: "rose" },
      { name: "Lácteos y frescos", icon: "leaf", color: "lime" },
    ],
  },
  { name: "Bebidas", icon: "bottle", color: "blue" },
  { name: "Limpieza", icon: "spray", color: "cyan" },
  { name: "Perfumería e higiene", icon: "drops", color: "fuchsia" },
  { name: "Bazar y hogar", icon: "box", color: "brown" },
  { name: "Ropa y calzado", icon: "bag", color: "violet" },
  { name: "Librería y juguetes", icon: "scissors", color: "yellow" },
  { name: "Tecnología", icon: "sparkles", color: "indigo" },
  { name: "Varios", icon: "tag", color: "slate" },
];

/** Las doce sueltas con las que salieron las pañaleras antes de SISTEMA-194. */
const PANALERA_SIN_AGRUPAR = [
  "Pañales",
  "Toallitas húmedas",
  "Higiene del bebé",
  "Cremas y óleos",
  "Leches y alimentación",
  "Mamaderas y chupetes",
  "Ropa de bebé",
  "Juguetes y accesorios",
  "Mamá y maternidad",
  "Pañales para adultos",
  "Higiene personal",
  "Perfumería",
];

/** Por los nombres, sin mirar todavía si algo las usa. */
export function tieneLasDePanaleraSinAgrupar(
  existentes: readonly { name: string; active: boolean }[],
): boolean {
  const activas = new Set(
    existentes.filter((c) => c.active).map(({ name }) => name),
  );
  return (
    activas.size === PANALERA_SIN_AGRUPAR.length &&
    PANALERA_SIN_AGRUPAR.every((nombre) => activas.has(nombre))
  );
}

/**
 * Si se pueden acomodar en subcategorías: son esas doce, sueltas. Los productos
 * no molestan (cada uno sigue en su categoría), pero con una oferta, un mínimo
 * o un redondeo puesto en alguna no se toca nada: pasaría a alcanzar a más.
 */
export const sePuedenAgrupar = (
  existentes: readonly CategoriaExistente[],
): boolean =>
  tieneLasDePanaleraSinAgrupar(existentes) &&
  existentes
    .filter((c) => c.active)
    .every(
      ({ parentId, _count: uso }) =>
        !parentId &&
        !uso.children &&
        !uso.offerTargets &&
        !uso.stockMinimos &&
        !uso.reglasRedondeo,
    );

export const categoriasIniciales = (
  rubro: Rubro,
): readonly CategoriaInicial[] =>
  rubro === "PANALERA"
    ? CATEGORIAS_DE_PANALERA
    : rubro === "VETERINARIA"
      ? CATEGORIAS_DE_VETERINARIA
      : rubro === "OPTICA"
        ? CATEGORIAS_DE_OPTICA
        : rubro === "COMERCIO"
          ? CATEGORIAS_DE_COMERCIO
          : CATEGORIAS_DE_FARMACIA.map((name) => ({ name }));

export type CategoriaExistente = {
  name: string;
  active: boolean;
  icon: string;
  color: string;
  parentId: string | null;
  matchingTerms: string[];
  matchingEnabled: boolean;
  _count: {
    products: number;
    children: number;
    offerTargets: number;
    stockMinimos: number;
    reglasRedondeo: number;
  };
};

/**
 * Si una empresa de otro rubro quedó con las de farmacia sin haberlas usado
 * nunca (las que se crearon antes de SISTEMA-189): ahí se cambian por las
 * suyas. Con una sola tocada, renombrada, archivada o en uso, no se toca nada.
 */
export function sonLasDeFarmaciaSinUsar(
  existentes: readonly CategoriaExistente[],
): boolean {
  const nombres = new Set(existentes.map((c) => c.name));
  return (
    existentes.length === CATEGORIAS_DE_FARMACIA.length &&
    CATEGORIAS_DE_FARMACIA.every((nombre) => nombres.has(nombre)) &&
    existentes.every(
      (c) =>
        c.active &&
        c.icon === "auto" &&
        c.color === "auto" &&
        !c.parentId &&
        !c.matchingTerms.length &&
        !c.matchingEnabled &&
        Object.values(c._count).every((cantidad) => cantidad === 0),
    )
  );
}
