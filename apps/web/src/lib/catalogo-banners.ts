import type {
  SeparacionAvisos,
  TipoDestinoBanner,
} from "./catalogo-online-api";

/**
 * Vitrina del catálogo online (SISTEMA-124): lógica de vista de los banners y
 * los avisos. La API valida todo de nuevo; esto sólo arma la pantalla.
 */

export const MAX_BANNERS = 10;

/** Medida que se recomienda al cargar: apaisada, 3 a 1. */
export const MEDIDA_BANNER = { ancho: 1600, alto: 530 } as const;

/**
 * Imagen para celular del banner (SISTEMA-140), opcional: más alta (4 a 5),
 * para que en el teléfono se lea el texto. Sin ella, el celular usa la apaisada.
 */
export const MEDIDA_BANNER_CELULAR = { ancho: 1080, alto: 1350 } as const;

/**
 * Sin imagen para celular, qué parte de la apaisada se ve en el teléfono: el
 * carrusel queda más alto (2 a 1) y recorta el resto. "Entera" no recorta.
 */
export const ENCUADRES_CELULAR = [
  { valor: "IZQUIERDA", etiqueta: "Izquierda", posicion: "object-left" },
  { valor: "CENTRO", etiqueta: "Centro", posicion: "object-center" },
  { valor: "DERECHA", etiqueta: "Derecha", posicion: "object-right" },
  { valor: "ENTERA", etiqueta: "Entera", posicion: "object-center" },
] as const;

/**
 * Lo que se elige en el editor (SISTEMA-125). "Ofertas" junta lo que la API
 * guarda como ALL_OFFERS (todas) u OFFER (las elegidas); productos,
 * laboratorios y categorías pueden ser uno o varios.
 */
export type TipoEnEditor =
  "" | "OFERTAS" | "PRODUCT" | "LABORATORY" | "CATEGORY" | "SEARCH";

export const DESTINOS_BANNER: { value: TipoEnEditor; label: string }[] = [
  { value: "", label: "A ningún lado" },
  { value: "OFERTAS", label: "Ofertas" },
  { value: "PRODUCT", label: "Productos" },
  { value: "LABORATORY", label: "Laboratorios" },
  { value: "CATEGORY", label: "Categorías" },
  { value: "SEARCH", label: "Búsqueda" },
];

/** Tope de elementos de un destino; la API valida lo mismo. */
export const MAX_DESTINOS = 50;

export type DestinoEnEditor = {
  tipo: TipoEnEditor;
  /** Ids elegidos (ofertas, productos, laboratorios o categorías). */
  elegidos: string[];
  /** Texto de la búsqueda. */
  busqueda: string;
  /** Con "Ofertas": todas las vigentes. */
  todas: boolean;
};

/** El destino guardado, como se muestra en el editor. */
export function destinoEnEditor(
  banner?: {
    linkType: TipoDestinoBanner | null;
    linkValue: string | null;
    linkValues?: string[];
  } | null,
): DestinoEnEditor {
  const vacio = { elegidos: [], busqueda: "", todas: false };
  if (!banner?.linkType) return { tipo: "", ...vacio };
  if (banner.linkType === "SEARCH")
    return { tipo: "SEARCH", ...vacio, busqueda: banner.linkValue ?? "" };
  if (banner.linkType === "ALL_OFFERS")
    return { tipo: "OFERTAS", ...vacio, todas: true };
  const elegidos = banner.linkValues?.length
    ? banner.linkValues
    : banner.linkValue
      ? [banner.linkValue]
      : [];
  return {
    tipo: banner.linkType === "OFFER" ? "OFERTAS" : banner.linkType,
    ...vacio,
    elegidos,
  };
}

/** Lo que se le manda a la API. */
export function destinoParaGuardar(destino: DestinoEnEditor): {
  linkType: TipoDestinoBanner | null;
  linkValue: string | null;
  linkValues: string[];
} {
  const { tipo } = destino;
  if (!tipo) return { linkType: null, linkValue: null, linkValues: [] };
  if (tipo === "SEARCH")
    return {
      linkType: "SEARCH",
      linkValue: destino.busqueda.trim(),
      linkValues: [],
    };
  if (tipo === "OFERTAS" && destino.todas)
    return { linkType: "ALL_OFFERS", linkValue: null, linkValues: [] };
  return {
    linkType: tipo === "OFERTAS" ? "OFFER" : tipo,
    linkValue: null,
    linkValues: destino.elegidos,
  };
}

/** Suma o saca un elemento de la lista elegida. */
export function alternarElegido(elegidos: readonly string[], id: string) {
  return elegidos.includes(id)
    ? elegidos.filter((otro) => otro !== id)
    : [...elegidos, id];
}

/** "Bayer", "Bayer y Roemmers", "Bayer, Roemmers y 3 más" (como el catálogo). */
export function etiquetaDeVarios(nombres: readonly string[]): string {
  if (nombres.length <= 1) return nombres[0] ?? "";
  if (nombres.length === 2) return `${nombres[0]} y ${nombres[1]}`;
  return `${nombres[0]}, ${nombres[1]} y ${nombres.length - 2} más`;
}

/** Tope de franjas de aviso; la API valida lo mismo. */
export const MAX_AVISOS = 5;
export const LARGO_AVISO = 120;

/** Avisos como los guarda la API: sin espacios de más ni vacíos. */
export function avisosLimpios(avisos: readonly string[]): string[] {
  return avisos
    .map((aviso) => aviso.trim().replace(/\s+/g, " "))
    .filter(Boolean);
}

/** Los avisos escritos difieren de los guardados. */
export function avisosCambiaron(
  escritos: readonly string[],
  guardados: readonly string[],
): boolean {
  const limpios = avisosLimpios(escritos);
  return (
    limpios.length !== guardados.length ||
    limpios.some((aviso, indice) => aviso !== guardados[indice])
  );
}

/** Qué falta para guardar el banner; vacío, se puede. */
export function faltaEnBanner(datos: {
  title: string;
  destino: DestinoEnEditor;
  tieneImagen: boolean;
}): string {
  if (!datos.tieneImagen) return "Elegí la imagen del banner.";
  if (!datos.title.trim()) return "Poné un nombre al banner.";
  const { tipo, elegidos, busqueda, todas } = datos.destino;
  if (tipo === "SEARCH" && !busqueda.trim())
    return "Escribí qué se busca al tocarlo.";
  if (tipo === "OFERTAS" && !todas && !elegidos.length)
    return "Elegí las ofertas o marcá Todas las ofertas.";
  if (tipo && tipo !== "SEARCH" && tipo !== "OFERTAS" && !elegidos.length)
    return "Elegí a dónde lleva.";
  if (elegidos.length > MAX_DESTINOS)
    return `Un banner lleva a ${MAX_DESTINOS} elementos como máximo.`;
  return "";
}

/** Mueve un banner un lugar para arriba (-1) o para abajo (+1). */
export function moverBanner<T>(
  lista: readonly T[],
  desde: number,
  paso: -1 | 1,
): T[] {
  const hasta = desde + paso;
  if (desde < 0 || desde >= lista.length || hasta < 0 || hasta >= lista.length)
    return [...lista];
  const copia = [...lista];
  const [item] = copia.splice(desde, 1);
  copia.splice(hasta, 0, item as T);
  return copia;
}

/** Ofertas que se pueden usar en un banner: del catálogo y no terminadas. */
export function ofertasParaBanner(
  ofertas: readonly {
    id: string;
    name: string;
    status: string;
    channel?: string;
  }[],
): { value: string; label: string }[] {
  return ofertas
    .filter(
      (o) =>
        (o.channel === "CATALOG" || o.channel === "BOTH") &&
        !["FINISHED", "ARCHIVED"].includes(o.status),
    )
    .map((o) => ({ value: o.id, label: o.name }))
    .sort((a, b) => a.label.localeCompare(b.label, "es"));
}

/** Cómo se lee el destino en la lista de banners. */
export function textoDestino(
  banner: {
    linkType: TipoDestinoBanner | null;
    linkValue: string | null;
    linkValues?: string[];
  },
  nombres: ReadonlyMap<string, string>,
  /** Palabras del rubro; los nombres propios no se tocan. */
  t: (texto: string) => string = (texto) => texto,
): string {
  const tipo = banner.linkType;
  if (tipo === "ALL_OFFERS") return "Lleva a todas las ofertas";
  if (tipo === "SEARCH" && banner.linkValue)
    return `Busca “${banner.linkValue}”`;
  const ids = destinoEnEditor(banner).elegidos;
  if (!tipo || !ids.length) return "No lleva a ningún lado";
  const conocidos = ids
    .map((id) => nombres.get(id))
    .filter((nombre): nombre is string => Boolean(nombre));
  const varios = ids.length > 1;
  const destino = {
    OFFER: varios ? "Lleva a las ofertas" : "Lleva a la oferta",
    LABORATORY: varios ? "Lleva a los laboratorios" : "Lleva al laboratorio",
    PRODUCT: varios ? "Lleva a los productos" : "Lleva al producto",
    CATEGORY: varios ? "Lleva a las categorías" : "Lleva a la categoría",
    SEARCH: "Busca",
  }[tipo];
  if (!conocidos.length) return `${t(destino)} (ya no existe)`;
  const faltan = ids.length - conocidos.length;
  return `${t(destino)} ${etiquetaDeVarios(conocidos)}${
    faltan ? ` (${faltan} ya no existe${faltan > 1 ? "n" : ""})` : ""
  }`;
}

/** Separación entre los avisos de la cinta, para elegir en Vitrina. */
export const SEPARACIONES_AVISO: { value: SeparacionAvisos; label: string }[] =
  [
    { value: "COMPACT", label: "Juntos" },
    { value: "NORMAL", label: "Normal" },
    { value: "WIDE", label: "Separados" },
    { value: "EXTRA", label: "Muy separados" },
  ];

/** Espacio a cada lado del punto, en rem: el mismo que usa el catálogo. */
export const ESPACIO_AVISOS_REM: Record<SeparacionAvisos, number> = {
  COMPACT: 1.5,
  NORMAL: 3,
  WIDE: 5,
  EXTRA: 8,
};
