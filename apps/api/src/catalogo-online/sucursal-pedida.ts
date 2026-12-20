import { AsyncLocalStorage } from "node:async_hooks";

/**
 * La sucursal que eligió el cliente del catálogo (SISTEMA-173). El sitio la
 * manda en el encabezado `X-Catalogo-Sucursal` de cada pedido; un middleware la
 * deja a mano para todo lo que atiende ese pedido, así `catalogo(slug)` la toma
 * sin pasarla por cada ruta. La API decide si vale (tiene que ser una sucursal
 * del catálogo); si no, se ve el catálogo de todas.
 */

export const ENCABEZADO_SUCURSAL = "x-catalogo-sucursal";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const almacen = new AsyncLocalStorage<{ sucursal: string | null }>();

/** Lo que mandó el sitio, si parece una id; si no, null. */
export function leerSucursalPedida(valor: unknown): string | null {
  const texto = Array.isArray(valor) ? valor[0] : valor;
  return typeof texto === "string" && UUID.test(texto.trim())
    ? texto.trim().toLowerCase()
    : null;
}

/** La sucursal pedida en el pedido HTTP que se está atendiendo. */
export function sucursalPedida(): string | null {
  return almacen.getStore()?.sucursal ?? null;
}

type PedidoHttp = { headers: Record<string, string | string[] | undefined> };

/** Middleware de las rutas públicas del catálogo. */
export function middlewareSucursalPedida(
  pedido: PedidoHttp,
  _respuesta: unknown,
  siguiente: () => void,
) {
  almacen.run(
    { sucursal: leerSucursalPedida(pedido.headers[ENCABEZADO_SUCURSAL]) },
    siguiente,
  );
}

/** Para los tests: correr algo como si el sitio hubiera pedido esa sucursal. */
export function conSucursalPedida<T>(sucursal: string | null, tarea: () => T) {
  return almacen.run({ sucursal }, tarea);
}

// ── La sucursal en la que trabaja el usuario de la gestión ────────────────

/**
 * La gestión manda la sucursal elegida arriba a la derecha en el encabezado
 * `X-Sucursal-Actual` (SISTEMA-173). Quien no tiene "Ver todas las sucursales
 * del catálogo" ve los pedidos y mensajes sólo de ésa.
 */
export const ENCABEZADO_SUCURSAL_ACTUAL = "x-sucursal-actual";

const almacenGestion = new AsyncLocalStorage<{ sucursal: string | null }>();

/** La sucursal activa del usuario de la gestión en este pedido HTTP. */
export function sucursalActual(): string | null {
  return almacenGestion.getStore()?.sucursal ?? null;
}

/** Middleware de las rutas de la gestión del catálogo, mensajes y pedidos. */
export function middlewareSucursalActual(
  pedido: PedidoHttp,
  _respuesta: unknown,
  siguiente: () => void,
) {
  almacenGestion.run(
    {
      sucursal: leerSucursalPedida(pedido.headers[ENCABEZADO_SUCURSAL_ACTUAL]),
    },
    siguiente,
  );
}

/** Para los tests: correr algo como si la gestión estuviera en esa sucursal. */
export function conSucursalActual<T>(sucursal: string | null, tarea: () => T) {
  return almacenGestion.run({ sucursal }, tarea);
}
