import { createHash } from "node:crypto";
import {
  AMBITO_PRODUCTO,
  TODAS_LAS_PARTES,
  ambitoDeLista,
  type VersionesPorAmbito,
} from "./catalogo-cambios";

// Catálogo por partes (SISTEMA-74). Con decenas de miles de productos, bajar el
// catálogo entero en cada actualización pesa decenas de MB. Se lo divide en 256
// partes según los dos primeros caracteres del id (UUID al azar, así quedan
// parejas). Cada parte tiene una versión que resume su contenido: la PC guarda
// las partes y sólo vuelve a pedir las que cambiaron.

/** Una parte: dos caracteres hexadecimales ("00" a "ff"). */
export const PARTE = /^[0-9a-f]{2}$/;

/** Partes por pedido: unos cientos de productos cada una. */
export const PARTES_POR_PEDIDO = 32;

export const parteDe = (id: string) => id.slice(0, 2).toLowerCase();

/** Rango de ids de una parte, para filtrar con el índice de la clave. */
export function rangoDeParte(parte: string) {
  if (!PARTE.test(parte)) throw new Error(`Parte inválida: ${parte}`);
  return {
    gte: `${parte}000000-0000-0000-0000-000000000000`,
    lte: `${parte}ffffff-ffff-ffff-ffff-ffffffffffff`,
  };
}

/** Lee la lista de partes pedida ("0a,1f,..."): sin repetidos y válidas. */
export function partesPedidas(texto: string) {
  const partes = [...new Set(texto.split(",").map((p) => p.trim()))].filter(
    Boolean,
  );
  if (!partes.length || partes.length > PARTES_POR_PEDIDO)
    throw new Error(`Pedí entre 1 y ${PARTES_POR_PEDIDO} partes.`);
  if (partes.some((p) => !PARTE.test(p)))
    throw new Error("Hay una parte inválida.");
  return partes;
}

/** Huella de una parte en cada tabla: `parte` y un md5 de su contenido. */
export type HuellaDeTabla = { parte: string; huella: string };

/**
 * Versión de cada parte (SISTEMA-180): sale de `CatalogoCambio` (último cambio
 * de productos, códigos y fotos, y de la lista de precio general) más la huella
 * del estado en la sucursal, que guarda sólo los productos con un estado
 * propio (pocas filas). Antes se calculaba un md5 de todo el catálogo en cada
 * pedido: ~1 s con 60.000 productos. Son las 256 partes, como la ficha; una
 * parte sin productos llega vacía. `contexto` lleva lo que afecta a todas (la
 * lista de precio general vigente y la sucursal).
 */
export function versionesDelCatalogo(
  cambios: VersionesPorAmbito,
  generalId: string | null,
  estados: HuellaDeTabla[],
  contexto: string,
): Record<string, string> {
  const producto = cambios.get(AMBITO_PRODUCTO);
  const general = generalId ? cambios.get(ambitoDeLista(generalId)) : undefined;
  const estado = new Map(estados.map((e) => [e.parte, e.huella]));
  return Object.fromEntries(
    TODAS_LAS_PARTES.map((parte) => [
      parte,
      createHash("sha1")
        .update(
          [
            contexto,
            producto?.[parte] ?? "0",
            general?.[parte] ?? "0",
            estado.get(parte) ?? "-",
          ].join("|"),
        )
        .digest("hex")
        .slice(0, 20),
    ]),
  );
}

/** Versión de un diccionario (categorías o laboratorios). */
export const versionDe = (valor: unknown) =>
  createHash("sha1").update(JSON.stringify(valor)).digest("hex").slice(0, 20);
