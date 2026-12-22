import { apiFetch } from "./api-fetch";
import { sesionDeCopias, verificarSesionDeCopias } from "./sesion-de-copias";
import type { Avance } from "./avance-copia";
import {
  ritmoDeCopia,
  enFondo,
  cederAntesDeGuardar,
} from "./pedidos-de-pantalla";

// Ficha de venta en la PC (SISTEMA-177, decisión del usuario del 20/12/2026):
// todo el catálogo de la sucursal, sólo con lo necesario para vender, guardado
// en IndexedDB en bloques chicos con índices por código y comienzo de palabra.
// Buscar verifica los productos de los bloques candidatos. No se carga el
// índice entero en React. Las copias anteriores conservan una fila por ficha.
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
  /** Ausente en las copias anteriores a SISTEMA-181. */
  completa?: boolean;
  idCopia?: string;
  diccionarioEnCurso?: string;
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

type Nombres = Pick<DiccionarioDeFicha, "categorias" | "laboratorios">;

function prepararNombres(diccionario?: Nombres) {
  return {
    laboratorios: new Map(diccionario?.laboratorios.map((l) => [l.id, l.name])),
    categorias: new Map(
      diccionario?.categorias.map((c) => [c.id, c.path ?? c.name]),
    ),
  };
}

export function fichaParaGuardar(
  ficha: FichaDeVenta,
  diccionario?: Nombres,
): FichaGuardada {
  return completarFicha(ficha, prepararNombres(diccionario));
}

function completarFicha(
  ficha: FichaDeVenta,
  nombres: ReturnType<typeof prepararNombres>,
): FichaGuardada {
  const laboratorio =
    nombres.laboratorios.get(ficha.laboratorioId ?? "") ?? null;
  return {
    ...ficha,
    laboratorio,
    categoria: nombres.categorias.get(ficha.categoriaId ?? "") ?? null,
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

type ClavesDeFicha = {
  /** base|id */
  k: string;
  /** base|parte */
  pa: string;
  /** base|código */
  cs: string[];
  /** base|comienzo de palabra */
  ws: string[];
};

type Registro = ClavesDeFicha & (FichaGuardada | { fichas: FichaGuardada[] });

// Cada entrada de índice cuesta una escritura. Dentro de un bloque un
// prefijo común se indexa una sola vez. Se verifica la coincidencia exacta
// en cada ficha al leer. Los bloques nunca cruzan el límite de una parte.
const POR_BLOQUE = 128;
export function* bloquesDeFicha(
  prefijo: string,
  parte: string,
  fichas: readonly FichaGuardada[],
) {
  const ordenadas = [...fichas].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  for (let i = 0; i < ordenadas.length; i += POR_BLOQUE) {
    const grupo = ordenadas.slice(i, i + POR_BLOQUE);
    const palabras = new Set<string>();
    const codigos = new Set<string>();
    for (const ficha of grupo) {
      for (const clave of prefijosDe(ficha.texto))
        palabras.add(prefijo + "|" + clave);
      for (const codigo of ficha.codigos) codigos.add(prefijo + "|" + codigo);
    }
    yield {
      k: prefijo + "|" + grupo[0]!.id,
      pa: prefijo + "|" + parte,
      cs: [...codigos],
      ws: [...palabras],
      fichas: grupo,
    } satisfies Registro;
  }
}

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
  // La aplicación anterior sólo conoce las claves de producto individual.
  // Usar otro espacio de metadatos evita que tome bloques por productos.
  // Sólo se asigna al iniciar una copia nueva, nunca al consultar o renovar.
  const espacio = async (tx: IDBTransaction, base: string, crear = false) => {
    const meta = tx.objectStore(META);
    const nueva = base + "|bloques";
    if (await pedido(meta.getKey(nueva + "|direccion"))) return nueva;
    if (
      !crear ||
      (await pedido(meta.getKey(base + "|versiones"))) ||
      (await pedido(meta.getKey(base + "|direccion")))
    )
      return base;
    const numero = Number((await pedido(meta.get("siguienteDireccion"))) ?? 1);
    if (!Number.isSafeInteger(numero) || numero < 1)
      throw new Error("Dirección local inválida.");
    meta.put(numero + 1, "siguienteDireccion");
    meta.put("|" + numero, nueva + "|direccion");
    return nueva;
  };
  const leerMeta = async <T>(base: string, campo: string) => {
    const tx = (await db()).transaction(META, "readonly");
    const clave = await espacio(tx, base);
    return (await pedido(tx.objectStore(META).get(clave + "|" + campo))) as
      T | undefined;
  };
  const direccion = async (tx: IDBTransaction, base: string) => {
    const clave = await espacio(tx, base);
    const prefijo =
      ((await pedido(tx.objectStore(META).get(clave + "|direccion"))) as
        string | undefined) ?? clave;
    return {
      clave,
      prefijo,
      bloques: clave !== base,
      tabla: tx.objectStore(PRODUCTOS),
    };
  };
  const lectura = async (base: string) =>
    direccion((await db()).transaction([PRODUCTOS, META], "readonly"), base);
  const contenido = (registro: Registro): FichaGuardada[] => {
    if ("fichas" in registro) return registro.fichas;
    const ficha: FichaGuardada & Partial<ClavesDeFicha> = { ...registro };
    delete ficha.k;
    delete ficha.pa;
    delete ficha.cs;
    delete ficha.ws;
    return [ficha];
  };
  return {
    versiones: async (base) =>
      (await leerMeta<Record<string, string>>(base, "versiones")) ?? {},
    diccionario: (base) => leerMeta<DiccionarioDeFicha>(base, "diccionario"),
    guardarDiccionario: async (base, valor) => {
      const tx = (await db()).transaction(META, "readwrite");
      tx.objectStore(META).put(
        valor,
        (await espacio(tx, base)) + "|diccionario",
      );
      await terminada(tx);
    },
    listas: (base) => leerMeta<ListasDeFicha>(base, "listas"),
    guardarListas: async (base, valor) => {
      const tx = (await db()).transaction(META, "readwrite");
      const meta = tx.objectStore(META);
      const clave = await espacio(tx, base, valor.completa === false);
      meta.put(valor, clave + "|listas");
      await terminada(tx);
    },
    recorrer: async (base, visitar) => {
      const { tabla, prefijo, bloques } = await lectura(base);
      const cantidad = bloques ? 4 : 500;
      // Mantener la misma lectura transaccional. Un evento por cada
      // producto tardaba segundos en los catálogos grandes.
      let desde = prefijo + "|";
      const hasta = desde + "\uffff";
      for (;;) {
        const tanda: Registro[] = await pedido(
          tabla.getAll(IDBKeyRange.bound(desde, hasta, true), cantidad),
        );
        for (const registro of tanda)
          for (const ficha of contenido(registro)) visitar(ficha);
        if (tanda.length < cantidad) break;
        desde = tanda[tanda.length - 1]!.k;
      }
    },
    reemplazarParte: async (base, parte, version, fichas) => {
      const tx = (await db()).transaction([PRODUCTOS, META], "readwrite");
      const productos = tx.objectStore(PRODUCTOS);
      const {
        prefijo,
        bloques,
        clave: espacioActual,
      } = await direccion(tx, base);
      const viejas = await pedido(
        productos
          .index("parte")
          .getAllKeys(IDBKeyRange.only(`${prefijo}|${parte}`)),
      );
      try {
        for (const clave of viejas) productos.delete(clave);
        if (bloques) {
          for (const bloque of bloquesDeFicha(prefijo, parte, fichas))
            productos.put(bloque);
        } else
          for (const ficha of fichas)
            productos.put({
              ...ficha,
              k: `${prefijo}|${ficha.id}`,
              pa: `${prefijo}|${parte}`,
              cs: ficha.codigos.map((codigo) => `${prefijo}|${codigo}`),
              ws: prefijosDe(ficha.texto).map((clave) => `${prefijo}|${clave}`),
            } satisfies Registro);
        const meta = tx.objectStore(META);
        const clave = espacioActual + "|versiones";
        const actuales =
          ((await pedido(meta.get(clave))) as
            Record<string, string> | undefined) ?? {};
        meta.put({ ...actuales, [parte]: version }, clave);
      } catch (error) {
        // Un error sincrónico al clonar un bloque no aborta por sí solo
        // los borrados que ya se enviaron a IndexedDB.
        try {
          tx.abort();
        } catch {
          /* La transacción ya terminó. */
        }
        throw error;
      }
      await terminada(tx);
    },
    porCodigo: async (base, codigo) => {
      const { tabla, prefijo } = await lectura(base);
      const registro = (await pedido(
        tabla.index("codigo").get(`${prefijo}|${codigo}`),
      )) as Registro | undefined;
      return (
        registro && contenido(registro).find((f) => f.codigos.includes(codigo))
      );
    },
    porIds: async (base, ids) => {
      const { tabla, prefijo, bloques } = await lectura(base);
      if (bloques) {
        // El primer id ordenado da la clave del bloque. Localizar la clave
        // inmediatamente anterior o igual y leer una sola vez cada bloque.
        const pedidos = new Set(ids);
        const resultado = new Map<string, FichaGuardada>();
        const claves = await Promise.all(
          [...pedidos].map(async (id) => {
            const rango = IDBKeyRange.bound(prefijo + "|", prefijo + "|" + id);
            return (await pedido(tabla.openKeyCursor(rango, "prev")))
              ?.primaryKey;
          }),
        );
        for (const clave of new Set(claves)) {
          if (clave === undefined) continue;
          const registro: Registro = await pedido(tabla.get(clave));
          for (const ficha of contenido(registro))
            if (pedidos.has(ficha.id)) resultado.set(ficha.id, ficha);
        }
        return ids.flatMap((id) => resultado.get(id) ?? []);
      }
      const registros = await Promise.all(
        ids.map(
          (id) =>
            pedido(tabla.get(`${prefijo}|${id}`)) as Promise<
              Registro | undefined
            >,
        ),
      );
      return registros.flatMap((r) => (r ? contenido(r) : []));
    },
    recorrerPrefijo: async (base, prefijo, exacto, visitar) => {
      const { tabla, prefijo: raiz } = await lectura(base);
      const rango = exacto
        ? IDBKeyRange.only(`${raiz}|${prefijo}`)
        : IDBKeyRange.bound(`${raiz}|${prefijo}`, `${raiz}|${prefijo}\uffff`);
      const cursor = tabla.index("palabra").openCursor(rango);
      const vistos = new Set<string>();
      await new Promise<void>((resolve, reject) => {
        cursor.onerror = () => reject(cursor.error);
        cursor.onsuccess = () => {
          const actual = cursor.result;
          if (!actual) return resolve();
          const registro = actual.value as Registro;
          // Con rango, un producto aparece una vez por cada palabra que coincide.
          const palabra = String(actual.key).slice(raiz.length + 1);
          for (const ficha of contenido(registro)) {
            if (vistos.has(ficha.id)) continue;
            if (
              "fichas" in registro &&
              !prefijosDe(ficha.texto).includes(palabra)
            )
              continue;
            vistos.add(ficha.id);
            if (!visitar(ficha)) return resolve();
          }
          actual.continue();
        };
      });
    },
    borrar: async (prefijo) => {
      const tx = (await db()).transaction([PRODUCTOS, META], "readwrite");
      const rango = IDBKeyRange.bound(prefijo, `${prefijo}\uffff`);
      const tabla = tx.objectStore(PRODUCTOS);
      const meta = tx.objectStore(META);
      const claves = await pedido(meta.getAllKeys(rango));
      for (const clave of claves) {
        if (typeof clave !== "string" || !clave.endsWith("|direccion"))
          continue;
        const corta = (await pedido(meta.get(clave))) as string;
        if (!/^\|[1-9]\d*$/.test(corta)) continue;
        tabla.delete(IDBKeyRange.bound(corta + "|", corta + "|\uffff"));
      }
      tabla.delete(rango);
      meta.delete(rango);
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

/** Un escritor por base. La ficha sólo habilita precios una vez confirmadas
 * todas sus partes, las listas y el diccionario de esa sincronización. */

export function sincronizarFicha(
  almacen: AlmacenDeFicha,
  base: string,
  fuente: FuenteDeFicha,
  avance?: Avance,
): Promise<number> {
  const sesion = sesionDeCopias();
  const actual = enCurso.get(sesion + "|" + base);
  if (actual) return actual;
  const clave = sesion + "|" + base;
  const ejecutar = async () => {
    const [locales, diccionarioLocal, listasLocales] = await Promise.all([
      almacen.versiones(base),
      almacen.diccionario(base),
      almacen.listas(base),
    ]);
    verificarSesionDeCopias(sesion);
    const remotas = await enFondo(
      () => fuente.versiones(diccionarioLocal?.version),
      "baja",
    );
    verificarSesionDeCopias(sesion);
    const listas = {
      generalId: remotas.generalId ?? null,
      listas: remotas.listas ?? [],
    };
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
    } else if (cambioDiccionario)
      throw new Error("Falta el diccionario de la ficha.");
    // Con otro diccionario (laboratorio o categoría renombrados) se rehacen
    // todas las partes: el texto de búsqueda lleva esos nombres.
    const cambiadas = Object.keys(remotas.partes).filter(
      (parte) =>
        (cambioDiccionario && diccionarioLocal !== undefined) ||
        (listasLocales?.completa === false &&
          listasLocales.diccionarioEnCurso !== remotas.diccionario.version) ||
        locales[parte] !== remotas.partes[parte],
    );
    if (
      !cambiadas.length &&
      !cambioDiccionario &&
      listasLocales?.completa &&
      listasLocales.generalId === listas.generalId &&
      JSON.stringify(listasLocales.listas) === JSON.stringify(listas.listas)
    )
      return 0;
    const idCopia = Date.now() + "-" + Math.random();
    await almacen.guardarListas(base, {
      ...listas,
      idCopia,
      completa: false,
      diccionarioEnCurso: remotas.diccionario.version,
    });
    const nombres = prepararNombres(diccionario);
    const ritmo = ritmoDeCopia();
    const total = Object.keys(remotas.partes).length;
    const hechas = total - cambiadas.length;
    avance?.(hechas, total);
    // Mientras se escribe en IndexedDB se puede bajar UNA tanda más.
    // El pedido sigue en la cola compartida y siempre se consume en orden.
    // Si falla el disco se descarta el resultado anticipado sin escribirlo.
    const ctrl = new AbortController();
    function preparar(i: number) {
      const tanda = cambiadas.slice(i, i + ritmo.cantidad());
      if (!tanda.length) return;
      verificarSesionDeCopias(sesion);
      const descargar = enFondo(async () => {
        ctrl.signal.throwIfAborted();
        const inicio = performance.now();
        const resultado = await fuente.partes(tanda);
        ritmo.medir(performance.now() - inicio, resultado.productos.length);
        return resultado;
      }, "baja");
      // Podría rechazar antes de que termine el guardado anterior.
      void descargar.catch(() => {});
      return { tanda, descargar };
    }
    try {
      let i = 0;
      let siguiente = preparar(0);
      while (siguiente) {
        const { tanda, descargar } = siguiente;
        const respuesta = await descargar;
        await cederAntesDeGuardar();
        siguiente = preparar(i + tanda.length);
        const porParte = new Map<string, FichaGuardada[]>(
          tanda.map((parte) => [parte, []]),
        );
        for (const producto of respuesta.productos)
          porParte
            .get(producto.id.slice(0, 2).toLowerCase())
            ?.push(completarFicha(producto, nombres));
        for (const parte of tanda) {
          verificarSesionDeCopias(sesion);
          const version = respuesta.versiones[parte];
          if (!version)
            throw new Error("Falta una parte de la ficha de venta.");
          await almacen.reemplazarParte(
            base,
            parte,
            version,
            porParte.get(parte)!,
          );
        }
        i += tanda.length;
        avance?.(hechas + i, total);
      }
    } finally {
      ctrl.abort();
    }
    verificarSesionDeCopias(sesion);
    if (cambioDiccionario && diccionario)
      await almacen.guardarDiccionario(base, diccionario);
    verificarSesionDeCopias(sesion);
    await almacen.guardarListas(base, { ...listas, idCopia, completa: true });
    return cambiadas.length;
  };
  const iniciar = async (): Promise<number> =>
    typeof navigator !== "undefined" && navigator.locks
      ? await navigator.locks.request("gestion-ficha:" + base, ejecutar)
      : ejecutar();
  const tarea = iniciar().finally(() => enCurso.delete(clave));
  enCurso.set(clave, tarea);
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
  const incompleta = () =>
    new Error(
      "La copia de precios está incompleta. Volvé a conectarte para terminarla.",
    );
  // Las versiones anteriores descargaban siempre las 256 partes.
  if (
    !datos ||
    datos.completa === false ||
    (datos.completa === undefined &&
      Object.keys(await almacen.versiones(base)).length !== 256)
  )
    throw incompleta();
  const lista = datos.listas.find((l) => l.id === listaId);
  if (listaId && listaId !== datos.generalId && !lista) throw incompleta();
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
  const finales = await almacen.listas(base);
  if (
    !finales ||
    finales.completa === false ||
    finales.idCopia !== datos.idCopia
  )
    throw incompleta();
  return { listName: lista?.name ?? "Precio general", prices };
}
