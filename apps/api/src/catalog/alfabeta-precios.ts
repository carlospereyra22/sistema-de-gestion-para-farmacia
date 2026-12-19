import type { FichaDelMapa } from "./alfabeta.service";
import { slugAlfaBeta } from "./dosis-marcas";
import { alfaBetaRowKey, type CatalogItemForRefresh } from "./medicine-catalog";

// Qué fichas de AlfaBeta se leen en cada corrida (SISTEMA-165). Ver
// docs/MEDICINE_CATALOG.md.

const PRECIO = "https://www.alfabeta.net/precio/";
export const SIN_PRESENTACION = "AlfaBeta no publica esta presentación.";
/** Lecturas guardadas en `PlatformSetting`. */
export const LECTURAS_KEY = "alfabeta.lecturas";
const REPASO_DIAS = 30;
// El mapa omite los nombres con signos (+ . % - ñ): no avisa sus cambios.
const REPASO_SIN_AVISO_DIAS = 7;

export type Lecturas = {
  /** Última corrida que consultó bien el mapa y las fichas. */
  ultima: string | null;
  /** Por página: la fecha de precio que traía y el día en que se leyó. */
  fichas: Record<string, { fecha: string; leida: string }>;
};

export type FichaPorLeer = CatalogItemForRefresh & {
  priceCheckedAt: Date | null;
  reviewReason: string | null;
};

export function lecturasGuardadas(valor: unknown): Lecturas {
  const datos = (valor ?? {}) as Partial<Lecturas>;
  return { ultima: datos.ultima ?? null, fichas: { ...datos.fichas } };
}

/** Día calendario de Argentina, como lo publica el mapa. */
export const diaArgentino = (fecha: Date) =>
  fecha.toLocaleDateString("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  });

export const pathDe = (link: string) =>
  link.startsWith(PRECIO) ? link.slice(PRECIO.length) : "";
const slugDe = (path: string) => path.replace(/\.html.*$/, "");

/**
 * Los links del sitio pierden eñes, acentos y signos sin reemplazarlos:
 * "MEJORAL PARA NIÑOS" es `mejoral-para-nios` y "L-GLUTAMINA", `lglutamina`.
 * Algunos siguen la forma común, que se prueba después.
 */
export function slugsDe(nombre: string): string[] {
  const propio = nombre
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/ /g, "-");
  return [...new Set([propio, slugAlfaBeta(nombre)])].filter(Boolean);
}

/** La página es la del medicamento buscado. */
export const mismaFicha = (nombre: string, link: string) =>
  slugsDe(nombre).includes(slugDe(pathDe(link)));

/** Cuántas páginas se pueden abrir: para cambios de precio y en total para enlazar. */
export type Cupo = { cambios: number; enlazar: number };
/** Hasta este orden el precio guardado puede estar viejo. */
const ULTIMO_CAMBIO = 2;

/**
 * Elige las fichas que hay que leer: las que cambiaron desde la última lectura
 * y, sólo si sobra cupo, las que nunca se leyeron y conservan
 * precio vigente. Siempre primero las de medicamentos que alguna farmacia tiene cargados; ésas además se repasan
 * una vez por mes aunque el sitio no informe cambios. Las que el mapa no
 * publica no avisan sus cambios: en uso se leen una vez por día y el resto,
 * una vez por semana.
 */
export function fichasPorLeer<T extends FichaPorLeer>(
  items: T[],
  mapa: FichaDelMapa[],
  lecturas: Lecturas,
  enUso: (item: T) => boolean,
  cupo: Cupo,
  ahora = new Date(),
): { items: T[]; pendientes: number; porEnlazar: number } {
  const fechas = new Map(mapa.map((ficha) => [ficha.path, ficha.fecha]));
  const hoy = diaArgentino(ahora);
  const hace = (dias: number) =>
    diaArgentino(new Date(ahora.getTime() - dias * 24 * 3600_000));
  const repaso = hace(REPASO_DIAS);
  const repasoSinAviso = hace(REPASO_SIN_AVISO_DIAS);
  const links = new Map<string, { items: T[]; orden: number }>();
  for (const item of items) {
    const propio = item.priceSource === "alfabeta";
    const candidatos = slugsDe(item.name).map((slug) => `${slug}.html`);
    // `?idL` elige el laboratorio; el mapa publica la página sin ese dato.
    const path = propio
      ? pathDe(item.referenceUrl ?? "")
      : (candidatos.find((uno) => fechas.has(uno)) ?? candidatos[0]);
    if (!path) continue;
    const fecha = fechas.get(path.replace(/\?.*$/, ""));
    const usado = enUso(item);
    const lectura = lecturas.fichas[path];
    // Se leyó y no se pudo tomar el precio: espera a que la página cambie.
    const sinPrecio = Boolean(lectura && item.reviewReason);
    const vencida = !lectura || lectura.leida < repaso;
    let orden: number;
    if (!propio && !sinPrecio) {
      // Nunca se leyó de acá. Puede haber cambiado desde su última revisión.
      const cambio =
        fecha === undefined ||
        !item.priceCheckedAt ||
        fecha >= diaArgentino(item.priceCheckedAt);
      orden = usado ? 0 : cambio ? 2 : 3;
    } else if (
      fecha === undefined
        ? !sinPrecio &&
          (!lectura || lectura.leida < (usado ? hoy : repasoSinAviso))
        : !lectura ||
          lectura.fecha !== fecha ||
          // El mismo día pudo cambiar otra vez después de leerla.
          fecha >= lectura.leida
    )
      orden = usado ? 0 : 2;
    else if (vencida) orden = usado ? 1 : 4;
    else continue;
    const link = PRECIO + path;
    const grupo = links.get(link) ?? { items: [], orden };
    grupo.orden = Math.min(grupo.orden, orden);
    grupo.items.push({
      ...item,
      referenceUrl: link,
      sourceRowKey: propio
        ? item.sourceRowKey
        : alfaBetaRowKey(item.presentation),
    });
    links.set(link, grupo);
  }
  const ordenados = [...links.values()].sort((a, b) => a.orden - b.orden);
  const cambiaron = ordenados.filter(({ orden }) => orden <= ULTIMO_CAMBIO);
  const resto = ordenados.slice(cambiaron.length);
  const primero = cambiaron.slice(0, cupo.cambios);
  const sobra = Math.max(0, cupo.enlazar - primero.length);
  return {
    items: [...primero, ...resto.slice(0, sobra)].flatMap(
      (grupo) => grupo.items,
    ),
    pendientes: cambiaron.length - primero.length,
    porEnlazar: Math.max(0, resto.length - sobra),
  };
}
