import { lotesDelProducto, textoEnCache } from "./indice-productos";
import type { CatalogProduct, StockLot } from "./api";

type ProductoFiltrable = Pick<
  CatalogProduct,
  | "id"
  | "name"
  | "brand"
  | "barcodes"
  | "laboratory"
  | "externalReferenceSource"
  | "externalReferenceName"
> &
  // Para buscar por droga (SISTEMA-160).
  Partial<
    Pick<CatalogProduct, "activeIngredient" | "concentration" | "presentation">
  >;

export function matchesCatalogExtras(
  product: ProductoFiltrable,
  stock: Pick<
    StockLot,
    "productId" | "quantity" | "expiresAt" | "expiryStatus"
  >[],
  query: string,
  expiry: string,
  reference: string,
  now?: Date,
) {
  // El texto normalizado de cada producto se arma una vez (SISTEMA-74).
  const palabras = palabrasDe(query);
  if (palabras.length) {
    const text = textoEnCache(textos, product, (p) =>
      normalize(
        [
          p.name,
          p.brand,
          p.laboratory?.name,
          p.activeIngredient,
          p.concentration,
          p.presentation,
          ...p.barcodes.map((b) => b.code),
        ]
          .filter(Boolean)
          .join(" "),
      ),
    );
    // Cada palabra en cualquier orden: "amoxicilina savant 500" (SISTEMA-160).
    if (!palabras.every((palabra) => text.includes(palabra))) return false;
  }
  const linked = Boolean(
    product.externalReferenceSource && product.externalReferenceName,
  );
  if (
    (reference === "linked" && !linked) ||
    (reference === "unlinked" && linked)
  )
    return false;
  if (!expiry) return true;
  const fecha = now ?? new Date();
  // Sólo los lotes del producto, no todo el stock (SISTEMA-74).
  return lotesDelProducto(stock, product.id).some((lot) =>
    lotMatchesExpiry(lot, expiry, fecha),
  );
}

const textos = new WeakMap<ProductoFiltrable, string>();

// La búsqueda se normaliza una vez y no por cada producto (SISTEMA-175): con
// 60.000 productos eran 60.000 normalizaciones del mismo texto por letra.
let ultimaBusqueda = "";
let ultimasPalabras: string[] = [];
function palabrasDe(query: string): string[] {
  if (query !== ultimaBusqueda) {
    ultimaBusqueda = query;
    ultimasPalabras = normalize(query.trim()).split(/\s+/).filter(Boolean);
  }
  return ultimasPalabras;
}
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es");

// Criterio del filtro Vencimiento para un lote; también decide qué lotes se
// ven en el detalle desplegable de Productos.
export function lotMatchesExpiry(
  lot: Pick<StockLot, "quantity" | "expiresAt" | "expiryStatus">,
  expiry: string,
  now = new Date(),
) {
  if (!expiry) return true;
  return (
    lot.quantity > 0 &&
    (expiry === "expired"
      ? lot.expiryStatus === "EXPIRED"
      : expiry === "expiring"
        ? lot.expiryStatus === "EXPIRING_SOON"
        : Object.hasOwn(expiringWindowDays, expiry)
          ? expiresWithin(lot, expiringWindowDays[expiry], now)
          : expiry === "undated"
            ? !lot.expiresAt
            : false)
  );
}

// Ventanas cortas dentro de "próximos 90 días": parten del mismo estado que
// informa el servidor y se acotan por la fecha del lote.
const expiringWindowDays: Record<string, number> = {
  "expiring-60": 60,
  "expiring-30": 30,
};

function expiresWithin(
  lot: Pick<StockLot, "expiresAt" | "expiryStatus">,
  days: number,
  now: Date,
) {
  if (lot.expiryStatus !== "EXPIRING_SOON" || !lot.expiresAt) return false;
  return new Date(lot.expiresAt).getTime() <= now.getTime() + days * 86_400_000;
}

/** Evita que la primera letra normalice todo el catálogo en un solo turno. */
export async function buscarTextoPorTandas<T extends ProductoFiltrable>(
  productos: readonly T[],
  texto: string,
  signal: AbortSignal,
) {
  const encontrados: T[] = [];
  let inicio = performance.now();
  for (let i = 0; i < productos.length; i += 1000) {
    signal.throwIfAborted();
    for (const producto of productos.slice(i, i + 1000))
      if (matchesCatalogExtras(producto, [], texto, "", ""))
        encontrados.push(producto);
    if (performance.now() - inicio >= 8 && i + 1000 < productos.length) {
      await new Promise<void>((listo) => setTimeout(listo, 0));
      inicio = performance.now();
    }
  }
  return encontrados;
}
