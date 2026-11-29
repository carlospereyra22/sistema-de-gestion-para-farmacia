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

export const DESTINOS_BANNER: {
  value: TipoDestinoBanner | "";
  label: string;
}[] = [
  { value: "", label: "A ningún lado" },
  { value: "ALL_OFFERS", label: "Todas las ofertas" },
  { value: "OFFER", label: "Una oferta" },
  { value: "PRODUCT", label: "Un producto" },
  { value: "LABORATORY", label: "Un laboratorio" },
  { value: "CATEGORY", label: "Una categoría" },
  { value: "SEARCH", label: "Una búsqueda" },
];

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
  linkType: TipoDestinoBanner | "";
  linkValue: string;
  tieneImagen: boolean;
}): string {
  if (!datos.tieneImagen) return "Elegí la imagen del banner.";
  if (!datos.title.trim()) return "Poné un nombre al banner.";
  if (
    datos.linkType &&
    datos.linkType !== "ALL_OFFERS" &&
    !datos.linkValue.trim()
  )
    return datos.linkType === "SEARCH"
      ? "Escribí qué se busca al tocarlo."
      : "Elegí a dónde lleva.";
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
  tipo: TipoDestinoBanner | null,
  valor: string | null,
  nombres: ReadonlyMap<string, string>,
): string {
  if (tipo === "ALL_OFFERS") return "Lleva a todas las ofertas";
  if (!tipo || !valor) return "No lleva a ningún lado";
  if (tipo === "SEARCH") return `Busca “${valor}”`;
  const nombre = nombres.get(valor);
  const destino =
    tipo === "OFFER"
      ? "Lleva a la oferta"
      : tipo === "LABORATORY"
        ? "Lleva al laboratorio"
        : tipo === "PRODUCT"
          ? "Lleva al producto"
          : "Lleva a la categoría";
  return nombre ? `${destino} ${nombre}` : `${destino} (ya no existe)`;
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
