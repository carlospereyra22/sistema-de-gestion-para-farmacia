import { Prisma } from "@prisma/client";

// Reglas de redondeo de precios (SISTEMA-184). Se aplican sólo al vender en
// Ventas: el precio guardado del producto y de las listas queda siempre exacto,
// así que apagar o borrar una regla devuelve el precio de siempre.
//
// Para cada producto manda una sola regla activa, la más puntual: la del
// producto, la de su laboratorio, la de su categoría (o la más cercana hacia
// arriba) y por último la de todo el catálogo.
//
// La pantalla hace la misma cuenta (web, lib/redondeo.ts), también sin
// conexión; al cobrar manda esta.

export const MODOS_REDONDEO = ["CERCANO", "ARRIBA", "ABAJO"] as const;
export type ModoRedondeo = (typeof MODOS_REDONDEO)[number];
export const ALCANCES_REDONDEO = [
  "TODO",
  "CATEGORIAS",
  "LABORATORIOS",
  "PRODUCTOS",
] as const;
export type AlcanceRedondeo = (typeof ALCANCES_REDONDEO)[number];
export const REDONDEO_CON_PVP = ["NO", "FRACCIONADOS", "TODOS"] as const;
export type RedondeoConPvp = (typeof REDONDEO_CON_PVP)[number];

export const PRECIO_MAXIMO_MINOR = 999_999_999_999;
/** Hasta $ 1.000.000 de paso. */
export const PASO_MAXIMO_MINOR = 100_000_000;
export const TRAMOS_MAXIMOS = 8;

/** Todo en centavos. */
export type TramoRedondeo = {
  /** Vale para los precios hasta este importe, inclusive; null: sin tope. */
  hasta: number | null;
  /** Múltiplo al que se lleva el precio: 10000 = de $ 100 en $ 100. */
  paso: number;
  modo: ModoRedondeo;
  /** Cómo termina dentro del paso: paso 10000 y 9000 = $ 90, $ 190, $ 290… */
  terminacion: number;
};

export type ReglaCargada = {
  id: string;
  organizationId: string;
  nombre: string;
  alcance: AlcanceRedondeo;
  redondea: boolean;
  tramos: TramoRedondeo[];
  conPvp: RedondeoConPvp;
  todasLasListas: boolean;
  productos: string[];
  laboratorios: string[];
  /** Con las subcategorías que la heredan ya incluidas. */
  categorias: string[];
};

export type ProductoARedondear = {
  id?: string | null;
  categoryId: string | null;
  laboratoryId: string | null;
  externalReferenceSource: string | null;
  externalReferenceName: string | null;
  priceDivisor: number | null;
};

export type ContextoDelPrecio = {
  /** El precio es del Precio general (y no de otra lista). */
  general: boolean;
};

const PISO = (a: bigint, b: bigint) => {
  const q = a / b;
  return a % b !== 0n && a < 0n ? q - 1n : q;
};

/**
 * El precio redondeado según su tramo. Queda igual si ningún tramo lo alcanza,
 * si es cero o si el resultado daría cero o pasaría el máximo: el redondeo
 * nunca regala un producto barato.
 */
export function redondear(
  precio: bigint,
  tramos: readonly TramoRedondeo[],
): bigint {
  if (precio <= 0n) return precio;
  const tramo = tramos.find(
    (t) => t.hasta === null || precio <= BigInt(t.hasta),
  );
  if (!tramo) return precio;
  const paso = BigInt(tramo.paso);
  const terminacion = BigInt(tramo.terminacion);
  const resto = precio - terminacion;
  const veces =
    tramo.modo === "CERCANO"
      ? PISO(2n * resto + paso, 2n * paso)
      : tramo.modo === "ARRIBA"
        ? -PISO(-resto, paso)
        : PISO(resto, paso);
  const resultado = veces * paso + terminacion;
  return resultado <= 0n || resultado > BigInt(PRECIO_MAXIMO_MINOR)
    ? precio
    : resultado;
}

/** La regla que manda para un producto, o undefined si ninguna lo alcanza. */
export function reglaDelProducto(
  reglas: readonly ReglaCargada[],
  producto: Pick<ProductoARedondear, "id" | "categoryId" | "laboratoryId">,
): ReglaCargada | undefined {
  const { id, laboratoryId, categoryId } = producto;
  return (
    (id
      ? reglas.find(
          (r) => r.alcance === "PRODUCTOS" && r.productos.includes(id),
        )
      : undefined) ??
    (laboratoryId
      ? reglas.find(
          (r) =>
            r.alcance === "LABORATORIOS" &&
            r.laboratorios.includes(laboratoryId),
        )
      : undefined) ??
    (categoryId
      ? reglas.find(
          (r) =>
            r.alcance === "CATEGORIAS" && r.categorias.includes(categoryId),
        )
      : undefined) ??
    reglas.find((r) => r.alcance === "TODO")
  );
}

/** La regla que cambia este precio, o undefined si queda como está. */
export function reglaQueRedondea(
  reglas: readonly ReglaCargada[],
  producto: ProductoARedondear,
  contexto: ContextoDelPrecio,
): ReglaCargada | undefined {
  const regla = reglaDelProducto(reglas, producto);
  if (!regla?.redondea) return undefined;
  if (!contexto.general && !regla.todasLasListas) return undefined;
  if (
    producto.externalReferenceSource &&
    producto.externalReferenceName &&
    (regla.conPvp === "NO" ||
      (regla.conPvp === "FRACCIONADOS" && producto.priceDivisor == null))
  )
    return undefined;
  return regla;
}

export function precioRedondeado(
  reglas: readonly ReglaCargada[],
  producto: ProductoARedondear,
  precio: bigint,
  contexto: ContextoDelPrecio,
): bigint {
  const regla = reglaQueRedondea(reglas, producto, contexto);
  return regla ? redondear(precio, regla.tramos) : precio;
}

/** Qué está mal en los tramos, o null. */
export function problemaDeTramos(
  tramos: readonly TramoRedondeo[],
): string | null {
  if (!tramos.length) return "Agregá al menos un redondeo.";
  if (tramos.length > TRAMOS_MAXIMOS)
    return `Se pueden cargar hasta ${TRAMOS_MAXIMOS} tramos de precio.`;
  let anterior = 0;
  for (const [i, tramo] of tramos.entries()) {
    if (
      !Number.isSafeInteger(tramo.paso) ||
      tramo.paso < 1 ||
      tramo.paso > PASO_MAXIMO_MINOR
    )
      return "Cada redondeo tiene que ser mayor a $ 0 y de hasta $ 1.000.000.";
    if (!MODOS_REDONDEO.includes(tramo.modo))
      return "Modo de redondeo inválido.";
    if (
      !Number.isSafeInteger(tramo.terminacion) ||
      tramo.terminacion < 0 ||
      tramo.terminacion >= tramo.paso
    )
      return "La terminación tiene que ser menor que el redondeo.";
    if (tramo.hasta === null) {
      if (i !== tramos.length - 1)
        return "Sólo el último tramo puede quedar sin tope.";
    } else if (
      !Number.isSafeInteger(tramo.hasta) ||
      tramo.hasta <= anterior ||
      tramo.hasta > PRECIO_MAXIMO_MINOR
    )
      return "Los tramos van de menor a mayor precio, sin repetir el tope.";
    else anterior = tramo.hasta;
  }
  return null;
}

// ── Lectura ──

type Cliente = Pick<Prisma.TransactionClient, "$queryRaw">;

type FilaRegla = Omit<
  ReglaCargada,
  "productos" | "laboratorios" | "categorias"
> & {
  productos: string[] | null;
  laboratorios: string[] | null;
  categorias: string[] | null;
};

/** Reglas activas de las empresas, con las subcategorías ya resueltas. */
export async function cargarReglas(
  db: Cliente,
  organizationId?: string,
): Promise<ReglaCargada[]> {
  const deLaEmpresa = organizationId
    ? Prisma.sql`AND r."organizationId" = ${organizationId}::uuid`
    : Prisma.empty;
  const filas = await db.$queryRaw<FilaRegla[]>(Prisma.sql`
    SELECT r.id, r."organizationId", r.nombre, r.alcance::text AS alcance,
      r.redondea, r.tramos, r."conPvp"::text AS "conPvp",
      r."todasLasListas",
      array_agg(d."productId"::text) FILTER (WHERE d."productId" IS NOT NULL) AS productos,
      array_agg(d."laboratoryId"::text) FILTER (WHERE d."laboratoryId" IS NOT NULL) AS laboratorios,
      array_agg(d."categoryId"::text) FILTER (WHERE d."categoryId" IS NOT NULL) AS categorias
    FROM "ReglaRedondeo" r
    LEFT JOIN "ReglaRedondeoDestino" d ON d."reglaId" = r.id
    WHERE r.activa ${deLaEmpresa}
    GROUP BY r.id
    ORDER BY r."createdAt", r.id`);
  const reglas = filas.map((f): ReglaCargada => ({
    ...f,
    productos: f.productos ?? [],
    laboratorios: f.laboratorios ?? [],
    categorias: f.categorias ?? [],
  }));
  const empresas = [
    ...new Set(
      reglas.filter((r) => r.categorias.length).map((r) => r.organizationId),
    ),
  ];
  if (!empresas.length) return reglas;
  const categorias = await db.$queryRaw<
    { id: string; parentId: string | null }[]
  >(
    Prisma.sql`SELECT id, "parentId" FROM "Category" WHERE "organizationId" = ANY(${empresas}::uuid[])`,
  );
  return conSubcategorias(reglas, categorias);
}

/** Cada categoría toma la regla propia o la más cercana hacia arriba. */
export function conSubcategorias(
  reglas: ReglaCargada[],
  categorias: readonly { id: string; parentId: string | null }[],
): ReglaCargada[] {
  const padre = new Map(categorias.map((c) => [c.id, c.parentId]));
  const propia = new Map(
    reglas.flatMap((r) => r.categorias.map((id) => [id, r.id] as const)),
  );
  const porRegla = new Map<string, string[]>();
  for (const { id } of categorias) {
    const vistas = new Set<string>();
    let actual: string | null | undefined = id;
    while (actual && !propia.has(actual) && !vistas.has(actual)) {
      vistas.add(actual);
      actual = padre.get(actual);
    }
    const regla = actual ? propia.get(actual) : undefined;
    if (regla) porRegla.set(regla, [...(porRegla.get(regla) ?? []), id]);
  }
  return reglas.map((r) =>
    r.categorias.length ? { ...r, categorias: porRegla.get(r.id) ?? [] } : r,
  );
}
