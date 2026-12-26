import type { CatalogProduct, StockLot } from "./api";
import { suggestSplitTargets } from "./split-link";

// Abrir cajas (SISTEMA-103): vista previa. El servidor revalida todo.

/** Lotes de la caja que se pueden abrir: con stock vendible (no vencido). */
export function splittableLots(stock: readonly StockLot[], productId: string) {
  return stock.filter(
    (lot) => lot.productId === productId && lot.sellableQuantity > 0,
  );
}

/** El producto se abre en otro y ese otro está en el catálogo. */
export function splitTarget(
  product: Pick<CatalogProduct, "splitTargetProductId" | "splitFactor">,
  products: readonly CatalogProduct[],
) {
  if (!product.splitTargetProductId || !product.splitFactor) return null;
  const target = products.find((p) => p.id === product.splitTargetProductId);
  return target ? { target, factor: product.splitFactor } : null;
}

// Fecha civil: mes/año sin pasar por la zona horaria.
const fecha = (iso: string | null) =>
  iso ? `${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "sin vencimiento";

/** "2 cajas de X (lote L1, vence 05/2027) → +20 Y, mismo lote." */
export function splitSummary(
  boxName: string,
  targetName: string,
  lot: Pick<StockLot, "number" | "expiresAt">,
  boxes: number,
  factor: number,
) {
  const cajas = boxes === 1 ? "1 caja" : `${boxes} cajas`;
  const vence = lot.expiresAt ? `vence ${fecha(lot.expiresAt)}` : fecha(null);
  return `${cajas} de ${boxName} (lote ${lot.number}, ${vence}) → +${boxes * factor} ${targetName}, mismo lote y vencimiento.`;
}

/** "BUSCAPINA DUO · blíster comp.rec.x 10": el nombre solo no distingue. */
export function productLabel(p: Pick<CatalogProduct, "name" | "presentation">) {
  return [p.name, p.presentation].filter(Boolean).join(" · ");
}

/**
 * En qué se puede abrir una caja: primero el vínculo del producto y después
 * las otras presentaciones del mismo producto (mismo nombre base y
 * laboratorio, ej. Buscapina Duo x20; nunca Buscapina Perlas).
 */
export function splitTargetOptions(
  product: CatalogProduct,
  products: readonly CatalogProduct[],
) {
  const options = new Map<
    string,
    { id: string; label: string; factor: number | null }
  >();
  const link = splitTarget(product, products);
  if (link)
    options.set(link.target.id, {
      id: link.target.id,
      label: productLabel(link.target),
      factor: link.factor,
    });
  for (const { product: p, factor } of suggestSplitTargets(product, products))
    if (!options.has(p.id))
      options.set(p.id, { id: p.id, label: productLabel(p), factor });
  return [...options.values()];
}

/** "cáps.gelat.blanda x 20" → 20: lo que dice la presentación que trae. */
export function unidadesDeLaCaja(presentation: string | null | undefined) {
  const numeros = [...(presentation ?? "").matchAll(/\bx\s*(\d{1,4})\b/gi)];
  const total = Number(numeros.at(-1)?.[1]);
  return Number.isInteger(total) && total >= 2 ? total : null;
}

/**
 * Lo que se propone al abrir una caja en una presentación que todavía no
 * existe (SISTEMA-137): mismo nombre, «blíster x 10» o «unidad» y cuántos trae
 * la caja. Todo se puede cambiar.
 */
export function presentacionNueva(
  caja: Pick<CatalogProduct, "name" | "presentation">,
  tipo: "BLISTER" | "UNIT",
  factorElegido?: number,
) {
  // Sin presentación cargada, lo que diga el nombre («Actron x 20»).
  const unidades =
    unidadesDeLaCaja(caja.presentation) ?? unidadesDeLaCaja(caja.name);
  const factor =
    factorElegido ??
    (tipo === "UNIT"
      ? unidades
      : unidades && unidades >= 20 && unidades % 10 === 0
        ? unidades / 10
        : null);
  const porBlister =
    tipo === "BLISTER" && unidades && factor && unidades % factor === 0
      ? unidades / factor
      : null;
  return {
    factor,
    presentation:
      tipo === "UNIT"
        ? "unidad"
        : porBlister
          ? `blíster x ${porBlister}`
          : "blíster",
  };
}

/**
 * De qué sale el precio de lo que se abre (igual que la API): la referencia de
 * la caja si tiene precio automático; un blíster ya fraccionado se abre sobre
 * esa misma base, con su divisor y su recargo. Con precio a mano, el de hoy.
 */
export function origenDelPrecio(
  origen: Pick<
    CatalogProduct,
    | "priceManual"
    | "externalReferenceSource"
    | "externalReferenceName"
    | "externalReferencePriceMinor"
    | "priceDivisor"
    | "priceMarkupBps"
    | "priceBaseMinor"
    | "prices"
    | "aumentoPrecioMinor"
    | "aumentoPvpMinor"
  >,
) {
  // Con aumento sobre el PVP, lo que se abre lo lleva también (SISTEMA-205).
  // Más barata que el PVP, se reparte el precio de hoy: no hay recargo negativo.
  const pvp = Number(origen.aumentoPvpMinor ?? 0);
  const aumentoBps = pvp
    ? Math.round(((Number(origen.aumentoPrecioMinor) - pvp) / pvp) * 10000)
    : 0;
  const conReferencia = Boolean(
    aumentoBps >= 0 &&
    !origen.priceManual &&
    origen.externalReferenceSource &&
    origen.externalReferenceName &&
    origen.externalReferencePriceMinor,
  );
  const fraccionado = !origen.priceManual && origen.priceDivisor != null;
  const sigueLaBase =
    fraccionado && (conReferencia || origen.priceBaseMinor != null);
  const base = BigInt(
    (conReferencia
      ? origen.externalReferencePriceMinor
      : fraccionado && origen.priceBaseMinor != null
        ? origen.priceBaseMinor
        : origen.prices[0]?.amountMinor) ?? 0,
  );
  return {
    conReferencia,
    base,
    divisor: sigueLaBase ? origen.priceDivisor! : 1,
    markupBps: sigueLaBase
      ? (origen.priceMarkupBps ?? 0)
      : conReferencia
        ? aumentoBps
        : 0,
    /** El precio de venta de hoy, para mostrar la cuenta. */
    actual: BigInt(origen.prices[0]?.amountMinor ?? 0),
  };
}

/** Precio fraccionado, con la misma cuenta y redondeo que la API. */
export function precioFraccionado(base: bigint, factor: number, bps: number) {
  const denominador = BigInt(factor) * 10000n;
  return (base * (10000n + BigInt(bps)) + denominador / 2n) / denominador;
}

/** Dos recargos seguidos en uno (10 % y 5 % = 15,5 %), como la API. */
export function recargoCombinado(primero: number, segundo: number) {
  return Math.round(((10000 + primero) * (10000 + segundo)) / 10000) - 10000;
}

/**
 * El recargo escrito en % o en $ por blíster o unidad, en puntos básicos. En
 * pesos se pasa a porcentaje del precio repartido para que siga a la caja.
 */
export function recargoEnBps(
  modo: "%" | "$",
  centesimos: number,
  repartido: bigint,
) {
  if (modo === "%") return centesimos;
  if (repartido <= 0n) return 0;
  return Math.round((centesimos * 10000) / Number(repartido));
}

/**
 * Si tiene sentido abrirlo en una presentación nueva (SISTEMA-137): el envase
 * dice cuántas unidades trae («comp. x 20», «blíster x 10»). Un acondicionador
 * de 500 ml o un jarabe no se abren. Con vínculo ya configurado no hace falta.
 */
export function seAbreEnUnidades(
  producto: Pick<CatalogProduct, "name" | "presentation">,
) {
  return (
    (unidadesDeLaCaja(producto.presentation) ??
      unidadesDeLaCaja(producto.name)) !== null
  );
}
