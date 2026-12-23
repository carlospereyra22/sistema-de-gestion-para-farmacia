import type { Entrega, EstadoPedido } from "./api";

/**
 * Lógica de vista del catálogo online (SISTEMA-107). El carrito es sólo una
 * comodidad del navegador: el precio y el total los decide la API al enviar.
 */

/** Cómo ve cada estado la farmacia y cómo lo ve el cliente. */
export const ESTADOS_PEDIDO: Record<
  EstadoPedido,
  { farmacia: string; cliente: string; detalle: string; tono: Tono }
> = {
  RECEIVED: {
    farmacia: "Por confirmar",
    cliente: "Recibido",
    detalle: "El local lo está revisando.",
    tono: "aviso",
  },
  CONFIRMED: {
    farmacia: "Confirmado",
    cliente: "Confirmado",
    detalle: "El local lo confirmó y lo está preparando.",
    tono: "info",
  },
  DELIVERED: {
    farmacia: "Entregado",
    cliente: "Entregado",
    detalle: "Ya lo recibiste.",
    tono: "bien",
  },
  REJECTED: {
    farmacia: "Rechazado",
    cliente: "Rechazado",
    detalle: "El local no puede prepararlo.",
    tono: "mal",
  },
  CANCELLED: {
    farmacia: "Cancelado por el cliente",
    cliente: "Cancelado",
    detalle: "Lo cancelaste.",
    tono: "neutro",
  },
};

/** Fecha civil "AAAA-MM-DD" como "dd/mm/aaaa", sin correrse de día. */
export function fechaCivil(texto: string): string {
  const [anio, mes, dia] = texto.split("-");
  return `${dia}/${mes}/${anio}`;
}

export type Tono = "aviso" | "info" | "bien" | "mal" | "neutro";

/** Clases de la etiqueta de estado (tokens de Tailwind, sirven en modo oscuro). */
export const CLASES_TONO: Record<Tono, string> = {
  aviso: "bg-amber-100 text-amber-800",
  info: "bg-sky-100 text-sky-800",
  bien: "bg-emerald-100 text-emerald-800",
  mal: "bg-rose-100 text-rose-800",
  neutro: "bg-slate-100 text-slate-700",
};

export const pesos = (minor: string | number | bigint) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(minor) / 100,
  );

export const numeroDePedido = (numero: number) =>
  String(numero).padStart(6, "0");

export type RenglonCarrito = {
  productId: string;
  name: string;
  /** Precio que se vio al agregarlo; el que vale lo calcula la API. */
  priceMinor: string | null;
  quantity: number;
  hasImage: boolean;
  imageVersion?: string | null;
  presentation: string | null;
};

/** Hasta dos iniciales para el recuadro de un producto sin foto. */
export function iniciales(nombre: string): string {
  const palabras = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter((p) => p.length > 1 && !/^\d+$/.test(p));
  return (
    palabras
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join("") || "?"
  );
}

export const CANTIDAD_MAXIMA = 999;

const acotar = (cantidad: number) =>
  Math.min(CANTIDAD_MAXIMA, Math.max(0, Math.trunc(cantidad)));

/** Suma `cantidad` al producto (lo agrega si no estaba). */
export function agregarAlCarrito(
  carrito: readonly RenglonCarrito[],
  producto: Omit<RenglonCarrito, "quantity">,
  cantidad = 1,
): RenglonCarrito[] {
  const actual = carrito.find((r) => r.productId === producto.productId);
  if (!actual)
    return acotar(cantidad) > 0
      ? [...carrito, { ...producto, quantity: acotar(cantidad) }]
      : [...carrito];
  return cambiarCantidad(
    carrito,
    producto.productId,
    actual.quantity + cantidad,
  );
}

/** Fija la cantidad; en cero el producto sale del carrito. */
export function cambiarCantidad(
  carrito: readonly RenglonCarrito[],
  productId: string,
  cantidad: number,
): RenglonCarrito[] {
  const nueva = acotar(cantidad);
  return carrito
    .map((r) => (r.productId === productId ? { ...r, quantity: nueva } : r))
    .filter((r) => r.quantity > 0);
}

/**
 * Deja esa cantidad del producto en el carrito, nunca más de lo disponible si
 * la farmacia no deja pedir sin stock (SISTEMA-133).
 */
export function fijarEnCarrito(
  carrito: readonly RenglonCarrito[],
  producto: Omit<RenglonCarrito, "quantity" | "productId"> & {
    id: string;
    disponible?: number | null;
  },
  pedida: number,
): RenglonCarrito[] {
  const cantidad = Math.max(
    0,
    Math.min(pedida, producto.disponible ?? Infinity),
  );
  if (carrito.some((r) => r.productId === producto.id))
    return cambiarCantidad(carrito, producto.id, cantidad);
  return agregarAlCarrito(
    carrito,
    {
      productId: producto.id,
      name: producto.name,
      priceMinor: producto.priceMinor,
      hasImage: producto.hasImage,
      imageVersion: producto.imageVersion,
      presentation: producto.presentation,
    },
    cantidad,
  );
}

export const unidadesEnCarrito = (carrito: readonly RenglonCarrito[]) =>
  carrito.reduce((total, r) => total + r.quantity, 0);

/** Total estimado; null si algún producto no muestra precio. */
export function totalEstimado(
  carrito: readonly RenglonCarrito[],
): string | null {
  let total = 0n;
  for (const r of carrito) {
    if (r.priceMinor === null) return null;
    total += BigInt(r.priceMinor) * BigInt(r.quantity);
  }
  return total.toString();
}

/** Pone los precios vigentes en el carrito (los que vienen de la API). */
export function actualizarPrecios(
  carrito: readonly RenglonCarrito[],
  precios: ReadonlyMap<string, string | null>,
): RenglonCarrito[] {
  return carrito.map((r) =>
    precios.has(r.productId)
      ? { ...r, priceMinor: precios.get(r.productId)! }
      : r,
  );
}

/** Lo que se avisa de cada producto del carrito. */
export type EstadoDelCarrito = {
  /** Ya no están en el catálogo. */
  noDisponibles: ReadonlySet<string>;
  sinStock: ReadonlySet<string>;
  /** Venta bajo receta (SISTEMA-127): se piden y se avisa que lleve la receta. */
  conReceta: ReadonlySet<string>;
  /**
   * Hasta cuánto se puede pedir de cada uno (SISTEMA-127; vacío si se deja pedir
   * sin stock).
   */
  maximos: ReadonlyMap<string, number>;
};

type ProductoVigente = {
  id: string;
  priceMinor: string | null;
  inStock: boolean;
  receta?: boolean;
  disponible?: number | null;
  hasImage: boolean;
  imageVersion?: string | null;
};

/** `pedidos`: los que se consultaron; el que no volvió ya no está. */
export function estadoDelCarrito(
  pedidos: readonly string[],
  items: readonly ProductoVigente[],
): EstadoDelCarrito {
  const vigentes = new Set(items.map((p) => p.id));
  return {
    noDisponibles: new Set(pedidos.filter((id) => !vigentes.has(id))),
    sinStock: new Set(items.filter((p) => !p.inStock).map((p) => p.id)),
    conReceta: new Set(items.filter((p) => p.receta).map((p) => p.id)),
    maximos: new Map(
      items.flatMap((p) =>
        p.disponible != null ? [[p.id, p.disponible] as const] : [],
      ),
    ),
  };
}

/** El carrito con los precios y las fotos de ahora. */
export function conLoVigente(
  carrito: readonly RenglonCarrito[],
  items: readonly ProductoVigente[],
): RenglonCarrito[] {
  const vigentes = new Map(items.map((p) => [p.id, p]));
  return actualizarPrecios(
    carrito,
    new Map(items.map((p) => [p.id, p.priceMinor])),
  ).map((r) => {
    const vigente = vigentes.get(r.productId);
    return vigente
      ? { ...r, hasImage: vigente.hasImage, imageVersion: vigente.imageVersion }
      : r;
  });
}

const claveCarrito = (slug: string) => `catalogo-carrito:${slug}`;

function esRenglon(valor: unknown): valor is RenglonCarrito {
  if (!valor || typeof valor !== "object") return false;
  const r = valor as Record<string, unknown>;
  return (
    typeof r.productId === "string" &&
    typeof r.name === "string" &&
    (r.priceMinor === null || typeof r.priceMinor === "string") &&
    typeof r.quantity === "number" &&
    r.quantity > 0
  );
}

/** Carrito guardado en este navegador (vacío si no hay o no se puede leer). */
export function leerCarrito(
  slug: string,
  almacen: Pick<Storage, "getItem"> | undefined,
): RenglonCarrito[] {
  try {
    const valor: unknown = JSON.parse(
      almacen?.getItem(claveCarrito(slug)) ?? "[]",
    );
    return Array.isArray(valor)
      ? valor.filter(esRenglon).map((r) => ({
          ...r,
          quantity: acotar(r.quantity),
          hasImage: Boolean(r.hasImage),
          presentation: r.presentation ?? null,
        }))
      : [];
  } catch {
    return [];
  }
}

export function guardarCarrito(
  slug: string,
  carrito: readonly RenglonCarrito[],
  almacen: Pick<Storage, "setItem" | "removeItem"> | undefined,
) {
  try {
    if (carrito.length)
      almacen?.setItem(claveCarrito(slug), JSON.stringify(carrito));
    else almacen?.removeItem(claveCarrito(slug));
  } catch {
    // Sin almacenamiento (modo privado): el carrito vive mientras la pestaña.
  }
}

export type AvanceMinimo = {
  /** De 0 a 100, para la barra. */
  porcentaje: number;
  /** Lo que falta para llegar (en centavos); "0" si ya llegó. */
  faltaMinor: string;
  alcanzado: boolean;
};

/**
 * Cuánto lleva el carrito hacia el pedido mínimo de la farmacia (SISTEMA-124).
 * Se mide sobre el total a pagar, con las ofertas ya descontadas, igual que
 * la API, que es la que no acepta un pedido menor. Null si no hay mínimo.
 */
/**
 * El mínimo que se le pide a este pedido (SISTEMA-125). Si la farmacia lo pide
 * sólo para el envío a domicilio, el retiro no tiene mínimo; mientras no se
 * eligió la entrega, todavía no bloquea.
 */
export function minimoParaEntrega(
  minimoMinor: string | null | undefined,
  alcance: "ALL" | "DELIVERY" | undefined,
  entrega: Entrega | "" | null,
): string | null {
  if (!minimoMinor) return null;
  if (alcance !== "DELIVERY") return minimoMinor;
  return entrega === "DELIVERY" ? minimoMinor : null;
}

export function avanceAlMinimo(
  totalMinor: string | null,
  minimoMinor: string | null | undefined,
): AvanceMinimo | null {
  const minimo = BigInt(minimoMinor || "0");
  if (minimo <= 0n) return null;
  const total = BigInt(totalMinor ?? "0");
  if (total >= minimo)
    return { porcentaje: 100, faltaMinor: "0", alcanzado: true };
  return {
    porcentaje: Math.max(0, Number((total * 100n) / minimo)),
    faltaMinor: (minimo - total).toString(),
    alcanzado: false,
  };
}

/**
 * Espacio que deja la tarjeta del carrito al final de la lista para que no
 * tape el paginador (SISTEMA-133).
 */
export function altoBarraCarrito(unidades: number, conMinimo: boolean) {
  return !unidades
    ? "[--barra-carrito:0px]"
    : conMinimo
      ? "[--barra-carrito:7.25rem]"
      : "[--barra-carrito:4.5rem]";
}
