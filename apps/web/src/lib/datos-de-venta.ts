import type { StockLot } from "./api";

export type PrecioEfectivo = {
  productId: string;
  amountMinor: string | null;
  source: string;
};

/**
 * El stock y los precios que se ven en Ventas (SISTEMA-194). Cada actualización
 * (después de vender, al volver de otra pantalla, cuando vende otra caja) es
 * una vuelta nueva: lo anterior queda a la vista hasta que llega lo nuevo, y
 * `alDia` dice qué ya confirmó el servidor en ésta. Antes se vaciaba todo y el
 * producto elegido decía «Sin stock vendible» mientras tanto. Para cobrar o
 * agregar sólo cuenta lo que está al día.
 */
export type DatosDeVenta = {
  /** Empresa y sucursal: con otra, lo anterior no sirve. */
  lugar: string;
  lotes: ReadonlyMap<string, StockLot[]>;
  precios: {
    key: string;
    listName: string;
    porProducto: ReadonlyMap<string, PrecioEfectivo>;
  };
  vuelta: object | undefined;
  alDia: ReadonlySet<string>;
};

const sinPrecios = (key: string): DatosDeVenta["precios"] => ({
  key,
  listName: "",
  porProducto: new Map(),
});

export const datosDeVentaVacios = (): DatosDeVenta => ({
  lugar: "",
  lotes: new Map(),
  precios: sinPrecios(""),
  vuelta: undefined,
  alDia: new Set(),
});

export function empezarVuelta(
  actual: DatosDeVenta,
  vuelta: object,
  lugar: string,
  /** Cliente y lista: con otros, los precios son otros. */
  pricingKey: string,
): DatosDeVenta {
  const mismoLugar = actual.lugar === lugar;
  return {
    lugar,
    lotes: mismoLugar ? actual.lotes : new Map(),
    precios:
      mismoLugar && actual.precios.key === pricingKey
        ? actual.precios
        : sinPrecios(pricingKey),
    vuelta,
    alDia: new Set(),
  };
}

export function sumarRespuesta(
  actual: DatosDeVenta,
  vuelta: object,
  ids: readonly string[],
  recibidos: readonly StockLot[],
  respuesta: { listName: string; prices: readonly PrecioEfectivo[] },
): DatosDeVenta {
  // Una respuesta tardía no pertenece a una vuelta nueva.
  if (actual.vuelta !== vuelta) return actual;
  const lotes = new Map(actual.lotes);
  const porProducto = new Map(actual.precios.porProducto);
  // Lo que ya no tiene stock o precio tampoco queda de antes.
  for (const id of ids) {
    lotes.set(id, []);
    porProducto.delete(id);
  }
  for (const lote of recibidos) lotes.get(lote.productId)?.push(lote);
  for (const precio of respuesta.prices)
    porProducto.set(precio.productId, precio);
  return {
    ...actual,
    lotes,
    precios: {
      key: actual.precios.key,
      listName: respuesta.listName,
      porProducto,
    },
    alDia: new Set([...actual.alDia, ...ids]),
  };
}

/** Ya llegaron su stock y su precio en esta vuelta: se puede vender. */
export const estaAlDia = (
  datos: DatosDeVenta,
  vuelta: object,
  pricingKey: string,
  id: string,
) =>
  datos.vuelta === vuelta &&
  datos.precios.key === pricingKey &&
  datos.alDia.has(id) &&
  datos.precios.porProducto.has(id);
