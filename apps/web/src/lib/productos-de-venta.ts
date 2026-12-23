import type { CatalogProduct } from "./api";
import type { EffectivePrices } from "./price-lists-api";
import type { Redondeador } from "./redondeo";
export type PreciosDeVenta = { key: string; data: EffectivePrices };

export function mismosPrecios(a: PreciosDeVenta, b: PreciosDeVenta) {
  if (
    a.key !== b.key ||
    a.data.listName !== b.data.listName ||
    a.data.prices.length !== b.data.prices.length
  )
    return false;
  return a.data.prices.every((precio, i) => {
    const otro = b.data.prices[i]!;
    return (
      precio.productId === otro.productId &&
      precio.amountMinor === otro.amountMinor &&
      precio.source === otro.source
    );
  });
}

// El caso habitual es un solo producto por código. Sólo reservar un arreglo
// cuando hay varios. El orden define cuál se ofrece primero si ambos tienen stock.
class IndiceDeCodigos {
  private readonly ids = new Map<string, string | string[]>();
  agregar(clave: string, id: string) {
    const actual = this.ids.get(clave);
    if (actual === undefined) this.ids.set(clave, id);
    else if (typeof actual === "string") this.ids.set(clave, [actual, id]);
    else actual.push(id);
  }
  get(clave: string) {
    const actual = this.ids.get(clave);
    return typeof actual === "string" ? [actual] : actual;
  }
}
const indicesLocales = new WeakMap<CatalogProduct[], IndiceDeCodigos>();

/** Misma preparación inmediata para una página y por turnos para el
 * catálogo completo sin conexión. No se exponen datos a medio preparar. */
function* preparar(
  catalogo: CatalogProduct[],
  precios: EffectivePrices | undefined,
  /** Reglas de redondeo (SISTEMA-184): sólo cambian el precio de Ventas. */
  redondeo?: Redondeador,
) {
  // Precios que salen de otra lista: una regla puede ser sólo del general.
  const deOtraLista = new Set<string>();
  const importes = precios ? new Map<string, string | null>() : null;
  let n = 0;
  for (const item of precios?.prices ?? []) {
    importes!.set(item.productId, item.amountMinor);
    if (redondeo && item.source !== "Precio general")
      deOtraLista.add(item.productId);
    if (++n % 2000 === 0) yield;
  }
  const productos: CatalogProduct[] = [];
  const conocido =
    catalogo.length > 4000 ? indicesLocales.get(catalogo) : undefined;
  const codigos = conocido ?? new IndiceDeCodigos();
  for (const producto of catalogo) {
    const exacto = importes?.get(producto.id) ?? null;
    const precio =
      exacto !== null && redondeo
        ? redondeo(producto, exacto, !deOtraLista.has(producto.id))
        : exacto;
    if (precio !== exacto) importes!.set(producto.id, precio);
    const coincide =
      precio === null
        ? producto.prices?.length === 0
        : producto.prices?.length === 1 &&
          producto.prices[0]?.amountMinor === precio;
    productos.push(
      coincide
        ? producto
        : {
            ...producto,
            prices: precio === null ? [] : [{ amountMinor: precio }],
          },
    );
    if (!conocido)
      for (const { code } of producto.barcodes)
        codigos.agregar(code.toLocaleLowerCase(), producto.id);
    if (++n % 1000 === 0) yield;
  }
  if (!conocido && catalogo.length > 4000)
    indicesLocales.set(catalogo, codigos);
  return { productos, codigos, importes };
}
export function productosDeVenta(
  catalogo: CatalogProduct[],
  precios?: EffectivePrices,
  redondeo?: Redondeador,
) {
  const pasos = preparar(catalogo, precios, redondeo);
  for (;;) {
    const paso = pasos.next();
    if (paso.done) return paso.value;
  }
}
export async function productosDeVentaLocal(
  catalogo: CatalogProduct[],
  precios: EffectivePrices | undefined,
  signal: AbortSignal,
  redondeo?: Redondeador,
) {
  const pasos = preparar(catalogo, precios, redondeo);
  let inicio = performance.now();
  for (;;) {
    signal.throwIfAborted();
    const paso = pasos.next();
    if (paso.done) return paso.value;
    if (performance.now() - inicio >= 8) {
      await new Promise<void>((listo) => setTimeout(listo, 0));
      inicio = performance.now();
    }
  }
}
