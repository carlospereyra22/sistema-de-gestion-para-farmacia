import type { FichaDelMapa } from "./alfabeta.service";
import { slugAlfaBeta } from "./dosis-marcas";
import type { ContraPadron } from "./listas-precios";
import { alfaBetaRowKey, type CatalogItemForRefresh } from "./medicine-catalog";

// Qué fichas de AlfaBeta se leen en cada corrida (SISTEMA-165). Ver
// docs/MEDICINE_CATALOG.md.

const PRECIO = "https://www.alfabeta.net/precio/";
export const SIN_PRESENTACION = "AlfaBeta no publica esta presentación.";
/** En uso, con un cambio informado que todavía no se pudo leer. */
export const CAMBIO_PENDIENTE =
  "AlfaBeta informó un cambio de precio que todavía no se pudo leer.";
/** Una lista da un precio menor que el heredado de Precios de Remedios. */
export const PRECIO_DISCUTIDO =
  "Otra lista informa un precio menor: se confirma en AlfaBeta.";
const POR_CONFIRMAR = new Set([CAMBIO_PENDIENTE, PRECIO_DISCUTIDO]);
/** Lecturas guardadas en `PlatformSetting`. */
export const LECTURAS_KEY = "alfabeta.lecturas";
const REPASO_DIAS = 30;
// El mapa omite los nombres con signos (+ . % - ñ): no avisa sus cambios.
const REPASO_SIN_AVISO_DIAS = 7;
/** Orden de lectura: 0 y 1 son medicamentos que alguna farmacia tiene. */
const ULTIMO_EN_USO = 1;
/** Sin aparecer en ninguna lista más que esto: la tiene que cubrir AlfaBeta. */
const VIGENCIA_LISTAS_DIAS = 3;
// Para saber hasta qué día está al día una lista.
const VENTANA_DIAS = 15;
const MIN_POR_DIA = 5;
const MAX_ATRASADAS = 0.005;

export type Lecturas = {
  /** Última corrida que consultó bien el mapa y las fichas. */
  ultima: string | null;
  /** Por página: la fecha de precio que traía y el día en que se leyó. */
  fichas: Record<string, { fecha: string; leida: string }>;
};

export type FichaPorLeer = CatalogItemForRefresh & {
  priceCheckedAt: Date | null;
  priceUpdatedAt: Date | null;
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
    .trim()
    .replace(/ /g, "-");
  return [...new Set([propio, slugAlfaBeta(nombre)])].filter(Boolean);
}

/** Link deducido del nombre, sin comprobar. */
export const linkDeducido = (nombre: string) =>
  `${PRECIO}${slugsDe(nombre)[0] ?? ""}.html`;

const signosMas = (nombre: string) => nombre.split("+").length;
/**
 * El link pierde el "+": la página de ENARGY GEL también responde por ENARGY
 * GEL +, que es otro producto con otro precio.
 */
export const igualSignoMas = (uno: string, otro: string) =>
  signosMas(uno) === signosMas(otro);

/** La página es la del medicamento buscado. */
export const mismaFicha = (nombre: string, link: string) =>
  slugsDe(nombre).includes(slugDe(pathDe(link)));

/**
 * Último día cuyos cambios de precio la lista ya tiene. Se mide con los
 * medicamentos que también están en el padrón, agrupados por la fecha de
 * cambio que da el mapa. Sólo cuentan los que el padrón ya actualizó.
 */
export function alDiaHasta(
  comparadas: ContraPadron[],
  mapa: FichaDelMapa[],
  ahora = new Date(),
): string | undefined {
  const fechas = new Map(mapa.map((ficha) => [ficha.path, ficha.fecha]));
  const desde = diaArgentino(
    new Date(ahora.getTime() - VENTANA_DIAS * 24 * 3600_000),
  );
  const dias = new Map<string, { total: number; atrasadas: number }>();
  for (const { name, priceUpdatedAt, atrasada } of comparadas) {
    const fecha = slugsDe(name)
      .map((slug) => fechas.get(`${slug}.html`))
      .find(Boolean);
    if (!fecha || fecha < desde) continue;
    if (!priceUpdatedAt || diaArgentino(priceUpdatedAt) < fecha) continue;
    const dia = dias.get(fecha) ?? { total: 0, atrasadas: 0 };
    dia.total += 1;
    if (atrasada) dia.atrasadas += 1;
    dias.set(fecha, dia);
  }
  let hasta: string | undefined;
  for (const [fecha, dia] of [...dias].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (dia.atrasadas / dia.total > MAX_ATRASADAS)
      return (
        hasta ??
        new Date(Date.parse(fecha) - 24 * 3600_000).toISOString().slice(0, 10)
      );
    if (dia.total >= MIN_POR_DIA) hasta = fecha;
  }
  return hasta;
}

/**
 * La lista ya tiene el último cambio de este medicamento, así que su precio es
 * el vigente. Con esa condición FEB coincide con el padrón en el 99,9 %. Lo
 * leído de AlfaBeta después de ese cambio vale más, salvo que el nombre lleve
 * "+" y la página leída pueda ser la de otro.
 */
export function listaProbada(
  item: { name: string; priceSource: string; priceCheckedAt: Date | null },
  fechas: ReadonlyMap<string, string>,
  alDia: string | undefined,
): boolean {
  const fecha = slugsDe(item.name)
    .map((slug) => fechas.get(`${slug}.html`))
    .find(Boolean);
  if (!fecha || !alDia || fecha > alDia) return false;
  return (
    item.priceSource !== "alfabeta" ||
    item.name.includes("+") ||
    !item.priceCheckedAt ||
    diaArgentino(item.priceCheckedAt) < fecha
  );
}

/**
 * Páginas que se pueden abrir: todas las que queden del día para lo que tienen
 * cargado las farmacias, y unas pocas para el resto, que así no les saca lugar.
 */
export type Cupo = { enUso: number; resto: number };

/**
 * Elige las fichas que hay que abrir: sólo las que pudieron cambiar de precio
 * según el mapa, que es un único pedido. Si no cambió desde la última
 * revisión, el precio guardado sigue vigente y no se abre. Primero las de
 * medicamentos que alguna farmacia tiene cargados; ésas además se enlazan
 * aunque no hayan cambiado y se repasan una vez por mes. Las que el mapa no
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
  /** Por dirección de la lista, el resultado de `alDiaHasta`. */
  listasAlDia: ReadonlyMap<string, string> = new Map(),
): {
  items: T[];
  pendientes: number;
  /** En uso y con un cambio posible: si no se leen hoy, se avisa. */
  cambiaronEnUso: { id: string; link: string }[];
} {
  const fechas = new Map(mapa.map((ficha) => [ficha.path, ficha.fecha]));
  const hoy = diaArgentino(ahora);
  const hace = (dias: number) =>
    diaArgentino(new Date(ahora.getTime() - dias * 24 * 3600_000));
  const repaso = hace(REPASO_DIAS);
  const repasoSinAviso = hace(REPASO_SIN_AVISO_DIAS);
  const links = new Map<string, { items: T[]; orden: number }>();
  const cambiaronEnUso: { id: string; link: string }[] = [];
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
    const sinPrecio = Boolean(
      lectura && item.reviewReason && !POR_CONFIRMAR.has(item.reviewReason),
    );
    const vencida = !lectura || lectura.leida < repaso;
    // Una lista le da precio dos veces por día. Se comprueba si AlfaBeta
    // informa un cambio posterior a lo que esa lista ya tiene.
    const porListas =
      item.priceSource === "listas" &&
      item.priceCheckedAt !== null &&
      diaArgentino(item.priceCheckedAt) >= hace(VIGENCIA_LISTAS_DIAS);
    let orden: number;
    if (item.salto !== undefined) {
      // Una lista informa más del doble: se mira una vez por día hasta que
      // AlfaBeta lo confirme, aunque el mapa no avise el cambio.
      if (lectura?.leida === hoy) continue;
      orden = usado ? 0 : 2;
    } else if (porListas) {
      const alDia = listasAlDia.get(item.referenceUrl ?? "");
      if (
        !fecha ||
        lectura?.fecha === fecha ||
        (alDia && fecha <= alDia) ||
        // En uso no alcanza: la lista pudo aplicar recién un cambio anterior.
        ((!usado || !alDia) &&
          item.priceUpdatedAt &&
          fecha <= diaArgentino(item.priceUpdatedAt))
      )
        continue;
      orden = usado ? 0 : 2;
    } else if (!propio && !sinPrecio) {
      // Nunca se leyó de acá. Puede haber cambiado desde su última revisión.
      const cambio =
        fecha === undefined ||
        item.reviewReason === PRECIO_DISCUTIDO ||
        !item.priceCheckedAt ||
        fecha >= diaArgentino(item.priceCheckedAt);
      // Una lista la confirmó y no cambió desde entonces: sigue vigente.
      if (!usado && !cambio && item.priceSource === "listas") continue;
      // Ninguna fuente le da precio: se lee una vez, al final, para que no
      // quede con uno que nadie confirmó (SISTEMA-168).
      orden = usado ? (cambio ? 0 : 1) : cambio ? 2 : 3;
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
    else if (vencida && usado) orden = 1;
    else continue;
    const link = PRECIO + path;
    if (orden === 0 && (!porListas || item.salto !== undefined))
      cambiaronEnUso.push({ id: item.id, link });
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
  const enUsoPrimero = ordenados.filter(({ orden }) => orden <= ULTIMO_EN_USO);
  const elegidas = enUsoPrimero.slice(0, cupo.enUso);
  elegidas.push(
    ...ordenados
      .slice(enUsoPrimero.length)
      .slice(0, Math.min(cupo.resto, cupo.enUso - elegidas.length)),
  );
  return {
    items: elegidas.flatMap((grupo) => grupo.items),
    pendientes: ordenados.length - elegidas.length,
    cambiaronEnUso,
  };
}
