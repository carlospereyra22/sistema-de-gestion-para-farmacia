import type { Rubro } from "@gestion/contracts";

/**
 * Las categorías con las que arranca cada empresa, según su rubro
 * (SISTEMA-189). Después cada una las cambia, archiva o agrega como quiera.
 */
export type CategoriaInicial = { name: string; icon?: string; color?: string };

export const CATEGORIAS_DE_FARMACIA = [
  "Medicamentos",
  "Dermocosmética",
  "Perfumería",
  "Accesorios",
  "Suplementos",
  "Higiene",
] as const;

export const CATEGORIAS_DE_PANALERA: readonly CategoriaInicial[] = [
  { name: "Pañales", icon: "baby", color: "blue" },
  { name: "Toallitas húmedas", icon: "drops", color: "cyan" },
  { name: "Higiene del bebé", icon: "shield", color: "emerald" },
  { name: "Cremas y óleos", icon: "sparkles", color: "amber" },
  { name: "Leches y alimentación", icon: "bottle", color: "orange" },
  { name: "Mamaderas y chupetes", icon: "bottle", color: "rose" },
  { name: "Ropa de bebé", icon: "bag", color: "violet" },
  { name: "Juguetes y accesorios", icon: "box", color: "yellow" },
  { name: "Mamá y maternidad", icon: "heart", color: "fuchsia" },
  { name: "Pañales para adultos", icon: "shield", color: "slate" },
  { name: "Higiene personal", icon: "shield", color: "teal" },
  { name: "Perfumería", icon: "spray", color: "indigo" },
];

export const categoriasIniciales = (
  rubro: Rubro,
): readonly CategoriaInicial[] =>
  rubro === "PANALERA"
    ? CATEGORIAS_DE_PANALERA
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
