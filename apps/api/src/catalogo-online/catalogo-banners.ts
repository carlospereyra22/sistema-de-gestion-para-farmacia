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

/**
 * Sin imagen para celular, qué parte de la apaisada se ve en el teléfono
 * (SISTEMA-140): el carrusel queda más alto y recorta el resto. ENTERA no
 * recorta (se ve chica).
 */
export const ENCUADRES_CELULAR = [
  "IZQUIERDA",
  "CENTRO",
  "DERECHA",
  "ENTERA",
] as const;
export type EncuadreCelular = (typeof ENCUADRES_CELULAR)[number];

export function encuadreCelular(valor: string): EncuadreCelular {
  if (!(ENCUADRES_CELULAR as readonly string[]).includes(valor))
    throw new BadRequestException(
      "Elegí qué parte del banner se ve en el celular.",
    );
  return valor as EncuadreCelular;
}

/** Más banners hacen que el carrusel tarde en dar la vuelta. */
export const MAX_BANNERS = 10;

const LIMITES_BANNER = {
  que: "La imagen",
  // SISTEMA-143: más grande para que se vea nítida de lado a lado (antes
  // 300 KB y 2000 px). Con la del celular (300 KB) el pedido sigue entrando
  // en el 1 MB de nginx y de la API.
  maxKb: 400,
  // 400 KB en base64 son unos 546.134 caracteres, más el encabezado.
  maxLargo: 547_000,
  maxAncho: 2400,
  maxAlto: 1200,
};

/** Imagen del banner: JPEG en data URL, hasta 400 KB y 2400 × 1200 px. */
export function decodificarBanner(valor: string): Buffer {
  return decodificarJpeg(valor, LIMITES_BANNER);
}

const LIMITES_BANNER_CELULAR = {
  que: "La imagen para celular",
  maxKb: 300,
  maxLargo: 410_000,
  maxAncho: 1200,
  maxAlto: 1600,
};

/**
 * Imagen para celular del banner (SISTEMA-140): opcional, más alta que la
 * apaisada (cuadrada o vertical), hasta 300 KB y 1200 × 1600 px.
 */
export function decodificarBannerCelular(valor: string): Buffer {
  return decodificarJpeg(valor, LIMITES_BANNER_CELULAR);
}

/**
 * A dónde lleva el banner. `valor` es el texto de la búsqueda (SEARCH);
 * `valores`, los ids de las ofertas, productos, laboratorios o categorías:
 * uno o varios (SISTEMA-125). ALL_OFFERS no lleva ninguno.
 */
export type Destino = {
  tipo: TipoDestino;
  valor: string | null;
  valores: string[];
} | null;

/** Tope de elementos de un destino: más no se pueden mostrar juntos. */
export const MAX_DESTINOS = 50;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PIDE_ELEGIR: Record<
  Exclude<TipoDestino, "SEARCH" | "ALL_OFFERS">,
  string
> = {
  OFFER: "Elegí las ofertas a las que lleva el banner.",
  LABORATORY: "Elegí los laboratorios a los que lleva el banner.",
  CATEGORY: "Elegí las categorías a las que lleva el banner.",
  PRODUCT: "Elegí los productos a los que lleva el banner.",
};

/** A dónde lleva el banner al tocarlo; sin tipo, a ningún lado. */
export function normalizarDestino(
  tipo: string | null | undefined,
  valor: string | null | undefined,
  /** Varios ids (SISTEMA-125). Sin la lista, vale `valor` (como antes). */
  valores?: readonly string[] | null,
): Destino {
  if (!tipo) return null;
  if (!(TIPOS_DESTINO as readonly string[]).includes(tipo))
    throw new BadRequestException("Elegí a dónde lleva el banner.");
  const texto = (valor ?? "").trim();
  if (tipo === "ALL_OFFERS") return { tipo, valor: null, valores: [] };
  if (tipo === "SEARCH") {
    const busqueda = texto.replace(/\s+/g, " ");
    if (!busqueda || busqueda.length > 80)
      throw new BadRequestException(
        "Escribí qué se busca al tocar el banner (hasta 80 letras).",
      );
    return { tipo, valor: busqueda, valores: [] };
  }
  const pedidos = valores?.length ? valores : texto ? [texto] : [];
  const ids = [...new Set(pedidos.map((id) => id.trim().toLowerCase()))];
  if (!ids.length || ids.some((id) => !UUID.test(id)))
    throw new BadRequestException(
      PIDE_ELEGIR[tipo as keyof typeof PIDE_ELEGIR],
    );
  if (ids.length > MAX_DESTINOS)
    throw new BadRequestException(
      `Un banner lleva a ${MAX_DESTINOS} elementos como máximo.`,
    );
  return { tipo: tipo as TipoDestino, valor: null, valores: ids };
}

/**
 * Los ids a los que lleva un banner guardado. Los de antes de SISTEMA-125
 * tienen uno solo, en `linkValue`.
 */
export function idsDelBanner(banner: {
  linkType: string | null;
  linkValue: string | null;
  linkValues: readonly string[];
}): string[] {
  if (!banner.linkType || banner.linkType === "SEARCH") return [];
  if (banner.linkValues.length) return [...banner.linkValues];
  return banner.linkValue ? [banner.linkValue] : [];
}

/**
 * Cómo se nombra un destino con varios elementos: "Bayer", "Bayer y Roemmers",
 * "Bayer, Roemmers y 3 más". Sin ninguno, null.
 */
export function etiquetaDeVarios(nombres: readonly string[]): string | null {
  if (!nombres.length) return null;
  if (nombres.length === 1) return nombres[0]!;
  if (nombres.length === 2) return `${nombres[0]} y ${nombres[1]}`;
  return `${nombres[0]}, ${nombres[1]} y ${nombres.length - 2} más`;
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
 * A qué pedidos aplica el mínimo (SISTEMA-125): a todos o sólo a los de envío
 * a domicilio (el retiro en la farmacia no tiene mínimo).
 */
export const ALCANCES_MINIMO = ["ALL", "DELIVERY"] as const;
export type AlcanceMinimo = (typeof ALCANCES_MINIMO)[number];

export function alcanceDelMinimo(valor: string): AlcanceMinimo {
  if (!(ALCANCES_MINIMO as readonly string[]).includes(valor))
    throw new BadRequestException("Elegí a qué pedidos aplica el mínimo.");
  return valor as AlcanceMinimo;
}

/** El mínimo que corresponde a un pedido según cómo se entrega (null: ninguno). */
export function minimoQueAplica(
  minimo: bigint | null,
  alcance: string,
  entrega: "PICKUP" | "DELIVERY",
) {
  if (alcance === "DELIVERY" && entrega !== "DELIVERY") return null;
  return minimo;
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
