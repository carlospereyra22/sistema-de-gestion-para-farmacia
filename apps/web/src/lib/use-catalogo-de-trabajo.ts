import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { CatalogProduct, StockLot } from "./api";
import {
  buscarProductos,
  candidatosParaReconocer,
  productoPorCodigo,
  productosPorIds,
  stockDeProductos,
  type FiltrosDeProductos,
} from "./productos-api";

// Catálogo de trabajo de una pantalla (SISTEMA-177): con conexión, en vez del
// catálogo y el stock enteros de la sucursal, sólo los productos que aparecen
// (una página, lo que se busca, lo elegido, lo escaneado) con sus lotes. La
// pantalla usa estos datos igual que antes. Ventas tiene el suyo, con precios
// (`use-catalogo-de-venta.ts`).

const TANDA = 200;
const enTandas = <T>(lista: readonly T[]) =>
  Array.from({ length: Math.ceil(lista.length / TANDA) }, (_, i) =>
    lista.slice(i * TANDA, (i + 1) * TANDA),
  );

export type CatalogoDeTrabajo = {
  productos: CatalogProduct[];
  lotes: StockLot[];
  agregar: (productos: readonly CatalogProduct[]) => void;
  asegurar: (ids: readonly string[]) => Promise<void>;
  /** El producto y sus lotes ya llegaron. */
  listo: (id: string) => boolean;
  /** Busca en el servidor y suma los resultados (para los selectores). */
  buscar: (texto: string, filtros?: FiltrosDeProductos) => Promise<void>;
  /** Busca un código en el servidor; el producto queda en el catálogo. */
  porCodigo: (codigo: string) => Promise<CatalogProduct | null>;
  /** Candidatos para reconocer los renglones de una factura (Compras). */
  reconocer: (
    codigos: readonly string[],
    nombres: readonly string[],
  ) => Promise<void>;
};

export function useCatalogoDeTrabajo({
  token,
  organizationId,
  branchId,
  recarga,
  activo,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  /** Cambia cuando el shell actualiza el stock: los lotes se piden de nuevo. */
  recarga: unknown;
  activo: boolean;
}): CatalogoDeTrabajo {
  const [productos, setProductos] = useState(
    () => new Map<string, CatalogProduct>(),
  );
  const productosRef = useRef(productos);
  productosRef.current = productos;
  const [lotes, setLotes] = useState(() => new Map<string, StockLot[]>());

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
        (id) => id && !productosRef.current.has(id),
      );
      for (const tanda of enTandas(faltan))
        agregar(await productosPorIds(token, organizationId, branchId, tanda));
    },
    [token, organizationId, branchId, agregar],
  );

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

  const buscar = useCallback(
    async (texto: string, filtros: FiltrosDeProductos = {}) => {
      const resultado = await buscarProductos(
        token,
        organizationId,
        branchId,
        { ...filtros, texto },
        1,
        30,
      );
      agregar(resultado.items);
    },
    [token, organizationId, branchId, agregar],
  );

  const porCodigo = useCallback(
    async (codigo: string) => {
      const producto = await productoPorCodigo(
        token,
        organizationId,
        branchId,
        codigo,
      );
      if (producto) agregar([producto]);
      return producto;
    },
    [token, organizationId, branchId, agregar],
  );

  const reconocer = useCallback(
    async (codigos: readonly string[], nombres: readonly string[]) => {
      for (let i = 0; i < Math.max(codigos.length, nombres.length); i += 300)
        agregar(
          await candidatosParaReconocer(
            token,
            organizationId,
            branchId,
            codigos.slice(i, i + 300),
            nombres.slice(i, i + 300),
          ),
        );
    },
    [token, organizationId, branchId, agregar],
  );

  const listaDeProductos = useMemo(() => [...productos.values()], [productos]);
  const listaDeLotes = useMemo(() => [...lotes.values()].flat(), [lotes]);
  return {
    productos: listaDeProductos,
    lotes: listaDeLotes,
    agregar,
    asegurar,
    listo: (id) => productos.has(id) && lotes.has(id),
    buscar,
    porCodigo,
    reconocer,
  };
}
