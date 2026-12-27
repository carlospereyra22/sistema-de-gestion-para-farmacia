import { Prisma } from "@prisma/client";
import {
  desglosarIva,
  ivaPredeterminado,
  leerDesglose,
  llevaIva,
  type AlicuotaIva,
  type DesgloseIva,
} from "@gestion/fiscal";

// Los importes de un comprobante según su letra: la A y la B guardan neto, IVA y
// exento; la C, nada de eso. Y si vende productos, servicios o las dos cosas.

/** Un renglón ya cobrado: importe final, con el IVA adentro. */
export type RenglonFacturado = { amountMinor: string; vatRate: AlicuotaIva };

/** IVA de un producto; un concepto a mano sin dato va al 21 %. */
export const alicuotaDe = (
  producto:
    { vatRate: AlicuotaIva | null; isMedication: boolean } | null | undefined,
): AlicuotaIva =>
  producto?.vatRate ?? ivaPredeterminado(producto?.isMedication ?? false);

/** Las columnas de IVA y el neto de cada renglón, para imprimir la A. */
export function importesSegunLetra(
  tipo: number,
  renglones: readonly RenglonFacturado[],
  anteriores: readonly DesgloseIva[] = [],
) {
  if (!llevaIva(tipo))
    return {
      columnas: {
        netMinor: null,
        vatMinor: null,
        exemptMinor: null,
        vatDetail: Prisma.DbNull,
      },
      netos: null,
    };
  const { desglose, netosMinor } = desglosarIva(
    renglones.map(({ amountMinor, vatRate }) => ({
      importeMinor: BigInt(amountMinor),
      alicuota: vatRate,
    })),
    anteriores,
  );
  return {
    columnas: {
      netMinor: BigInt(desglose.netoGravadoMinor),
      vatMinor: BigInt(desglose.ivaMinor),
      exemptMinor: BigInt(desglose.exentoMinor),
      vatDetail: desglose,
    },
    netos: netosMinor.map(String),
  };
}

/** La foto de los renglones con su neto; sin él si la letra no lleva IVA. */
export const conNetos = <T extends object>(
  renglones: readonly T[],
  netos: readonly string[] | null,
) => renglones.map((renglon, i) => ({ ...renglon, netMinor: netos?.[i] }));

/** Los desgloses de las notas anteriores de una factura. */
export const desglosesDe = (documentos: { vatDetail: Prisma.JsonValue }[]) =>
  documentos.flatMap(({ vatDetail }) => leerDesglose(vatDetail) ?? []);

/**
 * Concepto para ARCA: 1 productos, 2 servicios, 3 las dos cosas. Con servicios
 * lleva el día en que se prestaron, que es el de la venta.
 */
export function conceptoDe(
  renglones: readonly { isService?: boolean | null }[],
  fechaDeLaVenta: string,
): { concept: number; serviceDate: string | null } {
  const servicios = renglones.filter((renglon) => renglon.isService).length;
  if (!servicios) return { concept: 1, serviceDate: null };
  return {
    concept: servicios === renglones.length ? 2 : 3,
    serviceDate: fechaDeLaVenta,
  };
}
