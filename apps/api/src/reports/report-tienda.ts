import type {
  ReportFamilySales,
  ReportProfitRow,
  ReportVariantGroup,
  ReportVariantGroupId,
  ReportVariantSales,
} from "@gestion/contracts";
import { changePct, divideRounded, sharePct } from "./report-math";
import { profitRow, type ProfitTotals } from "./report-tab-helpers";

/**
 * Cuentas puras de los análisis por familia, talle y color (SISTEMA-201), para
 * todos los rubros. Las consultas están en `report-tienda-data.ts`.
 */

export type ProductoDeTienda = {
  id: string;
  name: string;
  talle: string | null;
  color: string | null;
  category: string | null;
  /** La principal; si la categoría no está adentro de otra, ella misma. */
  familyId: string | null;
  family: string | null;
};

const GRUPOS: readonly { id: ReportVariantGroupId; name: string }[] = [
  { id: "DIAPER", name: "Talles de pañal" },
  { id: "ADULT_DIAPER", name: "Talles de pañal para adultos" },
  { id: "SIZE", name: "Talles" },
  { id: "COLOR", name: "Colores" },
];

const TALLE = "XXXG|XXG|EXG|XG|EG|RN|PR|P|M|G";
/** Un talle suelto («XG»), con «+» o de dos («P/M»), nunca adentro de una palabra. */
const TALLE_EN_EL_NOMBRE = new RegExp(
  `(?<![\\p{L}\\d/])((?:${TALLE})\\+?(?:\\s?/\\s?(?:${TALLE})\\+?)?)(?![\\p{L}\\d/])`,
  "gu",
);

/**
 * El talle de un pañal según su nombre: casi todos se cargan como producto
 * común («Pampers Supersec XG x 48») y no con talles. Null si no se reconoce:
 * no se inventa. «500 G» y «2 M» son gramos y metros.
 */
export function talleDePanal(nombre: string): string | null {
  const texto = nombre.toLocaleUpperCase("es-AR");
  if (/RECI[ÉE]N NACIDO/u.test(texto)) return "RN";
  for (const hallado of texto.matchAll(TALLE_EN_EL_NOMBRE)) {
    const talle = hallado[1]!.replace(/\s/g, "");
    const medida =
      /^[GM]$/.test(talle) &&
      /(?<!X\s?\d*)\d\s?$/.test(texto.slice(0, hallado.index));
    if (!medida) return talle;
  }
  return null;
}

const esDePanales = (producto: ProductoDeTienda) =>
  /pañal/i.test(`${producto.category ?? ""} ${producto.family ?? ""}`) ||
  /^pañal/i.test(producto.name.trim());

/** Los grupos en los que entra un producto y con qué valor. */
export function variantesDe(
  producto: ProductoDeTienda,
): { group: ReportVariantGroupId; value: string }[] {
  const salida: { group: ReportVariantGroupId; value: string }[] = [];
  const talle = producto.talle?.trim();
  if (esDePanales(producto)) {
    const elDelPanal = talle || talleDePanal(producto.name);
    if (elDelPanal)
      salida.push({
        group: /adult/i.test(`${producto.category ?? ""} ${producto.name}`)
          ? "ADULT_DIAPER"
          : "DIAPER",
        value: elDelPanal,
      });
  } else if (talle) salida.push({ group: "SIZE", value: talle });
  const color = producto.color?.trim();
  if (color) salida.push({ group: "COLOR", value: color });
  return salida;
}

/** Suma lo de cada producto en sus grupos, sin distinguir mayúsculas. */
function porVariante<T>(
  productos: ReadonlyMap<string, ProductoDeTienda>,
  datos: Iterable<readonly [productId: string, valor: T]>,
  sumar: (antes: T | undefined, valor: T) => T,
) {
  const grupos = new Map<
    ReportVariantGroupId,
    Map<string, { name: string; total: T }>
  >();
  for (const [id, valor] of datos) {
    const producto = productos.get(id);
    if (!producto) continue;
    for (const { group, value } of variantesDe(producto)) {
      const grupo = grupos.get(group) ?? new Map();
      const clave = value.toLocaleLowerCase("es-AR");
      const antes = grupo.get(clave);
      grupo.set(clave, {
        name: antes?.name ?? value,
        total: sumar(antes?.total, valor),
      });
      grupos.set(group, grupo);
    }
  }
  return grupos;
}

type Vendido = { units: number; amount: bigint };
const sumarVenta = (antes: Vendido | undefined, valor: Vendido): Vendido => ({
  units: (antes?.units ?? 0) + valor.units,
  amount: (antes?.amount ?? 0n) + valor.amount,
});

export function ventaPorVariante(
  productos: ReadonlyMap<string, ProductoDeTienda>,
  actual: readonly (Vendido & { productId: string })[],
  anterior: readonly (Vendido & { productId: string })[] | null,
): ReportVariantGroup<ReportVariantSales>[] {
  const agrupar = (rows: readonly (Vendido & { productId: string })[]) =>
    porVariante<Vendido>(
      productos,
      rows.map((row) => [row.productId, row] as const),
      sumarVenta,
    );
  const ahora = agrupar(actual);
  const antes = anterior ? agrupar(anterior) : null;
  return GRUPOS.map(({ id, name }) => {
    const filas = [...(ahora.get(id) ?? [])].filter(
      ([, { total }]) => total.units > 0,
    );
    const unidades = filas.reduce((sum, [, row]) => sum + row.total.units, 0);
    return {
      id,
      name,
      rows: filas
        .map(([clave, { name: valor, total }]) => {
          const previas = antes
            ? (antes.get(id)?.get(clave)?.total.units ?? 0)
            : null;
          return {
            id: clave,
            name: valor,
            units: total.units,
            amountMinor: total.amount.toString(),
            sharePct: sharePct(BigInt(total.units), BigInt(unidades)),
            previousUnits: previas,
            changePct: changePct(
              BigInt(total.units),
              previas === null ? null : BigInt(previas),
            ),
          };
        })
        .sort((a, b) => b.units - a.units || a.name.localeCompare(b.name)),
    };
  }).filter((grupo) => grupo.rows.length);
}

const sumarGanancia = (
  antes: ProfitTotals | undefined,
  valor: ProfitTotals,
): ProfitTotals => ({
  netSales: (antes?.netSales ?? 0n) + valor.netSales,
  cost: (antes?.cost ?? 0n) + valor.cost,
  units: (antes?.units ?? 0) + valor.units,
});

const porGanancia = (a: ReportProfitRow, b: ReportProfitRow) => {
  const diferencia = BigInt(b.profitMinor) - BigInt(a.profitMinor);
  return diferencia > 0n ? 1 : diferencia < 0n ? -1 : 0;
};

/** Ganancia y margen por familia, talle y color, desde lo de cada producto. */
export function gananciaDeTienda(
  productos: ReadonlyMap<string, ProductoDeTienda>,
  ganancia: ReadonlyMap<string, ProfitTotals>,
): {
  families: ReportProfitRow[];
  variants: ReportVariantGroup<ReportProfitRow>[];
} {
  const familias = new Map<string, { name: string; total: ProfitTotals }>();
  for (const [id, total] of ganancia) {
    const producto = productos.get(id);
    if (!producto) continue;
    const clave = producto.familyId ?? "none";
    familias.set(clave, {
      name: producto.family ?? "Sin categoría",
      total: sumarGanancia(familias.get(clave)?.total, total),
    });
  }
  const variantes = porVariante(productos, ganancia, sumarGanancia);
  return {
    families: [...familias]
      .map(([id, { name, total }]) =>
        profitRow(id === "none" ? null : id, name, total),
      )
      .filter((row) => row.netSalesMinor !== "0")
      .sort(porGanancia),
    variants: GRUPOS.map(({ id, name }) => ({
      id,
      name,
      rows: [...(variantes.get(id) ?? [])]
        .map(([clave, row]) => profitRow(clave, row.name, row.total))
        .filter((row) => row.netSalesMinor !== "0")
        .sort(porGanancia),
    })).filter((grupo) => grupo.rows.length),
  };
}

export type VentaDeFamilia = {
  id: string;
  name: string | null;
  amount: bigint;
  units: number;
  tickets: number;
  withOthers: number;
  ticketTotal: bigint;
};

export function ventaPorFamilia(
  actual: readonly VentaDeFamilia[],
  anterior: readonly VentaDeFamilia[] | null,
): ReportFamilySales[] {
  const total = actual.reduce((sum, row) => sum + row.amount, 0n);
  return [...actual]
    .sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : 0))
    .map((row) => {
      const antes = anterior
        ? (anterior.find(({ id }) => id === row.id)?.amount ?? 0n)
        : null;
      return {
        id: row.id === "none" ? null : row.id,
        name: row.name ?? "Sin categoría",
        amountMinor: row.amount.toString(),
        units: row.units,
        tickets: row.tickets,
        withOthersPct: sharePct(BigInt(row.withOthers), BigInt(row.tickets)),
        averageTicketMinor:
          divideRounded(row.ticketTotal, row.tickets)?.toString() ?? null,
        sharePct: sharePct(row.amount, total),
        previousAmountMinor: antes === null ? null : antes.toString(),
        changePct: changePct(row.amount, antes),
      };
    });
}
