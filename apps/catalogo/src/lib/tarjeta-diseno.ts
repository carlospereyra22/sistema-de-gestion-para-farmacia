import { createContext } from "react";
import type { TarjetaProductoDiseno } from "@gestion/contracts";

/** La tarjeta de siempre: a la izquierda, con "Agregar" y sin cuotas. */
export const TARJETA_DE_SIEMPRE: TarjetaProductoDiseno = {
  alineacion: "IZQUIERDA",
  comprar: "AGREGAR",
  textoBoton: "",
  descuento: "SUAVE",
  cuotas: 0,
  textoCuotas: "",
  colorCuotas: "SUAVE",
  sinImpuestos: false,
};

/**
 * Cómo se ve la tarjeta de producto en todo el catálogo (SISTEMA-189), según
 * el diseño de la farmacia.
 */
export const EstiloDeTarjeta =
  createContext<TarjetaProductoDiseno>(TARJETA_DE_SIEMPRE);

/**
 * Cuánto sale cada cuota sin interés, en pesos enteros para arriba (nunca se
 * promete menos de lo que se va a cobrar). Null sin cuotas o sin precio.
 */
export function valorDeCuota(
  precioMinor: string | null | undefined,
  cuotas: number,
): string | null {
  if (!precioMinor || !Number.isInteger(cuotas) || cuotas < 2) return null;
  const divisor = BigInt(cuotas) * 100n;
  const precio = BigInt(precioMinor);
  if (precio <= 0n) return null;
  const pesos = (precio + divisor - 1n) / divisor;
  return `$${new Intl.NumberFormat("es-AR").format(pesos)}`;
}
