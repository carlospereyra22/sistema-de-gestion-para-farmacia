import {
  compactKey,
  nameKey,
  type CatalogItemForRefresh,
} from "./medicine-catalog";

// Listas completas de precios de venta al público, de un solo pedido cada una
// (SISTEMA-166): SIAFAR, de la Confederación Farmacéutica Argentina, el
// vademécum de IOMA y el buscador de la Federación de Educadores Bonaerenses
// (FEB). Ver docs/MEDICINE_CATALOG.md.

export const FUENTE_LISTAS = "listas";
export const LISTAS = {
  ioma: {
    nombre: "IOMA",
    url: "https://sistemas.ioma.gba.gov.ar/vademecum/",
  },
  siafar: { nombre: "SIAFAR", url: "https://siafar.com/precios/pdf/" },
  feb: {
    nombre: "FEB",
    url: "https://feb.org.ar/buscador-de-medicamentos/",
  },
} as const;
export type Lista = keyof typeof LISTAS;

export type FilaLista = {
  nombre: string;
  presentacion: string;
  laboratorio: string;
  priceMinor: number;
  /** Sólo FEB, que la escribe como el padrón: "amoxicilina+sulbactam". */
  droga?: string;
};

// SIAFAR corta los nombres largos.
const LARGO_NOMBRE = 25;
const LARGO_PRESENTACION = 24;
const LARGO_LABORATORIO = 15;
const MAX_SUBA = 2;
/** Diferencias menores a un peso son redondeo: el padrón no trae centavos. */
const REDONDEO_MINOR = 100n;
const esIgual = (a: bigint, b: bigint) =>
  a - b < REDONDEO_MINOR && b - a < REDONDEO_MINOR;
const MIN_COMPARADAS = 20;
const MAX_DISCREPANCIA = 0.3;

/** Letras que el PDF trae en otra codificación: "NI¥OS", "UNGšENTO". */
const LETRAS: Record<string, string> = {
  "¥": "Ñ",
  "£": "ú",
  à: "Ó",
  š: "Ü",
  µ: "Á",
  ÿ: " ",
};
const CELDA = /BT ([\d.]+) [\d.]+ Td \(((?:\\.|[^\\)])*)\) Tj ET/g;
const PRECIO = /^\d{1,3}(?:\.\d{3})*,\d{2}$/;

/**
 * El PDF guarda cada celda como texto con su posición, sin comprimir. Cada
 * renglón empieza en la columna de la droga.
 */
export function parseSiafar(pdf: Uint8Array): FilaLista[] {
  const texto = new TextDecoder("windows-1252").decode(pdf);
  if (!texto.startsWith("%PDF")) throw new Error("SIAFAR no devolvió un PDF.");
  const filas: FilaLista[] = [];
  let fila: string[] = [];
  for (const [, x, crudo] of texto.matchAll(CELDA)) {
    const posicion = Number(x);
    const valor = crudo!
      .replace(/\\([\\()])/g, "$1")
      .replace(/[¥£àšµÿ]/g, (letra) => LETRAS[letra]!)
      .trim();
    if (posicion < 100) fila = [];
    else if (posicion < 240) fila[0] = valor;
    else if (posicion < 340) fila[1] = valor;
    else if (posicion < 420) fila[2] = valor;
    // Más a la derecha está el precio para afiliados de PAMI, que no se usa.
    else if (posicion < 510 && PRECIO.test(valor) && fila[0])
      filas.push({
        nombre: fila[0],
        presentacion: fila[1] ?? "",
        laboratorio: fila[2] ?? "",
        priceMinor: Number(valor.replace(/\D/g, "")),
      });
  }
  return filas;
}

/** El vademécum público de IOMA: `precio_venta` es el precio al público. */
export function parseIoma(respuesta: unknown): FilaLista[] {
  const datos = (respuesta as { data?: unknown } | null)?.data;
  if (!Array.isArray(datos)) throw new Error("IOMA no devolvió su lista.");
  const texto = (valor: unknown) =>
    typeof valor === "string" ? valor.trim() : "";
  return (datos as Record<string, unknown>[]).flatMap((fila) => {
    const nombre = texto(fila.producto);
    const precio = fila.precio_venta;
    if (!nombre || typeof precio !== "number" || !(precio > 0)) return [];
    return [
      {
        nombre,
        presentacion: texto(fila.presentacion),
        laboratorio: texto(fila.laboratorio),
        priceMinor: Math.round(precio * 100),
      },
    ];
  });
}

/**
 * El buscador de FEB: una fila por medicamento con su precio de lista, sin
 * centavos ni laboratorio. Lo que sigue en la fila es la cobertura del afiliado.
 */
export function parseFeb(html: string): FilaLista[] {
  const texto = (celda: string) =>
    celda
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
  return html.split("<tr").flatMap((fila) => {
    const [droga, nombre, presentacion, precio] = [
      ...fila.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g),
    ].map((celda) => texto(celda[1]!));
    const valor = /^PRECIO DE LISTA: ?\$ ?(\d{1,3}(?:\.\d{3})*,\d{2})$/.exec(
      precio ?? "",
    )?.[1];
    const priceMinor = Number(valor?.replace(/\D/g, "") ?? 0);
    return nombre && priceMinor > 0
      ? [
          {
            nombre,
            presentacion: presentacion!,
            laboratorio: "",
            priceMinor,
            droga: droga!,
          },
        ]
      : [];
  });
}

/** Con el largo justo del corte no se sabe si el texto está entero. */
const estaEntera = (fila: FilaLista) =>
  fila.nombre.length !== LARGO_NOMBRE &&
  fila.presentacion.length !== LARGO_PRESENTACION;
const agrupar = <T>(filas: T[], claveDe: (fila: T) => string) => {
  const grupos = new Map<string, T[]>();
  for (const fila of filas) {
    const propia = claveDe(fila);
    const grupo = grupos.get(propia);
    if (grupo) grupo.push(fila);
    else grupos.set(propia, [fila]);
  }
  return grupos;
};

export type ContraPadron = {
  name: string;
  priceUpdatedAt: Date | null;
  atrasada: boolean;
};

/** Precios del padrón que la lista también trae, y si los tiene más viejos. */
export function compararConPadron(
  oficiales: {
    name: string;
    presentation: string;
    priceMinor: bigint;
    priceUpdatedAt: Date | null;
  }[],
  filas: FilaLista[],
): ContraPadron[] {
  const porClave = agrupar(filas, (fila) =>
    clave(fila.nombre, fila.presentacion),
  );
  return oficiales.flatMap((item) => {
    const propias = porClave.get(clave(item.name, item.presentation));
    if (!propias) return [];
    const mayor = BigInt(Math.max(...propias.map((fila) => fila.priceMinor)));
    return [
      {
        name: item.name,
        priceUpdatedAt: item.priceUpdatedAt,
        atrasada: mayor < item.priceMinor && !esIgual(mayor, item.priceMinor),
      },
    ];
  });
}

const clave = (nombre: string, presentacion: string) =>
  nameKey(
    nombre.slice(0, LARGO_NOMBRE),
    presentacion.slice(0, LARGO_PRESENTACION),
  );
const claveLaboratorio = (nombre: string) =>
  compactKey(nombre.slice(0, LARGO_LABORATORIO));

const palabras = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .match(/\d+(?:[.,]\d+)?|[a-z]+/g) ?? [];
const UNIDADES = new Set(["mg", "mcg", "g", "ml", "ui", "x", "u", "de", "por"]);

const soloNombre = (nombre: string) => nameKey(nombre, "");
const signosMas = (nombre: string) =>
  nombre.slice(0, LARGO_NOMBRE).split("+").length;
/** Marca sin la dosis: "SEPTICIDE 500" y "SEPTICIDE" son la misma. */
const marca = (nombre: string) =>
  palabras(nombre.slice(0, LARGO_NOMBRE))
    .filter((palabra) => !/\d/.test(palabra))
    .join("");
/** Todas las dosis y cantidades, estén en el nombre o en la presentación. */
const medidas = (nombre: string, presentacion: string) =>
  [
    ...new Set(
      palabras(`${nombre} ${presentacion.slice(0, LARGO_PRESENTACION)}`)
        .filter((palabra) => /\d/.test(palabra))
        .map((palabra) => Number(palabra.replace(",", "."))),
    ),
  ]
    .sort((a, b) => a - b)
    .join("|");
const formas = (presentacion: string) =>
  palabras(presentacion)
    .filter((palabra) => !/\d/.test(palabra) && !UNIDADES.has(palabra))
    .map((palabra) => palabra.slice(0, 3));

export type PlanLista<T> = {
  /** Confirmadas o con suba: toman el precio de la lista. */
  aplicar: { item: T; priceMinor: bigint; rowKey: string }[];
  cambiadas: number;
  enlazadas: number;
  /** La lista tiene un precio menor: está atrasada y no se usa. */
  atrasadas: number;
  /**
   * El precio guardado vino de Precios de Remedios, que entregó datos falsos,
   * y la lista da uno menor: decide AlfaBeta.
   */
  discutidas: T[];
  /**
   * Precios distintos que se toman sólo si se prueba que la lista ya tiene el
   * último cambio (`listaProbada`): los heredados de Precios de Remedios y las
   * subas de lo leído en AlfaBeta.
   */
  porProbar: { item: T; priceMinor: bigint; rowKey: string }[];
  /** Más del doble: no se aplica sin que AlfaBeta lo confirme. */
  dudosas: number;
  saltos: { item: T; priceMinor: bigint }[];
  sospechosa: boolean;
};

/**
 * Cruza una lista con las fichas que el padrón no trae. Coinciden con él en el
 * 97 % (SIAFAR), el 99,9 % (IOMA) y el 95 % (FEB, con uno o dos días de atraso),
 * y casi siempre que difieren es porque están atrasadas: nunca bajan un precio. A lo leído de AlfaBeta sólo lo confirman.
 */
export function planLista<
  T extends Pick<
    CatalogItemForRefresh,
    | "name"
    | "presentation"
    | "laboratory"
    | "priceSource"
    | "priceMinor"
    | "sourceRowKey"
  >,
>(
  items: T[],
  filas: FilaLista[],
  /** El resto de la base: para saber si un nombre es único y de quién es cada renglón. */
  resto: Pick<CatalogItemForRefresh, "name" | "presentation">[] = [],
): PlanLista<T> {
  const porClave = agrupar(filas, (fila) =>
    clave(fila.nombre, fila.presentacion),
  );
  const porCompleta = agrupar(filas.filter(estaEntera), (fila) =>
    nameKey(fila.nombre, fila.presentacion),
  );
  const porMarca = agrupar(filas, (fila) => marca(fila.nombre));
  /**
   * Mismo remedio escrito distinto: marca, dosis, cantidad y forma iguales, y
   * además el mismo precio. Con eso queda enlazado a ese renglón.
   */
  const escritoDistinto = (item: T) => {
    const propias = medidas(item.name, item.presentation);
    const forma = formas(item.presentation);
    const iguales = (porMarca.get(marca(item.name)) ?? []).filter(
      (fila) =>
        esIgual(BigInt(fila.priceMinor), item.priceMinor) &&
        signosMas(fila.nombre) === signosMas(item.name) &&
        medidas(fila.nombre, fila.presentacion) === propias &&
        formas(fila.presentacion).some((una) => forma.includes(una)),
    );
    const renglones = new Set(
      iguales.map((fila) => clave(fila.nombre, fila.presentacion)),
    );
    return renglones.size === 1 ? iguales : [];
  };
  const porNombre = agrupar(filas, (fila) => soloNombre(fila.nombre));
  const enLaBase = agrupar(
    [...items, ...resto].map(({ name }) => name),
    soloNombre,
  );
  /**
   * Único con ese nombre en la base y en la lista, con la presentación escrita
   * de otra forma (SISTEMA-168). Si el precio difiere tienen que coincidir las
   * medidas y la forma; si es el mismo, alcanza con una de las dos. Contra el
   * padrón acertó en todos los casos.
   */
  const unicoConEseNombre = (item: T) => {
    const propio = soloNombre(item.name);
    const suyas = porNombre.get(propio) ?? [];
    const [fila] = suyas;
    if (
      !fila ||
      suyas.length > 1 ||
      enLaBase.get(propio)!.length > 1 ||
      // Cortado: podría ser otro que empieza igual.
      fila.nombre.length === LARGO_NOMBRE
    )
      return [];
    const mismasMedidas =
      medidas(fila.nombre, fila.presentacion) ===
      medidas(item.name, item.presentation);
    const forma = formas(item.presentation);
    const mismaForma = formas(fila.presentacion).some((una) =>
      forma.includes(una),
    );
    return esIgual(BigInt(fila.priceMinor), item.priceMinor)
      ? mismasMedidas || mismaForma
        ? [fila]
        : []
      : mismasMedidas && mismaForma
        ? [fila]
        : [];
  };
  const conRenglonPropio = new Set(
    [...items, ...resto].map((item) => clave(item.name, item.presentation)),
  );
  /**
   * El renglón lleva el nombre exacto de otra ficha de la base: es de ella
   * (SISTEMA-171). "IBU 400 blíster x 10" había tomado el de "IBU 400 x 10".
   */
  const esDeOtra = (item: T, renglon: string) =>
    renglon !== clave(item.name, item.presentation) &&
    conRenglonPropio.has(renglon);
  const repetidas = agrupar(items, (item) =>
    clave(item.name, item.presentation),
  );
  const repetidasCompletas = agrupar(items, (item) =>
    nameKey(item.name, item.presentation),
  );
  const plan: PlanLista<T> = {
    aplicar: [],
    cambiadas: 0,
    enlazadas: 0,
    atrasadas: 0,
    discutidas: [],
    porProbar: [],
    dudosas: 0,
    saltos: [],
    sospechosa: false,
  };
  let comparadas = 0;
  for (const item of items) {
    const propia = clave(item.name, item.presentation);
    const completa = nameKey(item.name, item.presentation);
    const exactas = porCompleta.get(completa);
    let candidatas = exactas ?? porClave.get(propia) ?? [];
    const cruzada =
      item.priceSource === FUENTE_LISTAS && esDeOtra(item, item.sourceRowKey);
    if (!candidatas.length) {
      if (item.priceSource === FUENTE_LISTAS && !cruzada)
        candidatas = porClave.get(item.sourceRowKey) ?? [];
      if (!candidatas.length) candidatas = escritoDistinto(item);
      if (!candidatas.length) candidatas = unicoConEseNombre(item);
      if (
        candidatas.some((fila) =>
          esDeOtra(item, clave(fila.nombre, fila.presentacion)),
        )
      )
        candidatas = [];
    }
    const distintos = new Set(candidatas.map((fila) => fila.priceMinor));
    // Nombre repetido o cortado: además tiene que coincidir el laboratorio.
    const todas = candidatas;
    const iguales = exactas
      ? repetidasCompletas.get(completa)
      : repetidas.get(propia);
    if (distintos.size > 1 || iguales!.length > 1)
      candidatas = candidatas.filter(
        (fila) =>
          fila.laboratorio !== "" &&
          claveLaboratorio(fila.laboratorio) ===
            claveLaboratorio(item.laboratory),
      );
    // Sin laboratorio en la lista: el renglón con su mismo precio es el suyo.
    if (!candidatas.length)
      candidatas = todas.filter(
        (fila) =>
          fila.laboratorio === "" &&
          esIgual(BigInt(fila.priceMinor), item.priceMinor),
      );
    const precios = new Set(candidatas.map((fila) => fila.priceMinor));
    if (precios.size !== 1) continue;
    const precio = BigInt([...precios][0]!);
    if (precio <= 0n || item.priceMinor <= 0n) continue;
    comparadas += 1;
    const diferencia = precio - item.priceMinor;
    const igual = esIgual(precio, item.priceMinor);
    const rowKey = clave(candidatas[0]!.nombre, candidatas[0]!.presentacion);
    const ratio = Number(precio) / Number(item.priceMinor);
    if (
      !igual &&
      ratio <= MAX_SUBA &&
      ratio >= 1 / MAX_SUBA &&
      (item.priceSource === "alfabeta"
        ? diferencia > 0n
        : item.priceSource === "preciosderemedios" && diferencia < 0n)
    )
      plan.porProbar.push({ item, priceMinor: precio, rowKey });
    if (!igual && item.priceSource === "alfabeta") {
      if (diferencia < 0n) plan.atrasadas += 1;
      else if (ratio > MAX_SUBA) plan.saltos.push({ item, priceMinor: precio });
      continue;
    }
    // El precio guardado era de otro medicamento: vale el de su renglón.
    const corrige = cruzada && rowKey === propia;
    if (!igual && diferencia < 0n && !corrige) {
      plan.atrasadas += 1;
      if (item.priceSource === "preciosderemedios") plan.discutidas.push(item);
      continue;
    }
    if (ratio > MAX_SUBA) {
      plan.dudosas += 1;
      plan.saltos.push({ item, priceMinor: precio });
      continue;
    }
    if (!igual) plan.cambiadas += 1;
    if (item.priceSource !== FUENTE_LISTAS) plan.enlazadas += 1;
    plan.aplicar.push({
      item,
      priceMinor: igual ? item.priceMinor : precio,
      rowKey,
    });
  }
  plan.sospechosa =
    comparadas >= MIN_COMPARADAS &&
    (plan.atrasadas + plan.dudosas) / comparadas > MAX_DISCREPANCIA;
  if (plan.sospechosa) {
    plan.aplicar = [];
    plan.discutidas = [];
    plan.porProbar = [];
    plan.saltos = [];
  }
  return plan;
}

/** El mismo medicamento con el nombre o la presentación de otra forma. */
function mismoEscritoDistinto(
  item: Pick<CatalogItemForRefresh, "name" | "presentation" | "priceMinor">,
  fila: FilaLista,
): boolean {
  if (
    marca(item.name) !== marca(fila.nombre) ||
    signosMas(item.name) !== signosMas(fila.nombre)
  )
    return false;
  const forma = formas(fila.presentacion);
  const mismasMedidas =
    medidas(item.name, item.presentation) ===
    medidas(fila.nombre, fila.presentacion);
  const mismaForma = formas(item.presentation).some((una) =>
    forma.includes(una),
  );
  const mismoPrecio = esIgual(BigInt(fila.priceMinor), item.priceMinor);
  return (
    (mismasMedidas && (mismaForma || mismoPrecio)) ||
    (mismaForma &&
      mismoPrecio &&
      soloNombre(item.name) === soloNombre(fila.nombre))
  );
}

/** Más que esto de la lista sin estar en la base: no es la lista de siempre. */
const MAX_NUEVOS = 0.2;

/**
 * Medicamentos de la lista que la base no tiene (SISTEMA-169), una fila por
 * cada uno. Los que la base ya tiene escritos de otra forma no se repiten: los
 * enlazados a ese renglón y los que no tienen uno propio en la lista y
 * coinciden en marca, dosis y cantidad, con la misma forma o el mismo precio; o
 * en nombre, forma y precio.
 */
export function medicamentosQueFaltan(
  base: Pick<
    CatalogItemForRefresh,
    "name" | "presentation" | "priceMinor" | "priceSource" | "sourceRowKey"
  >[],
  filas: FilaLista[],
): FilaLista[] {
  const completa = (fila: FilaLista) => nameKey(fila.nombre, fila.presentacion);
  const renglones = agrupar(filas, completa);
  const enLaBase = new Set(
    base.map((item) => nameKey(item.name, item.presentation)),
  );
  const enlazados = new Set(
    base
      .filter(
        (item) =>
          item.priceSource === FUENTE_LISTAS &&
          item.sourceRowKey !== clave(item.name, item.presentation),
      )
      .map((item) => item.sourceRowKey),
  );
  const sinRenglon = agrupar(
    base.filter(
      (item) => !renglones.has(nameKey(item.name, item.presentation)),
    ),
    (item) => marca(item.name),
  );
  const yaEsta = (fila: FilaLista) =>
    enlazados.has(clave(fila.nombre, fila.presentacion)) ||
    (sinRenglon.get(marca(fila.nombre)) ?? []).some((item) =>
      mismoEscritoDistinto(item, fila),
    );
  const faltan = [...renglones].flatMap(([propia, iguales]) => {
    // Dos precios para el mismo nombre: no se sabe cuál es cuál.
    const precios = new Set(iguales.map((fila) => fila.priceMinor));
    const fila = iguales[0]!;
    return enLaBase.has(propia) || precios.size > 1 || yaEsta(fila)
      ? []
      : [fila];
  });
  return faltan.length > renglones.size * MAX_NUEVOS ? [] : faltan;
}

/** Una lista entera lista para buscar por nombre (SISTEMA-170). */
export type ListaParaBuscar = {
  filas: { fila: FilaLista; palabras: string[] }[];
  /** Precios de cada nombre: con más de uno no se sabe cuál es cuál. */
  precios: Map<string, Set<number>>;
};

export function prepararBusqueda(filas: FilaLista[]): ListaParaBuscar {
  const precios = new Map<string, Set<number>>();
  const unicas = new Map<string, FilaLista>();
  for (const fila of filas) {
    const propia = nameKey(fila.nombre, fila.presentacion);
    precios.set(
      propia,
      (precios.get(propia) ?? new Set()).add(fila.priceMinor),
    );
    unicas.set(`${propia}|${fila.priceMinor}`, fila);
  }
  return {
    precios,
    filas: [...unicas.values()].map((fila) => ({
      fila,
      palabras: palabras(
        `${fila.nombre} ${fila.presentacion} ${fila.droga ?? ""}`,
      ),
    })),
  };
}

/**
 * Filas con todas las palabras buscadas, en el nombre, la presentación o la
 * droga. Los números tienen que ser iguales: "400" no trae 4000. Primero los
 * nombres que empiezan con lo buscado.
 */
export function buscarEnLista(
  { filas }: ListaParaBuscar,
  texto: string,
  limite: number,
): FilaLista[] {
  const buscadas = palabras(texto);
  if (!buscadas.length) return [];
  const empieza = (fila: FilaLista) =>
    palabras(fila.nombre).join(" ").startsWith(buscadas.join(" ")) ? 0 : 1;
  return filas
    .filter((una) =>
      buscadas.every((buscada) =>
        una.palabras.some((palabra) =>
          /^\d/.test(buscada) ? palabra === buscada : palabra.includes(buscada),
        ),
      ),
    )
    .map(({ fila }) => ({ fila, orden: empieza(fila) }))
    .sort(
      (a, b) =>
        a.orden - b.orden ||
        a.fila.nombre.localeCompare(b.fila.nombre, "es") ||
        a.fila.presentacion.localeCompare(b.fila.presentacion, "es"),
    )
    .slice(0, limite)
    .map(({ fila }) => fila);
}

/**
 * La ficha de la base de una fila, si se sabe cuál es: la de igual nombre, la
 * enlazada a ese renglón o la única escrita de otra forma. Ante la duda,
 * ninguna.
 */
export function fichaDeLaFila<
  T extends Pick<
    CatalogItemForRefresh,
    "name" | "presentation" | "priceMinor" | "priceSource" | "sourceRowKey"
  >,
>(
  fila: FilaLista,
  fichas: T[],
  precios: ListaParaBuscar["precios"],
): T | undefined {
  const propia = nameKey(fila.nombre, fila.presentacion);
  const mismoPrecio = (item: T) =>
    esIgual(BigInt(fila.priceMinor), item.priceMinor);
  const iguales = fichas.filter(
    (item) => nameKey(item.name, item.presentation) === propia,
  );
  if (iguales.length) {
    const seguras =
      iguales.length > 1 || (precios.get(propia)?.size ?? 0) > 1
        ? iguales.filter(mismoPrecio)
        : iguales;
    return seguras.length === 1 ? seguras[0] : undefined;
  }
  const renglon = clave(fila.nombre, fila.presentacion);
  // Las que tienen su propio renglón en la lista no son ésta.
  const otras = fichas.filter(
    (item) => !precios.has(nameKey(item.name, item.presentation)),
  );
  const enlazadas = otras.filter(
    (item) =>
      item.priceSource === FUENTE_LISTAS && item.sourceRowKey === renglon,
  );
  const distintas = enlazadas.length
    ? enlazadas
    : otras.filter((item) => mismoEscritoDistinto(item, fila));
  return distintas.length === 1 ? distintas[0] : undefined;
}
