import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { CatalogProduct, StockLot } from "./api";
import { SinConexionError } from "./api-fetch";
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
  enPausa = false,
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
  /**
   * Un corte, mientras se arma la copia de la PC (SISTEMA-194): no se pide
   * nada y sigue valiendo lo que ya había. Al volver se revalida todo.
   */
  enPausa?: boolean;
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

  // Una vuelta por contexto. Al volver de otra pantalla se revalidan incluso
  // los ids conocidos. Una respuesta tardía no pertenece a una vuelta nueva.
  const vueltaActual = useMemo(
    () => ({
      activo,
      token,
      organizationId,
      branchId,
      pricingKey,
      recarga,
      vuelta,
    }),
    [activo, token, organizationId, branchId, pricingKey, recarga, vuelta],
  );
  const [vigente, setVigente] = useState<typeof vueltaActual>();
  const enCurso = useRef<{ pedidos: Set<string>; signal: AbortSignal } | null>(
    null,
  );
  useEffect(() => {
    if (!activo) return;
    const controlador = new AbortController();
    enCurso.current = { pedidos: new Set(), signal: controlador.signal };
    setError("");
    setPrecios({ key: pricingKey, listName: "", porProducto: new Map() });
    setLotes(new Map());
    setVigente(vueltaActual);
    return () => controlador.abort();
  }, [activo, vueltaActual, pricingKey]);
  useEffect(() => {
    if (!enPausa) return;
    return () => setVuelta((n) => n + 1);
  }, [enPausa]);
  useEffect(() => {
    if (!activo || enPausa || !enCurso.current) return;
    const { pedidos, signal } = enCurso.current;
    const faltan = [...productos.keys()].filter((id) => !pedidos.has(id));
    for (const id of faltan) pedidos.add(id);
    for (const tanda of enTandas(faltan)) {
      void Promise.all([
        stockDeProductos(token, organizationId, branchId, tanda, signal),
        preciosEfectivosDe(
          token,
          organizationId,
          { customerId, priceListId, ids: tanda },
          signal,
        ),
      ])
        .then(([recibidos, respuesta]) => {
          if (signal.aborted) return;
          setLotes((actual) => {
            const siguiente = new Map(actual);
            for (const id of tanda) siguiente.set(id, []);
            for (const lote of recibidos)
              siguiente.get(lote.productId)?.push(lote);
            return siguiente;
          });
          setPrecios((actual) => {
            const porProducto = new Map(actual.porProducto);
            for (const precio of respuesta.prices)
              porProducto.set(precio.productId, precio);
            return {
              key: pricingKey,
              listName: respuesta.listName,
              porProducto,
            };
          });
        })
        .catch((causa: unknown) => {
          if (signal.aborted) return;
          // Un corte no es un error de precios: al volver se piden de nuevo.
          if (causa instanceof SinConexionError) {
            for (const id of tanda) pedidos.delete(id);
            return;
          }
          setError(
            causa instanceof Error
              ? causa.message
              : "No se pudieron cargar el stock y los precios.",
          );
        });
    }
  }, [
    activo,
    enPausa,
    productos,
    vueltaActual,
    token,
    organizationId,
    branchId,
    customerId,
    priceListId,
    pricingKey,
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
    vigente === vueltaActual &&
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
      setVuelta((n) => n + 1);
    },
    listo: (id) =>
      vigente === vueltaActual &&
      productos.has(id) &&
      lotes.has(id) &&
      precios.key === pricingKey &&
      precios.porProducto.has(id),
  };
}
