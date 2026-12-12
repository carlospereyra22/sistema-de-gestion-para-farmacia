import { getCatalogOptions, getCatalogProducts } from "./api";
import { ofertasParaBanner } from "./catalogo-banners";
import { getOfertas } from "./ofertas-api";

export type Opcion = { value: string; label: string };
export type Opciones = Record<
  "OFFER" | "LABORATORY" | "CATEGORY" | "PRODUCT",
  Opcion[]
>;

/**
 * Ofertas, laboratorios, categorías y productos a los que puede llevar un
 * banner o un elemento del diseño propio (SISTEMA-139).
 */
export async function opcionesDeDestino(
  token: string,
  organizationId: string,
): Promise<Opciones> {
  const [catalogo, ofertas, productos] = await Promise.all([
    getCatalogOptions(token, organizationId),
    getOfertas(token, organizationId),
    // Para el banner de un producto solo.
    getCatalogProducts(token, organizationId),
  ]);
  const orden = (a: Opcion, b: Opcion) => a.label.localeCompare(b.label, "es");
  return {
    OFFER: ofertasParaBanner(ofertas),
    LABORATORY: catalogo.laboratories
      .map((l) => ({ value: l.id, label: l.name }))
      .sort(orden),
    CATEGORY: catalogo.categories
      .map((c) => ({ value: c.id, label: c.path ?? c.name }))
      .sort(orden),
    // Desde SISTEMA-127 también los de venta bajo receta.
    PRODUCT: productos
      .filter((p) => p.active)
      .map((p) => ({
        value: p.id,
        label: [p.name, p.presentation, p.barcodes[0]?.code]
          .filter(Boolean)
          .join(" · "),
      }))
      .sort(orden),
  };
}
