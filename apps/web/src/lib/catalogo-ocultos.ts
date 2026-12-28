/**
 * Productos del catálogo online (SISTEMA-163): la vista de lo que la farmacia
 * sacó. La regla la aplica la API; acá sólo se arma el texto y las listas.
 */

export type ElegidosOcultos = {
  productos: { id: string; nombre: string }[];
  categorias: { id: string; nombre: string }[];
  laboratorios: { id: string; nombre: string }[];
  blisteres: boolean;
};

const cuenta = (n: number, uno: string, varios: string) =>
  `${n.toLocaleString("es-AR")} ${n === 1 ? uno : varios}`;

/** Una línea para la tarjeta: qué queda afuera del catálogo. */
export function resumenDeOcultos(
  elegidos: ElegidosOcultos,
  cantidadBlisteres: number,
): string {
  const partes = [
    elegidos.categorias.length
      ? cuenta(elegidos.categorias.length, "categoría", "categorías")
      : "",
    elegidos.laboratorios.length
      ? cuenta(elegidos.laboratorios.length, "laboratorio", "laboratorios")
      : "",
    elegidos.productos.length
      ? cuenta(elegidos.productos.length, "producto", "productos")
      : "",
    elegidos.blisteres && cantidadBlisteres
      ? cuenta(
          cantidadBlisteres,
          "blíster de caja abierta",
          "blísteres de cajas abiertas",
        )
      : "",
  ].filter(Boolean);
  if (!partes.length) return "Se muestran todos los productos.";
  const ultima = partes.pop();
  return `Ocultás ${partes.length ? `${partes.join(", ")} y ${ultima}` : ultima}.`;
}

export type CategoriaDelArbol = {
  id: string;
  name: string;
  parentId?: string | null;
};

type ProductoParaOcultar = {
  id: string;
  name: string;
  presentation: string | null;
  brand?: string | null;
  barcodes: { code: string }[];
  category: { id: string; name: string } | null;
  laboratory: { id: string; name: string } | null;
  splitTargetProductId?: string | null;
};

function hijasDe(categorias: readonly CategoriaDelArbol[]) {
  const hijas = new Map<string, string[]>();
  for (const { id, parentId } of categorias)
    if (parentId) hijas.set(parentId, [...(hijas.get(parentId) ?? []), id]);
  return hijas;
}

/**
 * Cada categoría oculta con todas sus subcategorías, como hace la API: devuelve
 * de cada una el nombre de la categoría elegida que la oculta.
 */
export function categoriasOcultas(
  categorias: readonly CategoriaDelArbol[],
  elegidas: readonly { id: string; nombre: string }[],
): Map<string, string> {
  const hijas = hijasDe(categorias);
  const ocultas = new Map<string, string>();
  for (const { id, nombre } of elegidas) {
    const pendientes = [id];
    for (let actual = pendientes.pop(); actual; actual = pendientes.pop()) {
      if (ocultas.has(actual)) continue;
      ocultas.set(actual, nombre);
      pendientes.push(...(hijas.get(actual) ?? []));
    }
  }
  return ocultas;
}

/** Las categorías como árbol: cada madre seguida de sus hijas, con su nivel. */
export function enOrdenDeArbol<T extends CategoriaDelArbol>(
  categorias: readonly T[],
): { categoria: T; nivel: number }[] {
  const ids = new Set(categorias.map(({ id }) => id));
  const hijas = new Map<string, T[]>();
  const raices: T[] = [];
  for (const categoria of categorias) {
    const madre = categoria.parentId;
    if (madre && ids.has(madre))
      hijas.set(madre, [...(hijas.get(madre) ?? []), categoria]);
    else raices.push(categoria);
  }
  const porNombre = (a: T, b: T) => a.name.localeCompare(b.name, "es-AR");
  const orden: { categoria: T; nivel: number }[] = [];
  const vistas = new Set<string>();
  const recorrer = (lista: T[], nivel: number) => {
    for (const categoria of [...lista].sort(porNombre)) {
      if (vistas.has(categoria.id)) continue;
      vistas.add(categoria.id);
      orden.push({ categoria, nivel });
      recorrer(hijas.get(categoria.id) ?? [], nivel + 1);
    }
  };
  recorrer(raices, 0);
  return orden;
}

/** La categoría y todas las que cuelgan de ella. */
export function subarbol(
  categorias: readonly CategoriaDelArbol[],
  id: string,
): Set<string> {
  return new Set(categoriasOcultas(categorias, [{ id, nombre: "" }]).keys());
}

/** Cuántos productos tiene cada categoría, contando sus subcategorías. */
export function productosPorCategoria(
  categorias: readonly CategoriaDelArbol[],
  productos: readonly ProductoParaOcultar[],
): Map<string, number> {
  const propios = new Map<string, number>();
  for (const { category } of productos)
    if (category) propios.set(category.id, (propios.get(category.id) ?? 0) + 1);
  return sumarPorArbol(categorias, propios);
}

/**
 * Lo propio de cada categoría sumado a sus antecesoras: los conteos llegan del
 * servidor sin las subcategorías (SISTEMA-180).
 */
export function sumarPorArbol(
  categorias: readonly CategoriaDelArbol[],
  propios: ReadonlyMap<string, number>,
): Map<string, number> {
  const padre = new Map(categorias.map((c) => [c.id, c.parentId ?? null]));
  const total = new Map<string, number>();
  for (const [id, cantidad] of propios) {
    // Sube por el árbol sumando a cada antecesora (con tope por si hay ciclos).
    let actual: string | null | undefined = id;
    for (let vueltas = 0; actual && vueltas < 50; vueltas += 1) {
      total.set(actual, (total.get(actual) ?? 0) + cantidad);
      actual = padre.get(actual);
    }
  }
  return total;
}

/** Los productos que salen de abrir una caja (el blíster de la caja x100). */
export function blisteresDe(
  productos: readonly ProductoParaOcultar[],
): Set<string> {
  return new Set(
    productos.flatMap(({ splitTargetProductId }) =>
      splitTargetProductId ? [splitTargetProductId] : [],
    ),
  );
}

export type ReglasDeOcultos = {
  productos: ReadonlySet<string>;
  categorias: ReadonlyMap<string, string>;
  laboratorios: ReadonlyMap<string, string>;
  blisteres: ReadonlySet<string>;
};

/** Por qué un producto no se ve en el catálogo, o null si se ve. */
export function motivoOculto(
  producto: ProductoParaOcultar,
  reglas: ReglasDeOcultos,
  /** Las palabras del rubro: el nombre elegido queda como está. */
  t: (texto: string) => string = (texto) => texto,
): string | null {
  if (reglas.productos.has(producto.id)) return "Oculto";
  const categoria = producto.category
    ? reglas.categorias.get(producto.category.id)
    : undefined;
  if (categoria !== undefined) return `Oculto por la categoría ${categoria}`;
  const laboratorio = producto.laboratory
    ? reglas.laboratorios.get(producto.laboratory.id)
    : undefined;
  if (laboratorio !== undefined)
    return `${t("Oculto por el laboratorio")} ${laboratorio}`;
  if (reglas.blisteres.has(producto.id)) return "Blíster de caja abierta";
  return null;
}

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es-AR");

/** Búsqueda por palabras, sin acentos: todas tienen que aparecer. */
export function coincide(
  busqueda: string,
  partes: readonly (string | null | undefined)[],
): boolean {
  const palabras = normalizar(busqueda).trim().split(/\s+/).filter(Boolean);
  if (!palabras.length) return true;
  const texto = normalizar(partes.filter(Boolean).join(" "));
  return palabras.every((palabra) => texto.includes(palabra));
}

/** Lo que se busca de un producto: nombre, presentación, marca y códigos. */
export function textoDelProducto(producto: ProductoParaOcultar): string[] {
  return [
    producto.name,
    producto.presentation ?? "",
    producto.brand ?? "",
    producto.laboratory?.name ?? "",
    ...producto.barcodes.map(({ code }) => code),
  ];
}

/** Para comparar con lo guardado y saber si hay cambios sin guardar. */
export function firmaDeOcultos(elegidos: ElegidosOcultos): string {
  const ids = (lista: { id: string }[]) =>
    lista
      .map(({ id }) => id)
      .sort()
      .join(",");
  return [
    ids(elegidos.productos),
    ids(elegidos.categorias),
    ids(elegidos.laboratorios),
    elegidos.blisteres ? "1" : "0",
  ].join("|");
}
