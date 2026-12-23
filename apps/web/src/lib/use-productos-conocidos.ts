import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CatalogProduct, StockLot } from "./api";
import { useConectividad } from "./conectividad";
import { productoPorCodigoEn } from "./equivalent-barcodes";
import { productoPorId } from "./indice-productos";
import {
  buscarProductos,
  productoPorCodigo,
  productosPorIds,
  stockDeProductos,
} from "./productos-api";

// Productos conocidos por una pantalla (SISTEMA-180): con conexión la gestión
// no tiene el catálogo entero en memoria; lo que hace falta (el producto
// vinculado, lo que se busca, el dueño de un código) se trae del servidor y se
// suma a lo que ya tenía la pantalla. Sin conexión, sólo lo de la PC.

export type ProductosConocidos = {
  /** Los de la PC más los traídos del servidor (sin repetir). */
  productos: readonly CatalogProduct[];
  enLinea: boolean;
  /** Busca en el servidor lo escrito (con una pausa entre letras). */
  buscar: (texto: string) => void;
  /** Trae del servidor los que falten de esos ids. */
  asegurar: (ids: readonly (string | null | undefined)[]) => void;
  /** El producto con ese código: primero en lo conocido, después en el servidor. */
  porCodigo: (codigo: string) => Promise<CatalogProduct | undefined>;
};

export function useProductosConocidos({
  token,
  organizationId,
  branchId,
  locales,
  porPagina = 50,
}: {
  token: string;
  organizationId: string;
  branchId?: string;
  locales: readonly CatalogProduct[];
  porPagina?: number;
}): ProductosConocidos {
  const { enLinea } = useConectividad();
  const [traidos, setTraidos] = useState<CatalogProduct[]>([]);
  const sumar = useCallback((nuevos: readonly CatalogProduct[]) => {
    if (!nuevos.length) return;
    setTraidos((actual) => {
      const ids = new Set(actual.map((p) => p.id));
      const faltan = nuevos.filter((p) => !ids.has(p.id));
      return faltan.length ? [...actual, ...faltan] : actual;
    });
  }, []);
  const productos = useMemo(() => {
    if (!traidos.length) return locales;
    const faltan = traidos.filter((p) => !productoPorId(locales, p.id));
    return faltan.length ? [...locales, ...faltan] : locales;
  }, [locales, traidos]);
  const ultimos = useRef(productos);
  ultimos.current = productos;
  const pausa = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(pausa.current), []);
  const buscar = useCallback(
    (texto: string) => {
      window.clearTimeout(pausa.current);
      if (!enLinea || !texto.trim()) return;
      pausa.current = window.setTimeout(() => {
        void buscarProductos(
          token,
          organizationId,
          branchId,
          { texto },
          1,
          porPagina,
        )
          .then((pagina) => sumar(pagina.items))
          .catch(() => {});
      }, 200);
    },
    [enLinea, token, organizationId, branchId, porPagina, sumar],
  );
  const asegurar = useCallback(
    (ids: readonly (string | null | undefined)[]) => {
      if (!enLinea) return;
      const faltan = [
        ...new Set(
          ids.filter(
            (id): id is string =>
              Boolean(id) && !productoPorId(ultimos.current, id!),
          ),
        ),
      ];
      if (!faltan.length) return;
      void productosPorIds(token, organizationId, branchId, faltan)
        .then(sumar)
        .catch(() => {});
    },
    [enLinea, token, organizationId, branchId, sumar],
  );
  const porCodigo = useCallback(
    async (codigo: string) => {
      const local = productoPorCodigoEn(ultimos.current, codigo);
      if (local || !enLinea || !codigo.trim()) return local;
      const delServidor = await productoPorCodigo(
        token,
        organizationId,
        branchId,
        codigo,
      ).catch(() => null);
      if (!delServidor) return undefined;
      sumar([delServidor]);
      return delServidor;
    },
    [enLinea, token, organizationId, branchId, sumar],
  );
  return { productos, enLinea, buscar, asegurar, porCodigo };
}

/**
 * Lotes de un producto (SISTEMA-180): con conexión, los del servidor (la
 * pantalla ya no tiene el stock entero); mientras llegan o sin conexión, los
 * que tenga la pantalla. `esperando`: no hay ninguno a la vista y el servidor
 * todavía no contestó; no se dice «no hay» (SISTEMA-194).
 */
export function useLotesDelProducto({
  token,
  organizationId,
  branchId,
  productId,
  locales,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  productId: string;
  locales: readonly StockLot[];
}): { lotes: readonly StockLot[]; esperando: boolean } {
  const { enLinea } = useConectividad();
  const [delServidor, setDelServidor] = useState<{
    id: string;
    lotes: StockLot[];
  }>();
  const [sinRespuesta, setSinRespuesta] = useState(false);
  useEffect(() => {
    if (!enLinea || !productId) return;
    let vigente = true;
    setSinRespuesta(false);
    void stockDeProductos(token, organizationId, branchId, [productId])
      .then((lotes) => {
        if (vigente) setDelServidor({ id: productId, lotes });
      })
      .catch(() => {
        if (vigente) setSinRespuesta(true);
      });
    return () => {
      vigente = false;
    };
  }, [enLinea, token, organizationId, branchId, productId]);
  if (enLinea && delServidor?.id === productId)
    return { lotes: delServidor.lotes, esperando: false };
  return {
    lotes: locales,
    esperando:
      enLinea &&
      Boolean(productId) &&
      !sinRespuesta &&
      !locales.some((lote) => lote.productId === productId),
  };
}
