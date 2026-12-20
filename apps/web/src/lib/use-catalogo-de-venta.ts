import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { CatalogProduct, StockLot } from "./api";
import {
  preciosEfectivosDe,
  productosPorIds,
  stockDeProductos,
} from "./productos-api";

// Catálogo de trabajo de Ventas (SISTEMA-177). Con conexión, Ventas ya no
// recibe el catálogo, el stock y los precios de todos los productos: arma los
// suyos sólo con los que aparecen (resultados de la búsqueda, carrito, ventas
// retomadas y códigos escaneados) y le pide al servidor su stock y sus precios.
// El resto de la pantalla usa estos datos igual que antes.

type PrecioEfectivo = {
  productId: string;
  amountMinor: string | null;
  source: string;
};

/** De a cuántos ids se piden stock y precios (el servidor acepta hasta 200). */
const TANDA = 200;
const enTandas = <T>(lista: readonly T[]) =>
  Array.from({ length: Math.ceil(lista.length / TANDA) }, (_, i) =>
    lista.slice(i * TANDA, (i + 1) * TANDA),
  );

export type CatalogoDeVenta = {
  productos: CatalogProduct[];
  lotes: StockLot[];
  /** Precios de los productos conocidos, con la clave de cliente y lista. */
  pricing: {
    key: string;
    data: { listName: string; prices: PrecioEfectivo[] };
  };
  /** Están los precios de todo lo que se necesita para cobrar. */
  preciosListos: boolean;
  error: string;
  /** Suma productos que ya llegaron completos (resultados de la búsqueda). */
  agregar: (productos: readonly CatalogProduct[]) => void;
  /** Pide al servidor los que todavía no se conocen. */
  asegurar: (ids: readonly string[]) => Promise<void>;
  /** Vuelve a pedir los precios (Reintentar). */
  reintentar: () => void;
  /** Ya llegaron el producto, su stock y su precio: se puede vender. */
  listo: (id: string) => boolean;
};

export function useCatalogoDeVenta({
  token,
  organizationId,
  branchId,
  customerId,
  priceListId,
  pricingKey,
  idsNecesarios,
  recarga,
  activo,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  customerId: string;
  priceListId: string;
  pricingKey: string;
  /** Productos del carrito: sin sus precios no se cobra. */
  idsNecesarios: readonly string[];
  /** Cambia cuando el shell actualiza (después de vender): stock de nuevo. */
  recarga: unknown;
  activo: boolean;
}): CatalogoDeVenta {
  const [productos, setProductos] = useState(
    () => new Map<string, CatalogProduct>(),
  );
  const productosRef = useRef(productos);
  productosRef.current = productos;
  const [lotes, setLotes] = useState(() => new Map<string, StockLot[]>());
  const [precios, setPrecios] = useState(() => ({
    key: "",
    listName: "",
    porProducto: new Map<string, PrecioEfectivo>(),
  }));
  const preciosRef = useRef(precios);
  preciosRef.current = precios;
  const [error, setError] = useState("");
  const [vuelta, setVuelta] = useState(0);

  const agregar = useCallback((nuevos: readonly CatalogProduct[]) => {
    if (!nuevos.length) return;
    setProductos((actual) => {
      if (nuevos.every((p) => actual.get(p.id) === p)) return actual;
      const siguiente = new Map(actual);
      for (const producto of nuevos) siguiente.set(producto.id, producto);
      return siguiente;
    });
  }, []);

  const asegurar = useCallback(
    async (ids: readonly string[]) => {
      const faltan = [...new Set(ids)].filter(
        (id) => !productosRef.current.has(id),
      );
      for (const tanda of enTandas(faltan))
        agregar(await productosPorIds(token, organizationId, branchId, tanda));
    },
    [token, organizationId, branchId, agregar],
  );

  // Stock: de los productos nuevos y, al recargar, de todos los conocidos.
  const conStock = useRef(new Set<string>());
  const ultimaRecarga = useRef(recarga);
  useEffect(() => {
    if (!activo) return;
    if (ultimaRecarga.current !== recarga) {
      ultimaRecarga.current = recarga;
      conStock.current = new Set();
    }
    const faltan = [...productos.keys()].filter(
      (id) => !conStock.current.has(id),
    );
    if (!faltan.length) return;
    for (const id of faltan) conStock.current.add(id);
    for (const tanda of enTandas(faltan))
      void stockDeProductos(token, organizationId, branchId, tanda)
        .then((recibidos) =>
          setLotes((actual) => {
            const siguiente = new Map(actual);
            for (const id of tanda) siguiente.set(id, []);
            for (const lote of recibidos)
              siguiente.get(lote.productId)?.push(lote);
            return siguiente;
          }),
        )
        .catch(() => {
          for (const id of tanda) conStock.current.delete(id);
        });
  }, [productos, recarga, activo, token, organizationId, branchId]);

  // Precios de los conocidos que faltan para la clave de cliente y lista.
  const pedidos = useRef(new Set<string>());
  useEffect(() => {
    if (!activo) return;
    if (preciosRef.current.key !== pricingKey) {
      pedidos.current = new Set();
      setPrecios({ key: pricingKey, listName: "", porProducto: new Map() });
      preciosRef.current = {
        key: pricingKey,
        listName: "",
        porProducto: new Map(),
      };
    }
    const faltan = [...productos.keys()].filter(
      (id) =>
        !preciosRef.current.porProducto.has(id) && !pedidos.current.has(id),
    );
    if (!faltan.length) return;
    for (const id of faltan) pedidos.current.add(id);
    setError("");
    for (const tanda of enTandas(faltan))
      void preciosEfectivosDe(token, organizationId, {
        customerId,
        priceListId,
        ids: tanda,
      })
        .then((respuesta) =>
          setPrecios((actual) => {
            if (actual.key !== pricingKey) return actual;
            const porProducto = new Map(actual.porProducto);
            for (const precio of respuesta.prices)
              porProducto.set(precio.productId, precio);
            return { ...actual, listName: respuesta.listName, porProducto };
          }),
        )
        .catch((causa: unknown) => {
          for (const id of tanda) pedidos.current.delete(id);
          setError(
            causa instanceof Error
              ? causa.message
              : "No se pudieron cargar precios.",
          );
        });
  }, [
    productos,
    pricingKey,
    customerId,
    priceListId,
    activo,
    vuelta,
    token,
    organizationId,
  ]);

  const listaDeProductos = useMemo(() => [...productos.values()], [productos]);
  const listaDeLotes = useMemo(() => [...lotes.values()].flat(), [lotes]);
  const pricing = useMemo(
    () => ({
      key: precios.key,
      data: {
        listName: precios.listName,
        prices: [...precios.porProducto.values()],
      },
    }),
    [precios],
  );
  const preciosListos =
    precios.key === pricingKey &&
    idsNecesarios.every((id) => precios.porProducto.has(id));
  return {
    productos: listaDeProductos,
    lotes: listaDeLotes,
    pricing,
    preciosListos,
    error,
    agregar,
    asegurar,
    reintentar: () => {
      pedidos.current = new Set();
      setVuelta((n) => n + 1);
    },
    listo: (id) =>
      productos.has(id) &&
      lotes.has(id) &&
      precios.key === pricingKey &&
      precios.porProducto.has(id),
  };
}
