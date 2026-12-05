import { BadRequestException } from "@nestjs/common";

/**
 * Semáforo de stock del catálogo (SISTEMA-133). El cliente ve el nivel y no las
 * unidades: "Sin stock" (rojo), "Bajo" (naranja), "Medio" (amarillo) y
 * "Alto" (verde). Los cortes los elige la farmacia para todos sus productos.
 */
export const NIVELES_STOCK = ["SIN", "BAJO", "MEDIO", "ALTO"] as const;
export type NivelStock = (typeof NIVELES_STOCK)[number];

/** Cortes que trae una farmacia que todavía no los eligió. */
export const CORTES_STOCK_INICIALES = { bajoHasta: 10, medioHasta: 50 };

/** Tope de los cortes: evita números sin sentido que nunca se alcanzan. */
const CORTE_MAXIMO = 1_000_000;

/**
 * Nivel de un producto con `unidades` para pedir: hasta `bajoHasta` es Bajo,
 * hasta `medioHasta` es Medio y más es Alto. Cero o menos, Sin stock.
 */
export function nivelDeStock(
  unidades: number,
  cortes: { bajoHasta: number; medioHasta: number },
): NivelStock {
  if (unidades <= 0) return "SIN";
  if (unidades <= cortes.bajoHasta) return "BAJO";
  if (unidades <= cortes.medioHasta) return "MEDIO";
  return "ALTO";
}

/** Valida los cortes que guarda la farmacia en la configuración del catálogo. */
export function cortesDeStock(bajoHasta: number, medioHasta: number) {
  const valido = (n: number) =>
    Number.isInteger(n) && n >= 1 && n <= CORTE_MAXIMO;
  if (!valido(bajoHasta) || !valido(medioHasta))
    throw new BadRequestException(
      "Los cortes del stock van en unidades enteras, desde 1.",
    );
  if (bajoHasta >= medioHasta)
    throw new BadRequestException(
      "El corte de stock medio tiene que ser mayor que el de stock bajo.",
    );
  return { stockLowMax: bajoHasta, stockMediumMax: medioHasta };
}
