import { useEffect, useMemo, useState } from "react";

import {
  getInventoryCosts,
  type CatalogProduct,
  type InventoryCosts,
} from "./api";
import { costoVigente } from "./costo-producto";
import { costosDeProductos } from "./productos-api";

/** Lo que acepta la API por pedido. */
const POR_PEDIDO = 200;

/**
 * El costo que vale hoy de cada producto, en centavos: el mismo que muestra
 * Productos (SISTEMA-222). Con conexión pide sólo los de esos productos; sin
 * conexión, sale de la copia de la PC. Sin permiso de costos, nada.
 */
export function useCostosVigentes({
  token,
  organizationId,
  branchId,
  products,
  verCostos,
  delServidor,
  recarga,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  products: readonly CatalogProduct[];
  verCostos: boolean;
  delServidor: boolean;
  /** Cambia cuando puede haber costos nuevos. */
  recarga?: unknown;
}): Map<string, number> | undefined {
  const [compras, setCompras] = useState<InventoryCosts["products"]>([]);
  const ids = delServidor ? products.map((p) => p.id).join(",") : "";
  useEffect(() => {
    if (!verCostos || (delServidor && !ids)) return;
    const pedido = new AbortController();
    const lista = ids.split(",");
    const tandas = Array.from(
      { length: Math.ceil(lista.length / POR_PEDIDO) },
      (_, i) => lista.slice(i * POR_PEDIDO, (i + 1) * POR_PEDIDO),
    );
    void (
      delServidor
        ? Promise.all(
            tandas.map((tanda) =>
              costosDeProductos(
                token,
                organizationId,
                branchId,
                tanda,
                pedido.signal,
              ),
            ),
          )
        : getInventoryCosts(token, organizationId, branchId).then((c) => [c])
    )
      .then((costos) => {
        if (!pedido.signal.aborted)
          setCompras(costos.flatMap((c) => c.products));
      })
      // Sin el dato no se avisa nada: el aviso del costo no bloquea.
      .catch(() => undefined);
    return () => pedido.abort();
  }, [token, organizationId, branchId, ids, verCostos, delServidor, recarga]);
  return useMemo(() => {
    if (!verCostos) return undefined;
    const porProducto = new Map(compras.map((c) => [c.productId, c]));
    return new Map(
      products.flatMap((p) => {
        const vale = costoVigente(p, porProducto.get(p.id));
        return vale ? [[p.id, Number(vale.minor)] as const] : [];
      }),
    );
  }, [products, compras, verCostos]);
}
