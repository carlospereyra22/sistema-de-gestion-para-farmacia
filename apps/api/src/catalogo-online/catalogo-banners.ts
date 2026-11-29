import { BadRequestException } from "@nestjs/common";

import { decodificarJpeg } from "../catalog/product-image";

/**
 * Vitrina del catálogo online (SISTEMA-124): reglas sin base de datos.
 * La farmacia carga imágenes apaisadas para publicidad u ofertas; cada una
 * puede llevar a una oferta, un laboratorio, una categoría, una búsqueda, un
 * producto o al apartado Ofertas.
 */

export const TIPOS_DESTINO = [
  "OFFER",
  "LABORATORY",
  "CATEGORY",
  "SEARCH",
  "PRODUCT",
  "ALL_OFFERS",
] as const;
export type TipoDestino = (typeof TIPOS_DESTINO)[number];

/** Más banners hacen que el carrusel tarde en dar la vuelta. */
export const MAX_BANNERS = 10;

const LIMITES_BANNER = {
  que: "La imagen",
  maxKb: 300,
  // 300 KB en base64 son unos 409.600 caracteres, más el encabezado.
  maxLargo: 410_000,
  maxAncho: 2000,
  maxAlto: 1200,
};

/** Imagen del banner: JPEG en data URL, hasta 300 KB y 2000 × 1200 px. */
export function decodificarBanner(valor: string): Buffer {
  return decodificarJpeg(valor, LIMITES_BANNER);
}

/** `valor` es null sólo en ALL_OFFERS: el apartado Ofertas no lleva id. */
export type Destino = { tipo: TipoDestino; valor: string | null } | null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PIDE_ELEGIR: Record<
  Exclude<TipoDestino, "SEARCH" | "ALL_OFFERS">,
  string
> = {
  OFFER: "Elegí la oferta a la que lleva el banner.",
  LABORATORY: "Elegí el laboratorio al que lleva el banner.",
  CATEGORY: "Elegí la categoría a la que lleva el banner.",
  PRODUCT: "Elegí el producto al que lleva el banner.",
};

/** A dónde lleva el banner al tocarlo; sin tipo, a ningún lado. */
export function normalizarDestino(
  tipo: string | null | undefined,
  valor: string | null | undefined,
): Destino {
  if (!tipo) return null;
  if (!(TIPOS_DESTINO as readonly string[]).includes(tipo))
    throw new BadRequestException("Elegí a dónde lleva el banner.");
  const texto = (valor ?? "").trim();
  if (tipo === "ALL_OFFERS") return { tipo, valor: null };
  if (tipo === "SEARCH") {
    const busqueda = texto.replace(/\s+/g, " ");
    if (!busqueda || busqueda.length > 80)
      throw new BadRequestException(
        "Escribí qué se busca al tocar el banner (hasta 80 letras).",
      );
    return { tipo, valor: busqueda };
  }
  if (!UUID.test(texto))
    throw new BadRequestException(
      PIDE_ELEGIR[tipo as keyof typeof PIDE_ELEGIR],
    );
  return { tipo: tipo as TipoDestino, valor: texto.toLowerCase() };
}

/** Nombre del banner (texto alternativo de la imagen): obligatorio. */
export function tituloBanner(valor: string): string {
  const titulo = valor.trim().replace(/\s+/g, " ");
  if (!titulo) throw new BadRequestException("Poné un nombre al banner.");
  if (titulo.length > 80)
    throw new BadRequestException("El nombre del banner va hasta 80 letras.");
  return titulo;
}

/** Tope de franjas de aviso: con más, la cinta tarda en dar la vuelta. */
export const MAX_AVISOS = 5;
export const LARGO_AVISO = 120;

/**
 * Franjas de aviso arriba del catálogo: pasan en una cinta corrida. Se
 * descartan las vacías; sin ninguna, la franja no se muestra.
 */
export function avisosDelCatalogo(valores: readonly string[]): string[] {
  const avisos = valores
    .map((valor) => valor.trim().replace(/\s+/g, " "))
    .filter(Boolean);
  if (avisos.length > MAX_AVISOS)
    throw new BadRequestException(`Podés tener hasta ${MAX_AVISOS} avisos.`);
  if (avisos.some((aviso) => aviso.length > LARGO_AVISO))
    throw new BadRequestException(`Cada aviso va hasta ${LARGO_AVISO} letras.`);
  return avisos;
}

/** Espacio entre las franjas de aviso de la cinta. */
export const SEPARACIONES_AVISO = [
  "COMPACT",
  "NORMAL",
  "WIDE",
  "EXTRA",
] as const;
export type SeparacionAvisos = (typeof SEPARACIONES_AVISO)[number];

export function separacionDeAvisos(valor: string): SeparacionAvisos {
  if (!(SEPARACIONES_AVISO as readonly string[]).includes(valor))
    throw new BadRequestException("Elegí la separación entre los avisos.");
  return valor as SeparacionAvisos;
}

/**
 * Pedido mínimo del catálogo en centavos, como texto. Vacío o cero: sin
 * mínimo (null).
 */
export function minimoDeCompra(valor: string | null | undefined) {
  const texto = (valor ?? "").trim();
  if (!texto) return null;
  if (!/^\d{1,15}$/.test(texto))
    throw new BadRequestException("Escribí el pedido mínimo en pesos.");
  const minimo = BigInt(texto);
  return minimo > 0n ? minimo : null;
}

/**
 * Cuánto le falta al pedido para llegar al mínimo (0n si llega o no hay
 * mínimo). Se mide sobre el total a pagar, con las ofertas ya descontadas.
 */
export function faltaParaMinimo(totalMinor: bigint, minimo: bigint | null) {
  if (minimo === null || totalMinor >= minimo) return 0n;
  return minimo - totalMinor;
}

/**
 * El orden pedido tiene que traer todos los banners actuales, una vez cada
 * uno. Si no, alguien agregó o borró uno mientras tanto.
 */
export function ordenValido(
  actuales: readonly string[],
  pedido: readonly string[],
): string[] {
  const normalizado = pedido.map((id) => id.toLowerCase());
  const conjunto = new Set(normalizado);
  if (
    conjunto.size !== normalizado.length ||
    normalizado.length !== actuales.length ||
    actuales.some((id) => !conjunto.has(id.toLowerCase()))
  )
    throw new BadRequestException(
      "Los banners cambiaron mientras los ordenabas. Actualizá y volvé a intentarlo.",
    );
  return normalizado;
}

/** Versión de la imagen para la caché del navegador (`?v=`). */
export function versionBanner(updatedAt: Date): string {
  return updatedAt.getTime().toString(36);
}
