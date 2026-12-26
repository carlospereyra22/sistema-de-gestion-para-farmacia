import { BadRequestException } from "@nestjs/common";
import { FUENTE_SIN_ACTUALIZACION } from "./fuente-sin-actualizacion";

/**
 * Aumento propio sobre el PVP (SISTEMA-205, pedido del usuario): si el PVP es
 * $ 2.352 y se vende a $ 2.500, cuando el PVP sube el precio sube en la misma
 * proporción. Se guardan el precio elegido y el PVP de ese momento, no un
 * porcentaje redondeado: el precio queda exacto y no se corre con cada cambio.
 *
 * Con los dos importes cargados el precio sigue al PVP también por unidad: en
 * una pañalera la unidad es el envase entero. En una farmacia es una parte de
 * la caja, y por eso ahí no se cargan solos.
 */
export type Aumento = {
  aumentoPrecioMinor: bigint | null;
  aumentoPvpMinor: bigint | null;
};
export const SIN_AUMENTO: Aumento = {
  aumentoPrecioMinor: null,
  aumentoPvpMinor: null,
};
const MAXIMO = 999_999_999_999n;

/** El precio que le toca con ese PVP, al centavo; null si no lleva aumento. */
export function precioConAumento(
  pvpMinor: bigint,
  { aumentoPrecioMinor: precio, aumentoPvpMinor: pvp }: Aumento,
): bigint | null {
  if (precio === null || pvp === null) return null;
  const resultado = (2n * pvpMinor * precio + pvp) / (2n * pvp);
  if (resultado > MAXIMO)
    throw new BadRequestException("El precio supera el máximo permitido.");
  return resultado;
}

/** El aumento en puntos básicos (6,29 % = 629); negativo si es más barato. */
export function aumentoEnBps({
  aumentoPrecioMinor: precio,
  aumentoPvpMinor: pvp,
}: Aumento): number {
  if (precio === null || pvp === null) return 0;
  return Math.round(Number(((precio - pvp) * 1_000_000n) / pvp) / 100);
}

type Ficha = {
  externalReferenceSource: string | null;
  externalReferenceName: string | null;
  externalReferencePresentation: string | null;
  externalReferencePriceMinor: bigint | null;
  priceManual: boolean;
  priceDivisor: number | null;
  saleUnit: string;
};

/**
 * Qué aumento queda después de crear o editar. `pedido` es el PVP que se vio al
 * poner el precio (null: precio igual al PVP; undefined: no se tocó, o lo manda
 * una versión anterior de la web).
 */
export function resolverAumento({
  antes,
  despues,
  pedido,
  precio,
  precioActual,
  unidadEsElEnvase,
}: {
  antes: (Ficha & Aumento) | null;
  despues: Ficha;
  pedido: number | null | undefined;
  precio: number | undefined;
  precioActual: bigint | null;
  /** Fuera de la farmacia, «por unidad» es el envase entero. */
  unidadEsElEnvase: boolean;
}): Aumento {
  const pvp = despues.externalReferencePriceMinor;
  if (
    !despues.externalReferenceSource ||
    !despues.externalReferenceName ||
    despues.externalReferenceSource === FUENTE_SIN_ACTUALIZACION ||
    despues.priceManual ||
    despues.priceDivisor !== null ||
    pvp === null ||
    pvp <= 0n
  )
    return SIN_AUMENTO;
  const porCaja = despues.saleUnit === "BOX";
  const llevaba =
    antes !== null &&
    antes.aumentoPvpMinor !== null &&
    antes.saleUnit === despues.saleUnit &&
    antes.externalReferenceName === despues.externalReferenceName &&
    antes.externalReferencePresentation ===
      despues.externalReferencePresentation;
  const porUnidad =
    despues.saleUnit === "UNIT" &&
    (unidadEsElEnvase || llevaba || typeof pedido === "number");
  if (!porCaja && !porUnidad) return SIN_AUMENTO;
  const con = (elegido: bigint, base: bigint): Aumento =>
    elegido <= 0n || base <= 0n || (porCaja && elegido === base)
      ? porCaja
        ? SIN_AUMENTO
        : { aumentoPrecioMinor: pvp, aumentoPvpMinor: pvp }
      : { aumentoPrecioMinor: elegido, aumentoPvpMinor: base };
  if (pedido === null) return con(pvp, pvp);
  if (pedido !== undefined && precio !== undefined)
    return con(BigInt(precio), BigInt(pedido));
  const cambioPrecio = precio !== undefined && BigInt(precio) !== precioActual;
  if (llevaba && (porCaja || !cambioPrecio))
    return {
      aumentoPrecioMinor: antes.aumentoPrecioMinor,
      aumentoPvpMinor: antes.aumentoPvpMinor,
    };
  if (porCaja) return SIN_AUMENTO;
  return con(
    precio === undefined ? (precioActual ?? pvp) : BigInt(precio),
    pvp,
  );
}

/**
 * ¿Un precio nuevo del Precio general (Listas de precios) sigue al PVP con su
 * proporción? Si no, y el precio se calculaba solo, queda a mano.
 */
export const puedeLlevarAumento = (
  p: Omit<Ficha, "externalReferencePresentation"> & Aumento,
  precio: bigint,
) =>
  Boolean(p.externalReferenceSource && p.externalReferenceName) &&
  p.externalReferenceSource !== FUENTE_SIN_ACTUALIZACION &&
  !p.priceManual &&
  p.priceDivisor === null &&
  precio > 0n &&
  (p.externalReferencePriceMinor ?? 0n) > 0n &&
  (p.saleUnit === "BOX" || p.aumentoPvpMinor !== null);
