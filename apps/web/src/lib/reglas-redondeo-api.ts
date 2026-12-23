import { apiFetch as fetch } from "./api-fetch";
import { apiBaseUrl } from "./api";

/** Reglas de redondeo de precios de la empresa (SISTEMA-184). */
export type ModoRedondeo = "CERCANO" | "ARRIBA" | "ABAJO";
export type AlcanceRedondeo =
  "TODO" | "CATEGORIAS" | "LABORATORIOS" | "PRODUCTOS";
export type RedondeoConPvp = "NO" | "FRACCIONADOS" | "TODOS";
/** Importes en centavos. */
export type TramoRedondeo = {
  /** Hasta este precio, inclusive; null: sin tope. */
  hasta: number | null;
  paso: number;
  modo: ModoRedondeo;
  terminacion: number;
};
export type DestinoRedondeo = {
  id: string;
  nombre: string;
  detalle?: string | null;
};
export type ReglaRedondeo = {
  id: string;
  nombre: string;
  activa: boolean;
  alcance: AlcanceRedondeo;
  /** false: excepción, esos productos no se redondean. */
  redondea: boolean;
  tramos: TramoRedondeo[];
  conPvp: RedondeoConPvp;
  todasLasListas: boolean;
  destinos: DestinoRedondeo[];
};
/** Regla activa como la usa Ventas, con las subcategorías ya resueltas. */
export type ReglaParaVentas = Pick<
  ReglaRedondeo,
  | "id"
  | "nombre"
  | "alcance"
  | "redondea"
  | "tramos"
  | "conPvp"
  | "todasLasListas"
> & { productos: string[]; laboratorios: string[]; categorias: string[] };

async function pedir<T>(
  token: string,
  organizationId: string,
  ruta: string,
  fallback: string,
  opciones: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const response = await fetch(
    `${apiBaseUrl}/organizations/${organizationId}/catalog/reglas-redondeo${ruta}`,
    {
      method: opciones.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(opciones.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
      },
      ...(opciones.body === undefined
        ? {}
        : { body: JSON.stringify(opciones.body) }),
      signal: opciones.signal,
    },
  );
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

export const getReglasRedondeo = (
  token: string,
  organizationId: string,
  signal?: AbortSignal,
) =>
  pedir<ReglaRedondeo[]>(
    token,
    organizationId,
    "",
    "No se pudieron leer las reglas de redondeo.",
    { signal },
  );

/** Alta (sin `id`) o edición. No cambia ningún precio. */
export const guardarReglaRedondeo = (
  token: string,
  organizationId: string,
  { id, destinos, ...regla }: Omit<ReglaRedondeo, "id"> & { id?: string },
) =>
  pedir<ReglaRedondeo>(
    token,
    organizationId,
    id ? `/${id}` : "",
    "No se pudo guardar la regla.",
    {
      method: id ? "PUT" : "POST",
      body: {
        nombre: regla.nombre,
        activa: regla.activa,
        alcance: regla.alcance,
        redondea: regla.redondea,
        tramos: regla.tramos,
        conPvp: regla.conPvp,
        todasLasListas: regla.todasLasListas,
        destinos: destinos.map((d) => d.id),
      },
    },
  );

export const borrarReglaRedondeo = (
  token: string,
  organizationId: string,
  id: string,
) =>
  pedir<{ ok: true }>(
    token,
    organizationId,
    `/${id}`,
    "No se pudo borrar la regla.",
    { method: "DELETE" },
  );

const recordadas = new Map<string, ReglaParaVentas[]>();
/** Las últimas que se leyeron en esta PC: Ventas abre sin esperar. */
export const reglasRecordadas = (organizationId: string) =>
  recordadas.get(organizationId);

/**
 * Las reglas activas, para mostrar en Ventas el precio redondeado. La copia
 * local de la PC guarda la respuesta: sin conexión se redondea igual.
 */
export async function getReglasParaVentas(
  token: string,
  organizationId: string,
): Promise<ReglaParaVentas[]> {
  const leidas = await pedir<ReglaParaVentas[]>(
    token,
    organizationId,
    "/para-ventas",
    "No se pudieron leer las reglas de redondeo.",
  );
  const antes = recordadas.get(organizationId);
  // Si no cambió nada se devuelve la misma: no se rearma el catálogo.
  if (antes && JSON.stringify(antes) === JSON.stringify(leidas)) return antes;
  recordadas.set(organizationId, leidas);
  return leidas;
}
