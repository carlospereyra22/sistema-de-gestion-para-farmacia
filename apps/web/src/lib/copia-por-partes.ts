import { almacenLocal } from "./almacen-local";
import { SinConexionError } from "./api-fetch";
import { sesionDeCopias, verificarSesionDeCopias } from "./sesion-de-copias";
import type { Avance } from "./avance-copia";
import {
  enFondo,
  ritmoDeCopia,
  cederAntesDeGuardar,
} from "./pedidos-de-pantalla";

// Copia por partes en la PC (SISTEMA-74, generalizada en SISTEMA-77 para el
// stock). El servidor divide una lista grande en 256 partes (por los dos
// primeros caracteres de un id), cada una con una versión que resume su
// contenido. La PC guarda cada parte en IndexedDB y, al actualizar, pide sólo
// las versiones (unos KB) y vuelve a bajar únicamente las partes que
// cambiaron. También es la copia sin conexión: sin internet se arma con las
// partes guardadas.

/** Partes por pedido, como acepta el servidor. */
export const PARTES_POR_PEDIDO = 32;

export type Versiones<X> = {
  partes: Record<string, string>;
  /** Datos que valen para todas las partes (el diccionario del catálogo). */
  extra?: X;
};

export type Partes<T> = {
  versiones: Record<string, string | null>;
  elementos: T[];
};

/** Cómo se pide, se reparte y se arma una lista por partes. */
export type ListaPorPartes<T, X, R> = {
  /** Clave en el almacén, bajo el usuario: se borra con el resto de su copia. */
  base: string;
  versiones(extraGuardado: X | undefined): Promise<Versiones<X>>;
  partes(partes: string[]): Promise<Partes<T>>;
  parteDe(elemento: T): string;
  armar(partes: Iterable<T[]>, extra: X | undefined): R | Promise<R>;
  /** El catálogo grande puede transformar y liberar cada parte al recibirla. */
  armarEnSerie?(partes: AsyncIterable<T[]>, extra: X | undefined): Promise<R>;
  /** Conservar sólo el último resultado de cada tipo al pasar de sucursal. */
  tipo?: "catalogo" | "stock" | "costos";
  /**
   * Si cambia, se vuelve a armar aunque no haya cambiado ninguna parte (el
   * stock depende del día: lotes que vencen).
   */
  vigencia?: () => string;
};

type Indice<X> = {
  version: 1 | 2;
  partes: Record<string, string>;
  extra?: X;
};

const lecturas = new Map<string, Promise<unknown>>();
const escrituras = new Map<string, Promise<boolean>>();
const enMemoria = new Map<
  string,
  { indice: string; vigencia: string; valor: unknown; tipo?: string }
>();
let origen: unknown;

function claveDeParte<X>(base: string, indice: Indice<X>, parte: string) {
  // Las versiones anteriores guardaban una única copia por parte.
  return (
    base +
    "p|" +
    parte +
    (indice.version === 1 ? "" : "|" + indice.partes[parte])
  );
}

/** Sólo se lee el índice publicado. Una escritura en curso nunca bloquea la lectura offline. */
async function leerPublicada<T, X, R>(
  lista: ListaPorPartes<T, X, R>,
): Promise<R> {
  const { base } = lista;
  const sesion = sesionDeCopias();
  const almacen = almacenLocal();
  if (origen !== almacen) {
    enMemoria.clear();
    origen = almacen;
  }
  for (let intento = 0; intento < 2; intento++) {
    const indice = await almacen.leer<Indice<X>>(base + "indice");
    if (!indice) break;
    const clave = JSON.stringify(indice);
    const vigencia = lista.vigencia?.() ?? "";
    const actual = enMemoria.get(base);
    if (actual?.indice === clave && actual.vigencia === vigencia)
      return actual.valor as R;
    let completa = false;
    async function* leerPartes(publicado: Indice<X>) {
      for (const id of Object.keys(publicado.partes)) {
        verificarSesionDeCopias(sesion);
        const elementos = await almacen.leer<T[]>(
          claveDeParte(base, publicado, id),
        );
        if (!elementos) return;
        yield elementos;
      }
      completa = true;
    }
    let valor: R;
    if (lista.armarEnSerie) {
      valor = await lista.armarEnSerie(leerPartes(indice), indice.extra);
    } else {
      const partes: T[][] = [];
      for await (const parte of leerPartes(indice)) partes.push(parte);
      if (!completa) continue;
      valor = await lista.armar(partes, indice.extra);
    }
    // Otra pestaña pudo publicar y limpiar la copia previa durante la lectura.
    if (!completa) continue;
    verificarSesionDeCopias(sesion);
    if (lista.tipo)
      for (const [anterior, entrada] of enMemoria)
        if (entrada.tipo === lista.tipo) enMemoria.delete(anterior);
    enMemoria.set(base, { indice: clave, vigencia, valor, tipo: lista.tipo });
    return valor;
  }
  throw new SinConexionError(
    "La copia de esta sucursal todavía no está completa. Volvé a conectarte para terminarla.",
  );
}

type OpcionesDeFondo = { avance?: Avance; prioridad?: "stock" | "baja" };

/**
 * El índice es el punto de publicación. Cada parte nueva tiene una clave propia,
 * así un corte conserva el índice anterior, incluso su diccionario. Las partes
 * ya escritas se aprovechan al reanudar. Se limpian las versiones huérfanas.
 */
async function actualizar<T, X, R>(
  lista: ListaPorPartes<T, X, R>,
  fondo: boolean,
  sesion: number,
  { avance, prioridad = "baja" }: OpcionesDeFondo,
): Promise<boolean> {
  verificarSesionDeCopias(sesion);
  const { base } = lista;
  const almacen = almacenLocal();
  const anterior = await almacen.leer<Indice<X>>(base + "indice");
  const pedirVersiones = () => {
    verificarSesionDeCopias(sesion);
    return lista.versiones(anterior?.extra);
  };
  const versiones = await (fondo
    ? enFondo(pedirVersiones, prioridad)
    : pedirVersiones());
  verificarSesionDeCopias(sesion);
  const indice: Indice<X> = {
    version: 2,
    partes: { ...versiones.partes },
    extra: versiones.extra ?? anterior?.extra,
  };
  const guardadas = new Set(await almacen.claves(base + "p|"));
  const claves = (i: Indice<X>) =>
    Object.keys(i.partes).map((p) => claveDeParte(base, i, p));
  const limpiar = async (vigentes: Set<string>) => {
    for (const clave of guardadas)
      if (!vigentes.has(clave)) {
        verificarSesionDeCopias(sesion);
        await almacen.borrar(clave);
        guardadas.delete(clave);
      }
  };
  await limpiar(
    new Set([...claves(indice), ...(anterior ? claves(anterior) : [])]),
  );
  const faltan = Object.keys(indice.partes).filter(
    (p) => !guardadas.has(claveDeParte(base, indice, p)),
  );
  const ritmo = ritmoDeCopia(PARTES_POR_PEDIDO);
  const total = Object.keys(indice.partes).length;
  const hechas = total - faltan.length;
  avance?.(hechas, total);
  for (let i = 0; i < faltan.length;) {
    const cantidad = fondo ? ritmo.cantidad() : PARTES_POR_PEDIDO;
    const tanda = faltan.slice(i, i + cantidad);
    const pedir = async () => {
      verificarSesionDeCopias(sesion);
      const inicio = performance.now();
      const datos = await lista.partes(tanda);
      ritmo.medir(
        performance.now() - inicio,
        datos.elementos.length,
        tanda.length,
      );
      return datos;
    };
    const respuesta = await (fondo ? enFondo(pedir, prioridad) : pedir());
    if (fondo) await cederAntesDeGuardar();
    verificarSesionDeCopias(sesion);
    const grupos = new Map(tanda.map((p) => [p, [] as T[]]));
    for (const elemento of respuesta.elementos)
      grupos.get(lista.parteDe(elemento))?.push(elemento);
    const entradas: [string, T[]][] = [];
    for (const [parte, elementos] of grupos) {
      const version = respuesta.versiones[parte];
      if (version === null) {
        delete indice.partes[parte];
        continue;
      }
      if (!version)
        throw new Error("Falta la versión de una parte de la copia.");
      indice.partes[parte] = version;
      entradas.push([claveDeParte(base, indice, parte), elementos]);
    }
    verificarSesionDeCopias(sesion);
    if (fondo && almacen.guardarTanda) await almacen.guardarTanda(entradas);
    else
      for (const [clave, elementos] of entradas) {
        verificarSesionDeCopias(sesion);
        await almacen.guardar(clave, elementos);
      }
    i += tanda.length;
    avance?.(hechas + i, total);
  }
  const cambio =
    !!faltan.length || JSON.stringify(anterior) !== JSON.stringify(indice);
  if (cambio) {
    verificarSesionDeCopias(sesion);
    await almacen.guardar(base + "indice", indice);
    enMemoria.delete(base);
    await limpiar(new Set(claves(indice)));
  }
  return cambio;
}

function escribir<T, X, R>(
  lista: ListaPorPartes<T, X, R>,
  fondo: boolean,
  opciones: OpcionesDeFondo = {},
) {
  const { base } = lista;
  const previa = escrituras.get(base);
  if (previa) return previa;
  const sesion = sesionDeCopias();
  const tarea = () => actualizar(lista, fondo, sesion, opciones);
  const iniciar = async (): Promise<boolean> =>
    typeof navigator !== "undefined" && navigator.locks
      ? await navigator.locks.request(
          "gestion-copia:" + base,
          { ifAvailable: !fondo },
          (bloqueo) => (bloqueo ? tarea() : Promise.resolve(false)),
        )
      : tarea();
  const promesa = iniciar().finally(() => {
    if (escrituras.get(base) === promesa) escrituras.delete(base);
  });
  escrituras.set(base, promesa);
  return promesa;
}

/** Lecturas y escrituras tienen tipos distintos, incluso para la misma base. */
export function copiaAlDia<T, X, R>(
  lista: ListaPorPartes<T, X, R>,
): Promise<R> {
  const { base } = lista;
  const previa = lecturas.get(base);
  if (previa) return previa as Promise<R>;
  const sesion = sesionDeCopias();
  const lectura = (async () => {
    if (!escrituras.has(base)) {
      try {
        await escribir(lista, false);
      } catch (error) {
        if (!(error instanceof SinConexionError)) throw error;
      }
    }
    verificarSesionDeCopias(sesion);
    const datos = await leerPublicada(lista);
    verificarSesionDeCopias(sesion);
    return datos;
  })().finally(() => {
    if (lecturas.get(base) === lectura) lecturas.delete(base);
  });
  lecturas.set(base, lectura);
  return lectura;
}

export function olvidarCopiasEnMemoria() {
  enMemoria.clear();
  lecturas.clear();
  escrituras.clear();
}

export function guardarAlDia<T, X, R>(
  lista: ListaPorPartes<T, X, R>,
  opciones?: OpcionesDeFondo,
): Promise<boolean> {
  return escribir(lista, true, opciones);
}
