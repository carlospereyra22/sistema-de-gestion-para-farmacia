/**
 * Filtros del catálogo (SISTEMA-124): viven en la dirección (?q=&categoria=...)
 * para que un banner lleve a "los productos de Bayer" y ese link se pueda
 * compartir o volver atrás con el navegador.
 */

/**
 * Categoría, laboratorio, oferta y productos pueden traer uno o varios ids
 * separados por coma: un banner puede llevar a varios (SISTEMA-125).
 */
export type Filtros = {
  q: string;
  categoria: string;
  laboratorio: string;
  oferta: string;
  productos: string;
};

export const SIN_FILTROS: Filtros = {
  q: "",
  categoria: "",
  laboratorio: "",
  oferta: "",
  productos: "",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Hasta 50 ids válidos, sin repetir (como los destinos de un banner). */
const id = (valor: string | null) =>
  [
    ...new Set(
      (valor ?? "")
        .split(",")
        .map((parte) => parte.trim())
        .filter((parte) => UUID.test(parte)),
    ),
  ]
    .slice(0, 50)
    .join(",");

/** Los ids de un filtro (vacío: ninguno). */
export const idsDe = (valor: string) => (valor ? valor.split(",") : []);

/**
 * Cómo se lee un filtro en su etiqueta: "Bayer", "Bayer y Roemmers" o
 * "Bayer, Roemmers y 3 más". Null si no se conoce ninguno.
 */
export function nombresDe(
  lista: readonly { id: string; name: string }[],
  valor: string,
): string | null {
  const nombres = idsDe(valor)
    .map((buscado) => lista.find((item) => item.id === buscado)?.name)
    .filter((nombre): nombre is string => Boolean(nombre));
  if (!nombres.length) return null;
  if (nombres.length === 1) return nombres[0]!;
  if (nombres.length === 2) return `${nombres[0]} y ${nombres[1]}`;
  return `${nombres[0]}, ${nombres[1]} y ${nombres.length - 2} más`;
}

/** El filtro incluye ese id. */
export const incluye = (valor: string, buscado: string) =>
  idsDe(valor).includes(buscado);

export function leerFiltros(params: URLSearchParams): Filtros {
  return {
    q: (params.get("q") ?? "").trim().slice(0, 80),
    categoria: id(params.get("categoria")),
    laboratorio: id(params.get("laboratorio")),
    oferta: id(params.get("oferta")),
    productos: id(params.get("productos")),
  };
}

/** Parámetros de la dirección: sólo los filtros que tienen algo. */
export function paramsDeFiltros(filtros: Filtros): URLSearchParams {
  const params = new URLSearchParams();
  for (const clave of [
    "q",
    "categoria",
    "laboratorio",
    "oferta",
    "productos",
  ] as const)
    if (filtros[clave].trim()) params.set(clave, filtros[clave].trim());
  return params;
}

export const hayFiltros = (filtros: Filtros) =>
  Object.values(filtros).some((valor) => valor.trim());

/**
 * A dónde lleva un banner: el filtro que arma, con uno o varios ids
 * (SISTEMA-125). Todas las ofertas y un producto solo no son filtros: los abre
 * la página de productos.
 */
export function filtrosDeDestino(destino: {
  tipo:
    "OFFER" | "LABORATORY" | "CATEGORY" | "SEARCH" | "ALL_OFFERS" | "PRODUCT";
  valor: string | null;
  valores?: string[];
}): Filtros {
  const ids = (
    destino.valores?.length
      ? destino.valores
      : destino.valor
        ? [destino.valor]
        : []
  ).join(",");
  return {
    ...SIN_FILTROS,
    ...(destino.tipo === "OFFER" ? { oferta: ids } : {}),
    ...(destino.tipo === "LABORATORY" ? { laboratorio: ids } : {}),
    ...(destino.tipo === "CATEGORY" ? { categoria: ids } : {}),
    ...(destino.tipo === "PRODUCT" ? { productos: ids } : {}),
    ...(destino.tipo === "SEARCH" ? { q: destino.valor ?? "" } : {}),
  };
}

export type NodoCategoria = {
  /** Vacío si el nodo es sólo un padre sin productos propios. */
  id: string;
  nombre: string;
  hijos: NodoCategoria[];
};

/**
 * Árbol de categorías a partir de las rutas que manda la API
 * ("Dermocosmética › Solares"). Un padre sin productos propios aparece igual
 * para agrupar, sin id.
 */
export function arbolDeCategorias(
  categorias: readonly { id: string; name: string }[],
): NodoCategoria[] {
  const raiz: NodoCategoria[] = [];
  const ordenadas = [...categorias].sort(
    (a, b) => a.name.split(" › ").length - b.name.split(" › ").length,
  );
  for (const categoria of ordenadas) {
    const partes = categoria.name.split(" › ").map((p) => p.trim());
    let nivel = raiz;
    partes.forEach((parte, indice) => {
      let nodo = nivel.find((n) => n.nombre === parte);
      if (!nodo) {
        nodo = { id: "", nombre: parte, hijos: [] };
        nivel.push(nodo);
      }
      if (indice === partes.length - 1) nodo.id = categoria.id;
      nivel = nodo.hijos;
    });
  }
  const ordenar = (nodos: NodoCategoria[]) => {
    nodos.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    nodos.forEach((n) => ordenar(n.hijos));
    return nodos;
  };
  return ordenar(raiz);
}

/** El nodo o alguno de sus hijos es la categoría elegida (para abrirlo). */
export function contieneCategoria(nodo: NodoCategoria, id: string): boolean {
  return (
    Boolean(id) &&
    (nodo.id === id || nodo.hijos.some((h) => contieneCategoria(h, id)))
  );
}

/** Sin tildes y en minúsculas: "Dermocosmética" se encuentra con "dermocosmetica". */
export const normalizarBusqueda = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Categorías cuya ruta completa ("Dermocosmética › Solares") tiene el texto
 * buscado, ordenadas por nombre (buscador de la columna, SISTEMA-124).
 */
export function buscarCategorias<T extends { name: string }>(
  categorias: readonly T[],
  busqueda: string,
): T[] {
  const texto = normalizarBusqueda(busqueda.trim());
  if (!texto) return [];
  return categorias
    .filter((c) => normalizarBusqueda(c.name).includes(texto))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}
