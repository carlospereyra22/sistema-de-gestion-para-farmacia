import { apiFetch as fetch } from "./api-fetch";
import { apiBaseUrl } from "./api";

/** Mínimos para volver a pedir de una sucursal (SISTEMA-178). */
export type TipoDeMinimo = "PRODUCTO" | "LABORATORIO" | "CATEGORIA";
export type ReglaDeMinimo = {
  tipo: TipoDeMinimo;
  destinoId: string;
  /** Nombre del producto, laboratorio o categoría (para mostrar). */
  nombre: string;
  detalle?: string | null;
  minimo: number;
};
export type ConfiguracionDeMinimos = {
  /** null: el predeterminado. */
  general: number | null;
  predeterminado: number;
  reglas: ReglaDeMinimo[];
  /** Mínimo de cada categoría, propio o heredado de la más cercana hacia arriba. */
  categorias: Record<string, number>;
};

const ruta = (organizationId: string, branchId: string) =>
  `${apiBaseUrl}/organizations/${organizationId}/branches/${branchId}/stock-minimos`;

async function respuesta<T>(response: Response, fallback: string) {
  const result = (await response.json().catch(() => ({}))) as T & {
    message?: string | string[];
  };
  if (!response.ok)
    throw new Error(
      Array.isArray(result.message)
        ? result.message.join(", ")
        : (result.message ?? fallback),
    );
  return result;
}

export async function getStockMinimos(
  token: string,
  organizationId: string,
  branchId: string,
  signal?: AbortSignal,
) {
  const response = await fetch(ruta(organizationId, branchId), {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  return respuesta<ConfiguracionDeMinimos>(
    response,
    "No se pudieron leer los mínimos de stock.",
  );
}

export async function guardarStockMinimos(
  token: string,
  organizationId: string,
  branchId: string,
  datos: { general: number | null; reglas: readonly ReglaDeMinimo[] },
) {
  const response = await fetch(ruta(organizationId, branchId), {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      general: datos.general,
      reglas: datos.reglas.map(({ tipo, destinoId, minimo }) => ({
        tipo,
        destinoId,
        minimo,
      })),
    }),
  });
  return respuesta<ConfiguracionDeMinimos>(
    response,
    "No se pudieron guardar los mínimos de stock.",
  );
}
