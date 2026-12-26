import type { CobroParaVentas } from "@gestion/contracts";

// Trabajos de una óptica que se cobran en Ventas (SISTEMA-206). El precio, la
// cantidad y a quién se le cobra ya se acordaron: en el carrito no se tocan. Si
// falta un renglón o cambia el cliente, ya no es ese trabajo y sale entero.

type Linea = {
  productId: string;
  description?: string;
  unitPriceMinor?: number;
  requestedUnitPriceMinor?: number;
  quantity: number;
  discountMinor: number;
  skipOffers?: boolean;
};

export type TrabajoEnVenta = {
  cobro: CobroParaVentas;
  /** El renglón del carrito de cada uno de los del trabajo, en su orden. */
  lineas: readonly string[];
};

export function cargarTrabajo(
  cobro: CobroParaVentas,
  nuevoId: () => string = () => crypto.randomUUID(),
): { trabajo: TrabajoEnVenta; lineas: Linea[] } {
  const lineas = cobro.renglones.map((r): Linea => {
    const comun = { quantity: r.cantidad, discountMinor: 0 };
    return r.productId
      ? { productId: r.productId, ...comun }
      : {
          productId: nuevoId(),
          description: r.descripcion,
          unitPriceMinor: Number(r.precioMinor),
          ...comun,
        };
  });
  return {
    trabajo: { cobro, lineas: lineas.map(({ productId }) => productId) },
    lineas,
  };
}

export const esDelTrabajo = (
  trabajo: TrabajoEnVenta | null,
  productId: string,
) => Boolean(trabajo?.lineas.includes(productId));

/** El nombre con que se encargó, mientras llega el producto. */
export const nombreEncargado = (
  trabajo: TrabajoEnVenta | null,
  productId: string,
) =>
  trabajo?.cobro.renglones.find((r) => r.productId === productId)?.descripcion;

/**
 * Lo del stock va al precio del trabajo y sin ofertas, aunque Ventas vuelva a
 * pedir los precios al cambiar de cliente. Sin trabajo, el mismo arreglo.
 */
export function conLoPactado<L extends Linea>(
  lineas: L[],
  trabajo: TrabajoEnVenta | null,
): L[] {
  if (!trabajo) return lineas;
  return lineas.map((linea) => {
    const pactado = trabajo.cobro.renglones.find(
      (r) => r.productId === linea.productId,
    );
    return pactado
      ? {
          ...linea,
          requestedUnitPriceMinor: Number(pactado.precioMinor),
          skipOffers: true,
        }
      : linea;
  });
}

export const sigueEnLaVenta = (
  { cobro, lineas }: TrabajoEnVenta,
  carrito: readonly { productId: string }[],
  clienteId: string,
) =>
  clienteId === cobro.clienteId &&
  lineas.every((id) => carrito.some(({ productId }) => productId === id));

type Cuenta = {
  active: boolean;
  creditEnabled: boolean;
  creditLimitMinor: string | null;
  balanceMinor: string;
};

/**
 * Lo que falte de un trabajo puede quedar a cuenta aunque el cliente no tenga
 * crédito: lo encargado queda en el local. Hasta lo que se acordó, y no más.
 */
export function cuentaParaCobrar<C extends Cuenta>(
  cuenta: C | undefined,
  trabajo: TrabajoEnVenta | null,
): C | Cuenta | undefined {
  if (!trabajo) return cuenta;
  const pactado = BigInt(trabajo.cobro.totalMinor);
  if (
    cuenta?.active &&
    cuenta.creditEnabled &&
    (cuenta.creditLimitMinor === null ||
      BigInt(cuenta.creditLimitMinor) - BigInt(cuenta.balanceMinor) >= pactado)
  )
    return cuenta;
  return {
    active: true,
    creditEnabled: true,
    creditLimitMinor: trabajo.cobro.totalMinor,
    balanceMinor: "0",
  };
}

/** «Trabajo N° 12» o «3 trabajos». */
export const nombreDelCobro = ({ trabajos }: CobroParaVentas) =>
  trabajos.length === 1
    ? `Trabajo N° ${trabajos[0]!.numero}`
    : `${trabajos.length} trabajos`;

export const opticaParaEnviar = ({ cobro }: TrabajoEnVenta) => ({
  parte: cobro.parte,
  trabajoIds: cobro.trabajos.map(({ id }) => id),
});
