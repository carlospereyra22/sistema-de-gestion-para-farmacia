import { apiFetch } from "./api-fetch";
import { enFondo } from "./pedidos-de-pantalla";

// Ficha de venta en la PC (SISTEMA-177, decisión del usuario del 20/12/2026):
// todo el catálogo de la sucursal, sólo con lo necesario para vender, guardado
// en IndexedDB un registro por producto con índices por código y por el
// comienzo de cada palabra. Buscar lee el índice de una palabra y unos cientos
// de registros, nunca los 500.000; nada de esto vive en el estado de React.
// Se baja en segundo plano por partes y sólo las que cambiaron (versiones del
// servidor sacadas de `CatalogoCambio`).

const base = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1";

/** Lo que manda el servidor por producto (`catalog/ficha-de-venta.ts`). */
export type FichaDeVenta = {
  id: string;
  nombre: string;
  presentacion: string | null;
  concentracion: string | null;
  droga: string | null;
  marca: string | null;
  laboratorioId: string | null;
  categoriaId: string | null;
  codigos: string[];
  medicamento: boolean;
  generico: boolean;
  receta: boolean;
  unidad: string;
  divisor: number | null;
  abreEn: string | null;
  factor: number | null;
  activo: boolean;
  precio: string | null;
  disponible: number;
  /** Precio en cada lista que no es el Precio general (sólo donde tiene). */
  listas?: Record<string, string> | null;
};

/** Listas de la organización (sin el Precio general), para calcular precios sin conexión. */
export type ListaDeFicha = {
  id: string;
  name: string;
  fallbackPriceListId: string | null;
};
export type ListasDeFicha = {
  generalId: string | null;
  listas: ListaDeFicha[];
};

/** Lo que se guarda: la ficha con nombres de categoría y laboratorio y su texto. */
export type FichaGuardada = FichaDeVenta & {
  laboratorio: string | null;
  categoria: string | null;
  /** Texto normalizado: nombre, marca, laboratorio, droga, concentración, presentación y códigos. */
  texto: string;
};

export type DiccionarioDeFicha = {
  version: string;
  categorias: { id: string; name: string; path?: string }[];
  laboratorios: { id: string; name: string }[];
};

/** De dónde salen versiones y partes (la API; en los tests, un doble). */
export type FuenteDeFicha = {
  versiones(diccionario?: string): Promise<{
    partes: Record<string, string>;
    diccionario: { version: string } & Partial<DiccionarioDeFicha>;
    generalId?: string | null;
    listas?: ListaDeFicha[];
  }>;
  partes(partes: string[]): Promise<{
    versiones: Record<string, string | null>;
    productos: FichaDeVenta[];
  }>;
};

/** Misma normalización que la búsqueda del servidor (`texto_busqueda`). */
export const normalizarFicha = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es");

/** Largo de la clave del índice por palabra. */
const LARGO_PREFIJO = 4;

/** Comienzos de palabra que van al índice (sin repetir; palabras de 2 o más letras). */
export function prefijosDe(texto: string): string[] {
  return [
    ...new Set(
      texto
        .split(/\s+/)
        .filter((palabra) => palabra.length >= 2)
        .map((palabra) => palabra.slice(0, LARGO_PREFIJO)),
    ),
  ];
}

export function fichaParaGuardar(
  ficha: FichaDeVenta,
  diccionario?: Pick<DiccionarioDeFicha, "categorias" | "laboratorios">,
): FichaGuardada {
  const laboratorio =
    diccionario?.laboratorios.find((l) => l.id === ficha.laboratorioId)?.name ??
    null;
  const categoriaDato = diccionario?.categorias.find(
    (c) => c.id === ficha.categoriaId,
  );
  return {
    ...ficha,
    laboratorio,
    categoria: categoriaDato
      ? (categoriaDato.path ?? categoriaDato.name)
      : null,
    texto: normalizarFicha(
      [
        ficha.nombre,
        ficha.marca,
        laboratorio,
        ficha.droga,
        ficha.concentracion,
        ficha.presentacion,
        ...ficha.codigos,
      ]
        .filter(Boolean)
        .join(" "),
    ),
  };
}

/** Dónde se guarda la ficha: IndexedDB o, en los tests, memoria. */
export interface AlmacenDeFicha {
  versiones(base: string): Promise<Record<string, string>>;
  diccionario(base: string): Promise<DiccionarioDeFicha | undefined>;
  guardarDiccionario(base: string, valor: DiccionarioDeFicha): Promise<void>;
  listas(base: string): Promise<ListasDeFicha | undefined>;
  guardarListas(base: string, valor: ListasDeFicha): Promise<void>;
  /** Recorre todos los productos de la base (sólo sin conexión, para precios). */
  recorrer(
    base: string,
    visitar: (ficha: FichaGuardada) => void,
  ): Promise<void>;
  /** Reemplaza todos los productos de una parte y anota su versión. */
  reemplazarParte(
    base: string,
    parte: string,
    version: string,
    fichas: FichaGuardada[],
  ): Promise<void>;
  porCodigo(base: string, codigo: string): Promise<FichaGuardada | undefined>;
  porIds(base: string, ids: readonly string[]): Promise<FichaGuardada[]>;
  /**
   * Recorre los productos con una palabra que empieza con `prefijo`. Con
   * `exacto`, la clave del índice es justo esa (palabras de 4 letras o más).
   * `visitar` devuelve false para cortar.
   */
  recorrerPrefijo(
    base: string,
    prefijo: string,
    exacto: boolean,
    visitar: (ficha: FichaGuardada) => boolean,
  ): Promise<void>;
  /** Borra todo lo de las bases que empiezan con el prefijo (al cerrar sesión). */
  borrar(prefijoDeBase: string): Promise<void>;
}

export function almacenDeFichaEnMemoria(): AlmacenDeFicha {
  const fichas = new Map<string, Map<string, FichaGuardada>>();
  const versiones = new Map<string, Record<string, string>>();
  const diccionarios = new Map<string, DiccionarioDeFicha>();
  const listas = new Map<string, ListasDeFicha>();
  const de = (base: string) => {
    let mapa = fichas.get(base);
    if (!mapa) fichas.set(base, (mapa = new Map()));
    return mapa;
  };
  return {
    versiones: async (base) => ({ ...(versiones.get(base) ?? {}) }),
    diccionario: async (base) => diccionarios.get(base),
    guardarDiccionario: async (base, valor) => {
      diccionarios.set(base, valor);
    },
    listas: async (base) => listas.get(base),
    guardarListas: async (base, valor) => {
      listas.set(base, valor);
    },
    recorrer: async (base, visitar) => {
      for (const ficha of de(base).values()) visitar(ficha);
    },
    reemplazarParte: async (base, parte, version, nuevas) => {
      const mapa = de(base);
      for (const id of [...mapa.keys()])
        if (id.startsWith(parte)) mapa.delete(id);
      for (const ficha of nuevas) mapa.set(ficha.id, structuredClone(ficha));
      versiones.set(base, { ...(versiones.get(base) ?? {}), [parte]: version });
    },
    porCodigo: async (base, codigo) =>
      [...de(base).values()].find((f) => f.codigos.includes(codigo)),
    porIds: async (base, ids) =>
      ids.flatMap((id) => {
        const ficha = de(base).get(id);
        return ficha ? [ficha] : [];
      }),
    recorrerPrefijo: async (base, prefijo, exacto, visitar) => {
      const ordenadas = [...de(base).values()].sort((a, b) =>
        a.id.localeCompare(b.id),
      );
      for (const ficha of ordenadas) {
        const coincide = prefijosDe(ficha.texto).some((clave) =>
          exacto ? clave === prefijo : clave.startsWith(prefijo),
        );
        if (coincide && !visitar(ficha)) return;
      }
    },
    borrar: async (prefijo) => {
      for (const mapa of [fichas, versiones, diccionarios, listas])
        for (const clave of [...mapa.keys()])
          if (clave.startsWith(prefijo)) mapa.delete(clave);
    },
  };
}

// --- IndexedDB ---

const BASE_DE_DATOS = "gestion-ficha";
const PRODUCTOS = "productos";
const META = "meta";

type Registro = FichaGuardada & {
  /** base|id */
  k: string;
  /** base|parte */
  pa: string;
  /** base|código */
  cs: string[];
  /** base|comienzo de palabra */
  ws: string[];
};

function pedido<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function terminada(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function almacenDeFichaIndexedDb(): AlmacenDeFicha {
  let abierta: Promise<IDBDatabase> | undefined;
  const db = () => {
    abierta ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(BASE_DE_DATOS, 1);
      request.onupgradeneeded = () => {
        const base = request.result;
        const productos = base.createObjectStore(PRODUCTOS, { keyPath: "k" });
        productos.createIndex("parte", "pa");
        productos.createIndex("codigo", "cs", { multiEntry: true });
        productos.createIndex("palabra", "ws", { multiEntry: true });
        base.createObjectStore(META);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        abierta = undefined;
        reject(request.error);
      };
    });
    return abierta;
  };
  const leerMeta = async <T>(clave: string) => {
    const tx = (await db()).transaction(META, "readonly");
    return (await pedido(tx.objectStore(META).get(clave))) as T | undefined;
  };
  // Sin las claves de los índices: lo mismo que se guardó.
  const sinRegistro = (registro: Registro): FichaGuardada => {
    const ficha: Partial<Registro> = { ...registro };
    delete ficha.k;
    delete ficha.pa;
    delete ficha.cs;
    delete ficha.ws;
    return ficha as FichaGuardada;
  };
  return {
    versiones: async (base) =>
      (await leerMeta<Record<string, string>>(`${base}|versiones`)) ?? {},
    diccionario: (base) => leerMeta<DiccionarioDeFicha>(`${base}|diccionario`),
    guardarDiccionario: async (base, valor) => {
      const tx = (await db()).transaction(META, "readwrite");
      tx.objectStore(META).put(valor, `${base}|diccionario`);
      await terminada(tx);
    },
    listas: (base) => leerMeta<ListasDeFicha>(`${base}|listas`),
    guardarListas: async (base, valor) => {
      const tx = (await db()).transaction(META, "readwrite");
      tx.objectStore(META).put(valor, `${base}|listas`);
      await terminada(tx);
    },
    recorrer: async (base, visitar) => {
      const tx = (await db()).transaction(PRODUCTOS, "readonly");
      const cursor = tx
        .objectStore(PRODUCTOS)
        .openCursor(IDBKeyRange.bound(`${base}|`, `${base}|\uffff`));
      await new Promise<void>((resolve, reject) => {
        cursor.onerror = () => reject(cursor.error);
        cursor.onsuccess = () => {
          const actual = cursor.result;
          if (!actual) return resolve();
          visitar(sinRegistro(actual.value as Registro));
          actual.continue();
        };
      });
    },
    reemplazarParte: async (base, parte, version, fichas) => {
      const tx = (await db()).transaction([PRODUCTOS, META], "readwrite");
      const productos = tx.objectStore(PRODUCTOS);
      const viejas = await pedido(
        productos
          .index("parte")
          .getAllKeys(IDBKeyRange.only(`${base}|${parte}`)),
      );
      for (const clave of viejas) productos.delete(clave);
      for (const ficha of fichas)
        productos.put({
          ...ficha,
          k: `${base}|${ficha.id}`,
          pa: `${base}|${parte}`,
          cs: ficha.codigos.map((codigo) => `${base}|${codigo}`),
          ws: prefijosDe(ficha.texto).map((clave) => `${base}|${clave}`),
        } satisfies Registro);
      const meta = tx.objectStore(META);
      const clave = `${base}|versiones`;
      const actuales =
        ((await pedido(meta.get(clave))) as
          Record<string, string> | undefined) ?? {};
      meta.put({ ...actuales, [parte]: version }, clave);
      await terminada(tx);
    },
    porCodigo: async (base, codigo) => {
      const tx = (await db()).transaction(PRODUCTOS, "readonly");
      const registro = (await pedido(
        tx.objectStore(PRODUCTOS).index("codigo").get(`${base}|${codigo}`),
      )) as Registro | undefined;
      return registro ? sinRegistro(registro) : undefined;
    },
    porIds: async (base, ids) => {
      const tx = (await db()).transaction(PRODUCTOS, "readonly");
      const tabla = tx.objectStore(PRODUCTOS);
      const registros = await Promise.all(
        ids.map(
          (id) =>
            pedido(tabla.get(`${base}|${id}`)) as Promise<Registro | undefined>,
        ),
      );
      return registros.flatMap((r) => (r ? [sinRegistro(r)] : []));
    },
    recorrerPrefijo: async (base, prefijo, exacto, visitar) => {
      const tx = (await db()).transaction(PRODUCTOS, "readonly");
      const rango = exacto
        ? IDBKeyRange.only(`${base}|${prefijo}`)
        : IDBKeyRange.bound(`${base}|${prefijo}`, `${base}|${prefijo}\uffff`);
      const cursor = tx
        .objectStore(PRODUCTOS)
        .index("palabra")
        .openCursor(rango);
      const vistos = new Set<string>();
      await new Promise<void>((resolve, reject) => {
        cursor.onerror = () => reject(cursor.error);
        cursor.onsuccess = () => {
          const actual = cursor.result;
          if (!actual) return resolve();
          const registro = actual.value as Registro;
          // Con rango, un producto aparece una vez por cada palabra que coincide.
          if (!vistos.has(registro.k)) {
            vistos.add(registro.k);
            if (!visitar(sinRegistro(registro))) return resolve();
          }
          actual.continue();
        };
      });
    },
    borrar: async (prefijo) => {
      const tx = (await db()).transaction([PRODUCTOS, META], "readwrite");
      const rango = IDBKeyRange.bound(prefijo, `${prefijo}\uffff`);
      tx.objectStore(PRODUCTOS).delete(rango);
      tx.objectStore(META).delete(rango);
      await terminada(tx);
    },
  };
}

let almacenActual: AlmacenDeFicha | undefined;
export function almacenDeFicha(): AlmacenDeFicha {
  almacenActual ??=
    typeof indexedDB === "undefined"
      ? almacenDeFichaEnMemoria()
      : almacenDeFichaIndexedDb();
  return almacenActual;
}
/** Sólo para tests. */
export function usarAlmacenDeFicha(almacen: AlmacenDeFicha | undefined) {
  almacenActual = almacen;
}

/** La base de una ficha: usuario, organización y sucursal. */
export const baseDeFicha = (alcance: string, org: string, branchId: string) =>
  `${alcance}|${org}|${branchId}|`;

// --- Sincronizar ---

const enCurso = new Map<string, Promise<number>>();

/**
 * Baja las partes que cambiaron, de a 4 por pedido, una tanda por vez y sólo
 * cuando la pantalla no espera nada (SISTEMA-180: de a 8 y seguidas, cada
 * tanda ocupaba la API y demoraba hasta 2,8 s lo que pedía la pantalla). Devuelve
 * cuántas partes actualizó. Si ya hay una sincronización de esa base, espera
 * esa.
 */
const PARTES_POR_TANDA = 4;

export function sincronizarFicha(
  almacen: AlmacenDeFicha,
  base: string,
  fuente: FuenteDeFicha,
): Promise<number> {
  const actual = enCurso.get(base);
  if (actual) return actual;
  const tarea = (async () => {
    const [locales, diccionarioLocal] = await Promise.all([
      almacen.versiones(base),
      almacen.diccionario(base),
    ]);
    const remotas = await fuente.versiones(diccionarioLocal?.version);
    if (remotas.listas)
      await almacen.guardarListas(base, {
        generalId: remotas.generalId ?? null,
        listas: remotas.listas,
      });
    let diccionario = diccionarioLocal;
    const cambioDiccionario =
      !diccionarioLocal ||
      remotas.diccionario.version !== diccionarioLocal.version;
    if (
      cambioDiccionario &&
      remotas.diccionario.categorias &&
      remotas.diccionario.laboratorios
    ) {
      diccionario = {
        version: remotas.diccionario.version,
        categorias: remotas.diccionario.categorias,
        laboratorios: remotas.diccionario.laboratorios,
      };
      await almacen.guardarDiccionario(base, diccionario);
    }
    // Con otro diccionario (laboratorio o categoría renombrados) se rehacen
    // todas las partes: el texto de búsqueda lleva esos nombres.
    const cambiadas = Object.keys(remotas.partes).filter(
      (parte) =>
        (cambioDiccionario && diccionarioLocal !== undefined) ||
        locales[parte] !== remotas.partes[parte],
    );
    for (let i = 0; i < cambiadas.length; i += PARTES_POR_TANDA) {
      const tanda = cambiadas.slice(i, i + PARTES_POR_TANDA);
      const respuesta = await enFondo(() => fuente.partes(tanda), "baja");
      const porParte = new Map<string, FichaGuardada[]>(
        tanda.map((parte) => [parte, []]),
      );
      for (const producto of respuesta.productos)
        porParte
          .get(producto.id.slice(0, 2).toLowerCase())
          ?.push(fichaParaGuardar(producto, diccionario));
      for (const parte of tanda) {
        const version = respuesta.versiones[parte];
        // Sin versión (cambió en el medio): se pide en la próxima vuelta.
        if (version)
          await almacen.reemplazarParte(
            base,
            parte,
            version,
            porParte.get(parte)!,
          );
      }
    }
    return cambiadas.length;
  })().finally(() => enCurso.delete(base));
  enCurso.set(base, tarea);
  return tarea;
}

/** Versiones y partes de la ficha de la sucursal, de la API. */
export function fuenteDeFicha(
  token: string,
  organizationId: string,
  branchId: string,
): FuenteDeFicha {
  const pedir = async <T>(ruta: string, parametros: URLSearchParams) => {
    parametros.set("branchId", branchId);
    const response = await apiFetch(
      `${base}/organizations/${organizationId}/catalog/ficha/${ruta}?${parametros}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!response.ok)
      throw new Error("No se pudo actualizar la ficha de productos.");
    return (await response.json()) as T;
  };
  return {
    versiones: (diccionario) =>
      pedir(
        "versiones",
        new URLSearchParams(diccionario ? { diccionario } : {}),
      ),
    partes: (partes) =>
      pedir("partes", new URLSearchParams({ partes: partes.join(",") })),
  };
}

// --- Buscar ---

export type FiltrosDeFicha = {
  categoriaIds?: ReadonlySet<string>;
  soloConStock?: boolean;
  soloGenericos?: boolean;
  /** Incluir los inactivos en la sucursal (por defecto, no). */
  conInactivos?: boolean;
};

/** Candidatos que se leen como máximo para ordenar por nombre. */
const CANDIDATOS = 400;
const porNombre = new Intl.Collator("es");

/**
 * Busca en la ficha de la PC: un código escrito entero va directo al índice de
 * códigos; si no, cada palabra en cualquier orden, como el servidor. Lee el
 * índice de la palabra más larga y verifica las demás en el texto guardado.
 * Devuelve hasta `limite`, ordenados por nombre.
 */
export async function buscarEnFicha(
  almacen: AlmacenDeFicha,
  base: string,
  texto: string,
  filtros: FiltrosDeFicha = {},
  limite = 50,
): Promise<FichaGuardada[]> {
  const pasa = (ficha: FichaGuardada) =>
    (filtros.conInactivos || ficha.activo) &&
    (!filtros.soloConStock || ficha.disponible > 0) &&
    (!filtros.soloGenericos || ficha.generico) &&
    (!filtros.categoriaIds ||
      (ficha.categoriaId !== null &&
        filtros.categoriaIds.has(ficha.categoriaId)));
  const limpio = texto.trim();
  if (/^\S{4,}$/.test(limpio)) {
    const porCodigo = await almacen.porCodigo(base, limpio);
    if (porCodigo && pasa(porCodigo)) return [porCodigo];
  }
  const palabras = [
    ...new Set(normalizarFicha(limpio).split(/\s+/).filter(Boolean)),
  ];
  if (!palabras.length) return [];
  const guia = palabras.reduce((a, b) => (b.length > a.length ? b : a));
  const encontradas: FichaGuardada[] = [];
  await almacen.recorrerPrefijo(
    base,
    guia.slice(0, LARGO_PREFIJO),
    guia.length >= LARGO_PREFIJO,
    (ficha) => {
      if (palabras.every((p) => ficha.texto.includes(p)) && pasa(ficha))
        encontradas.push(ficha);
      return encontradas.length < CANDIDATOS;
    },
  );
  return encontradas
    .sort((a, b) => porNombre.compare(a.nombre, b.nombre))
    .slice(0, limite);
}

// --- Precios por lista sin conexión ---

/**
 * Precios con los que se cobra con una lista, calculados con la ficha de la PC
 * y la misma regla del servidor (`PriceListUpdates.effective`): la lista, su
 * lista de respaldo y el Precio general. Recorre la ficha: sólo se usa sin
 * conexión, cuando no hay una copia de esa lista (SISTEMA-177: ya no se
 * guardan los precios de todas las listas, 29 MB con 60.000 productos).
 */
export async function preciosDeListaEnFicha(
  almacen: AlmacenDeFicha,
  base: string,
  listaId: string,
) {
  const datos = await almacen.listas(base);
  const lista = datos?.listas.find((l) => l.id === listaId);
  const respaldo = lista?.fallbackPriceListId
    ? datos?.listas.find((l) => l.id === lista.fallbackPriceListId)
    : undefined;
  const prices: {
    productId: string;
    amountMinor: string | null;
    source: string;
  }[] = [];
  await almacen.recorrer(base, (ficha) => {
    if (!ficha.activo) return;
    const deLista = lista ? ficha.listas?.[lista.id] : undefined;
    const deRespaldo = respaldo ? ficha.listas?.[respaldo.id] : undefined;
    prices.push({
      productId: ficha.id,
      amountMinor: deLista ?? deRespaldo ?? ficha.precio,
      source:
        deLista !== undefined
          ? lista!.name
          : deRespaldo !== undefined
            ? respaldo!.name
            : "Precio general",
    });
  });
  return { listName: lista?.name ?? "Precio general", prices };
}
