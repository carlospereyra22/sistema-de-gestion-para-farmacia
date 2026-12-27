import { apiFetch as fetch } from "./api-fetch";

// Precios para revisar (SISTEMA-161, traído de DRO-8 de la droguería): una
// compra más cara de un producto cuyo precio no sigue al PVP. La API decide y
// calcula; la web muestra y pide.
const base = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1";

export type PrecioParaRevisar = {
  id: string;
  productId: string;
  nombre: string;
  presentacion: string | null;
  motivo: "COSTO";
  /** Costo antes y después; null sin permiso de costos. */
  anteriorMinor: string | null;
  nuevoMinor: string | null;
  /** Cuánto subió el costo, en centésimos de % (1000 = 10 %). */
  aumentoBps: number;
  precioGeneralMinor: string | null;
  /** Precio al mantener el margen; null sin precio de venta. */
  propuestoMinor: string | null;
  /** Fraccionado: el precio sale de la caja y no se carga a mano. */
  fraccionado: boolean;
  createdAt: string;
  updatedAt: string;
};
export type AccionRevision = "AJUSTAR" | "A_MANO" | "DEJAR";
export type Revision = {
  id: string;
  accion: AccionRevision;
  amountMinor?: string;
  expectedGeneralMinor: string | null;
};
export type CantidadParaRevisar = {
  cantidad: number;
  /** Medicamentos sin actualización automática (SISTEMA-165). */
  sinActualizar?: number;
  /** Los que este usuario todavía no vio (SISTEMA-209). */
  sinVer?: number;
  /** Última vez que se aplicó el padrón, sólo si está atrasado. */
  padronAtrasadoDesde?: string | null;
};
export type MedicamentoSinActualizar = {
  productId: string;
  nombre: string;
  presentacion: string | null;
  precioGeneralMinor: string | null;
  precioDesde: string | null;
  /** Ficha publicada del medicamento, para mirar el precio a mano. */
  link?: string | null;
  /** Su fuente informó un cambio que se lee en la próxima corrida. */
  cambioPendiente?: boolean;
};
export type SinActualizar = {
  /** Id del Precio general; null si la farmacia todavía no lo tiene. */
  priceListId: string | null;
  productos: MedicamentoSinActualizar[];
};
export type ResumenLista = { nombre: string; productos: number };

async function pedir<T>(
  token: string,
  organizationId: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(
    `${base}/organizations/${organizationId}/catalog/precios-para-revisar${path}`,
    {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  );
  const result: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const mensaje =
      result && typeof result === "object" && "message" in result
        ? result.message
        : undefined;
    throw Object.assign(
      new Error(
        typeof mensaje === "string"
          ? mensaje
          : "No se pudieron revisar los precios.",
      ),
      { status: response.status },
    );
  }
  return result as T;
}

export const getPreciosParaRevisar = (token: string, organizationId: string) =>
  pedir<PrecioParaRevisar[]>(token, organizationId, "");

export const getCantidadParaRevisar = (token: string, organizationId: string) =>
  pedir<CantidadParaRevisar>(token, organizationId, "/cantidad");

/** Los que hay ahora quedan vistos por este usuario (SISTEMA-209). */
export const marcarPreciosVistos = (token: string, organizationId: string) =>
  pedir<{ ok: boolean }>(token, organizationId, "/vistos", {});

/** Vinculados a una fuente que ya no se puede consultar (SISTEMA-165). */
export const getSinActualizar = (token: string, organizationId: string) =>
  pedir<SinActualizar>(token, organizationId, "/sin-actualizar");

export const resolverRevisiones = (
  token: string,
  organizationId: string,
  datos: { requestId: string; items: Revision[]; otrasListas: boolean },
) =>
  pedir<{ revisados: number; listas: ResumenLista[] }>(
    token,
    organizationId,
    "/resolver",
    datos,
  );

/** La campanita abre la pestaña Para revisar de Listas de precios. */
export const EVENTO_ABRIR_PARA_REVISAR = "farmacia:abrir-para-revisar";
/** Después de verlos o revisarlos, la campanita y el menú vuelven a contar. */
export const EVENTO_PRECIOS_REVISADOS = "farmacia:precios-revisados";
