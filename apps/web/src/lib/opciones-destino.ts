import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getCatalogOptions, type CatalogProduct } from "./api";
import { ofertasParaBanner } from "./catalogo-banners";
import { getOfertas } from "./ofertas-api";
import { buscarProductos, productosPorIds } from "./productos-api";

export type Opcion = { value: string; label: string };
export type Opciones = Record<
  "OFFER" | "LABORATORY" | "CATEGORY" | "PRODUCT",
  Opcion[]
>;

/**
 * Todavía no se sabe qué hay: es otra cosa que «no hay ninguno», y no se
 * avisa que falta cargar algo hasta confirmarlo (SISTEMA-194).
 */
const SIN_LEER: Opcion[] = [];
export const OPCIONES_SIN_LEER: Opciones = {
  OFFER: SIN_LEER,
  LABORATORY: SIN_LEER,
  CATEGORY: SIN_LEER,
  PRODUCT: SIN_LEER,
};
export const confirmadoVacio = (opciones: Opcion[]) =>
  opciones !== SIN_LEER && !opciones.length;

const orden = (a: Opcion, b: Opcion) => a.label.localeCompare(b.label, "es");

/** Cómo se lee un producto al elegirlo de destino. */
export const opcionDeProducto = (
  producto: Pick<CatalogProduct, "id" | "name" | "presentation" | "barcodes">,
): Opcion => ({
  value: producto.id,
  label: [producto.name, producto.presentation, producto.barcodes[0]?.code]
    .filter(Boolean)
    .join(" · "),
});

/**
 * Ofertas, laboratorios y categorías a los que puede llevar un banner o un
 * elemento del diseño propio (SISTEMA-139). Los productos no vienen acá: con
 * 60.000 se buscan en el servidor (`useProductosDeDestino`, SISTEMA-180).
 */
export async function opcionesDeDestino(
  token: string,
  organizationId: string,
): Promise<Opciones> {
  const [catalogo, ofertas] = await Promise.all([
    getCatalogOptions(token, organizationId),
    getOfertas(token, organizationId),
  ]);
  return {
    OFFER: ofertasParaBanner(ofertas),
    LABORATORY: catalogo.laboratories
      .map((l) => ({ value: l.id, label: l.name }))
      .sort(orden),
    CATEGORY: catalogo.categories
      .map((c) => ({ value: c.id, label: c.path ?? c.name }))
      .sort(orden),
    PRODUCT: [],
  };
}

/** Los productos para elegir de destino: los ya usados y lo que se busca. */
export type ProductosDeDestino = {
  opciones: Opcion[];
  /** Busca en el servidor lo escrito (con una pausa entre letras). */
  buscar: (texto: string) => void;
  /** Trae el nombre de los ya elegidos que todavía no se conocen. */
  asegurar: (ids: readonly string[]) => void;
};

/** Los banners juntos pueden tener hasta 500 productos. Una consulta admite 200. */
export async function pedirDestinosPorTandas(
  ids: readonly string[],
  pedidos: Set<string>,
  pedir: (tanda: string[]) => Promise<CatalogProduct[]>,
  sumar: (productos: CatalogProduct[]) => void,
) {
  const faltan = [...new Set(ids)].filter((id) => id && !pedidos.has(id));
  for (const id of faltan) pedidos.add(id);
  for (let i = 0; i < faltan.length; i += 150) {
    const tanda = faltan.slice(i, i + 150);
    try {
      sumar(await pedir(tanda));
    } catch {
      for (const id of tanda) pedidos.delete(id);
    }
  }
}

export function useProductosDeDestino(
  token: string,
  organizationId: string,
): ProductosDeDestino {
  const [conocidos, setConocidos] = useState<ReadonlyMap<string, Opcion>>(
    () => new Map(),
  );
  // Los ya pedidos, para no repetir el pedido mientras llega.
  const pedidos = useRef(new Set<string>());
  const pausa = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(pausa.current), []);
  const sumar = useCallback(
    (productos: readonly CatalogProduct[], soloActivos: boolean) => {
      const nuevos = productos.filter((p) => !soloActivos || p.active);
      if (!nuevos.length) return;
      setConocidos((actual) => {
        const siguiente = new Map(actual);
        for (const producto of nuevos)
          siguiente.set(producto.id, opcionDeProducto(producto));
        return siguiente;
      });
    },
    [],
  );
  const buscar = useCallback(
    (texto: string) => {
      window.clearTimeout(pausa.current);
      if (!texto.trim()) return;
      pausa.current = window.setTimeout(() => {
        void buscarProductos(
          token,
          organizationId,
          undefined,
          { texto, estado: "active" },
          1,
          50,
        )
          .then((pagina) => sumar(pagina.items, true))
          .catch(() => {});
      }, 200);
    },
    [token, organizationId, sumar],
  );
  const asegurar = useCallback(
    (ids: readonly string[]) => {
      void pedirDestinosPorTandas(
        ids,
        pedidos.current,
        (tanda) => productosPorIds(token, organizationId, undefined, tanda),
        (productos) => sumar(productos, false),
      );
    },
    [token, organizationId, sumar],
  );
  const opciones = useMemo(
    () => [...conocidos.values()].sort(orden),
    [conocidos],
  );
  return useMemo(
    () => ({ opciones, buscar, asegurar }),
    [opciones, buscar, asegurar],
  );
}
