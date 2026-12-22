import { verificarSesionDeCopias, sesionDeCopias } from "./sesion-de-copias";
import {
  buscarProductos,
  costosDeProductos,
  preciosDeProductos,
  stockDeProductos,
  type FiltrosDeProductos,
  type MetricasDeProductos,
} from "./productos-api";
import type { OfertaMotor } from "./ofertas-motor";

import type { Lectura } from "./lectura-de-inicio";

export type InicioProductos = {
  pagina: Lectura<Awaited<ReturnType<typeof pedirPaginaProductos>>>;
  metricas: Lectura<MetricasDeProductos>;
  ofertas?: OfertaMotor[];
};

export async function pedirPaginaProductos(
  token: string,
  empresa: string,
  sucursal: string,
  verCostos: boolean,
  filtros: FiltrosDeProductos = {},
  numero = 1,
  porPagina = 10,
  listaId = "",
  signal?: AbortSignal,
) {
  const sesion = sesionDeCopias();
  const pagina = await buscarProductos(
    token,
    empresa,
    sucursal,
    filtros,
    numero,
    porPagina,
    signal,
  );
  signal?.throwIfAborted();
  verificarSesionDeCopias(sesion);
  const ids = pagina.items.map((producto) => producto.id);
  const [lotes, costos, precios] = await Promise.all([
    stockDeProductos(token, empresa, sucursal, ids, signal),
    verCostos && ids.length
      ? costosDeProductos(token, empresa, sucursal, ids, signal)
      : undefined,
    listaId
      ? preciosDeProductos(token, empresa, listaId, ids, signal).then(
          (porProducto) => ({ listaId, porProducto }),
        )
      : null,
  ]);
  return { pagina, lotes, costos, precios };
}
