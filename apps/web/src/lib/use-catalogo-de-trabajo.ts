import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { CatalogProduct, StockLot } from "./api";
import { useMemoriaDePantallas } from "./memoria-de-pantallas";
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

const RECORDADOS = 100;
type Recordado = {
  productos: (readonly [string, CatalogProduct])[];
  lotes: (readonly [string, StockLot[]])[];
};

export type CatalogoDeTrabajo = {
  productos: CatalogProduct[];
  lotes: StockLot[];
  agregar: (productos: readonly CatalogProduct[]) => void;
  agregarConLotes: (
    productos: readonly CatalogProduct[],
    lotes: readonly StockLot[],
  ) => void;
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

function agruparLotes(
  previos: Map<string, StockLot[]>,
  ids: readonly string[],
  recibidos: readonly StockLot[],
) {
  const siguientes = new Map(previos);
  for (const id of ids) siguientes.set(id, []);
  for (const lote of recibidos) siguientes.get(lote.productId)?.push(lote);
  return siguientes;
}
export function useCatalogoDeTrabajo({
  token,
  organizationId,
  branchId,
  recarga,
  inicial,
  activo,
  recordar,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  /** Cambia cuando el shell actualiza el stock: los lotes se piden de nuevo. */
  recarga: unknown;
  inicial?: { productos: CatalogProduct[]; lotes: StockLot[] };
  activo: boolean;
  /**
   * Nombre de la pantalla, para que al volver estén los productos de lo que se
   * dejó a medio cargar (SISTEMA-194). Sus lotes se vuelven a pedir.
   */
  recordar?: string;
}): CatalogoDeTrabajo {
  const memoria = useMemoriaDePantallas();
  const lugar = recordar ? `trabajo:${recordar}` : undefined;
  const [previo] = useState(() =>
    lugar ? (memoria?.vistas?.get(lugar) as Recordado | undefined) : undefined,
  );
  const [productos, setProductos] = useState(
    () =>
      new Map([
        ...(previo?.productos ?? []),
        ...(inicial?.productos ?? []).map((p) => [p.id, p] as const),
      ]),
  );
  const productosRef = useRef(productos);
  productosRef.current = productos;
  const [lotes, setLotes] = useState(() =>
    agruparLotes(
      new Map(previo?.lotes),
      inicial?.productos.map((p) => p.id) ?? [],
      inicial?.lotes ?? [],
    ),
  );

  useEffect(() => {
    if (!memoria || !lugar) return;
    // Los últimos: el resto se vuelve a buscar si hace falta.
    const ultimos = [...productos].slice(-RECORDADOS);
    (memoria.vistas ??= new Map()).set(lugar, {
      productos: ultimos,
      lotes: ultimos.flatMap(([id]) => {
        const suyos = lotes.get(id);
        return suyos ? [[id, suyos] as const] : [];
      }),
    } satisfies Recordado);
  }, [memoria, lugar, productos, lotes]);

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

  // Cada lote pertenece al último pedido de su producto. Si se adelanta
  // la página con sus lotes, una carga anterior del selector no los pisa.
  const conStock = useRef(new Map(inicial?.productos.map((p) => [p.id, 0])));
  const turno = useRef(0);
  const agregarConLotes = useCallback(
    (nuevos: readonly CatalogProduct[], recibidos: readonly StockLot[]) => {
      const ids = nuevos.map((p) => p.id);
      const revision = ++turno.current;
      for (const id of ids) conStock.current.set(id, revision);
      agregar(nuevos);
      setLotes((actual) => agruparLotes(actual, ids, recibidos));
    },
    [agregar],
  );
  const ultimaRecarga = useRef(recarga);
  useEffect(() => {
    if (!activo || ultimaRecarga.current !== recarga) {
      conStock.current.clear();
      ultimaRecarga.current = recarga;
    }
    if (!activo) return;
    const revision = ++turno.current;
    const vigente = (id: string) => conStock.current.get(id) === revision;
    const faltan = [...productos.keys()].filter(
      (id) => !conStock.current.has(id),
    );
    for (const id of faltan) conStock.current.set(id, revision);
    for (const tanda of enTandas(faltan)) {
      void stockDeProductos(token, organizationId, branchId, tanda)
        .then((recibidos) => {
          const ids = tanda.filter(vigente);
          if (ids.length) {
            const lotes = recibidos.filter((lote) => vigente(lote.productId));
            setLotes((actual) => agruparLotes(actual, ids, lotes));
          }
        })
        .catch(() => {
          for (const id of tanda) if (vigente(id)) conStock.current.delete(id);
        });
    }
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
    agregarConLotes,
    asegurar,
    listo: (id) => productos.has(id) && lotes.has(id),
    buscar,
    porCodigo,
    reconocer,
  };
}
