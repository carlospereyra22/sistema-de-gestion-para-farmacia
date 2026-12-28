import { apiFetch } from "./api-fetch";
import { conClaveDeOperacion } from "./clave-de-operacion";
import type { ReglasPuntos } from "./puntos-reglas";

/**
 * Puntos de clientes (SISTEMA-129): configuración de la farmacia, saldo e
 * historial de cada cliente. Ver docs/PUNTOS.md.
 */

const base = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1";

export type FormaDeSumar = "PERCENT" | "PER_AMOUNT";

/** Configuración tal como la devuelve la API (importes en centavos, como texto). */
export type ConfiguracionPuntos = {
  paused: boolean;
  posActive: boolean;
  catalogActive: boolean;
  earnMode: FormaDeSumar;
  earnPercentBps: number | null;
  earnStepMinor: string | null;
  pointValueMinor: string;
  /** Cuántos puntos valen pointValueMinor ("5 puntos = $1"). */
  pointsPerValue: number;
  minRedeemPoints: number;
  maxRedeemPercentBps: number;
  expiryMonths: number | null;
};

export type ConfiguracionGuardada = ConfiguracionPuntos & {
  habilitado: boolean;
  /** False: todavía no se configuró (se ven los valores iniciales). */
  guardada: boolean;
};

/** Si el programa está activo y en qué canales. */
export type EstadoPuntos = {
  habilitado: boolean;
  configurado: boolean;
  pausado: boolean;
  /** Canal Farmacia activo: el POS suma y canjea. */
  pos: boolean;
  catalogo: boolean;
  reglas: ConfiguracionPuntos | null;
};

export type MovimientoPuntos = {
  id: string;
  type: "EARN" | "REDEEM" | "REVERSAL" | "EXPIRE" | "ADJUSTMENT";
  channel: "POS" | "CATALOG" | null;
  points: number;
  remaining: number | null;
  expiresAt: string | null;
  saleId: string | null;
  accountMovementId: string | null;
  catalogOrderId: string | null;
  note: string | null;
  branchName: string | null;
  createdAt: string;
};

export type PedidoCatalogoParaVender = {
  id: string;
  number: number;
  status: "RECEIVED" | "CONFIRMED" | "DELIVERED";
  pointsReserved: number;
  totalMinor: string;
  createdAt: string;
};

export type PuntosCliente = {
  saldo: number;
  reservado: number;
  disponible: number;
  porVencer: { puntos: number; fecha: string } | null;
  movimientos: MovimientoPuntos[];
  total: number;
  pagina: number;
  paginas: number;
  pedidosCatalogo: PedidoCatalogoParaVender[];
};

/** Puntos de una venta o de un cobro, como los devuelve la API. */
export type PuntosOperacion = {
  earned: number;
  redeemed?: number;
  discountMinor?: string;
  balance: number;
};

const conToken = (token: string): HeadersInit => ({
  Authorization: `Bearer ${token}`,
  "Content-Type": "application/json",
});

const ruta = (organizationId: string, resto = "") =>
  `${base}/organizations/${organizationId}/puntos${resto}`;

async function error(response: Response, fallback: string): Promise<Error> {
  try {
    const result = (await response.json()) as { message?: string | string[] };
    return new Error(
      Array.isArray(result.message)
        ? result.message.join(", ")
        : (result.message ?? fallback),
    );
  } catch {
    return new Error(fallback);
  }
}

export async function getEstadoPuntos(
  token: string,
  organizationId: string,
): Promise<EstadoPuntos> {
  const response = await apiFetch(ruta(organizationId), {
    headers: conToken(token),
  });
  if (!response.ok)
    throw await error(response, "No se pudo ver el estado de los puntos.");
  return (await response.json()) as EstadoPuntos;
}

export async function getConfiguracionPuntos(
  token: string,
  organizationId: string,
): Promise<ConfiguracionGuardada> {
  const response = await apiFetch(ruta(organizationId, "/configuracion"), {
    headers: conToken(token),
  });
  if (!response.ok)
    throw await error(response, "No se pudo ver la configuración de puntos.");
  return (await response.json()) as ConfiguracionGuardada;
}

export async function guardarConfiguracionPuntos(
  token: string,
  organizationId: string,
  datos: ConfiguracionPuntos,
): Promise<ConfiguracionGuardada> {
  const response = await apiFetch(ruta(organizationId, "/configuracion"), {
    method: "PUT",
    headers: conToken(token),
    body: JSON.stringify(datos),
  });
  if (!response.ok)
    throw await error(response, "No se pudo guardar la configuración.");
  return (await response.json()) as ConfiguracionGuardada;
}

export async function getPuntosCliente(
  token: string,
  organizationId: string,
  customerId: string,
  pagina = 1,
): Promise<PuntosCliente> {
  const response = await apiFetch(
    ruta(organizationId, `/clientes/${customerId}?pagina=${pagina}`),
    { headers: conToken(token) },
  );
  if (!response.ok)
    throw await error(response, "No se pudieron ver los puntos del cliente.");
  return (await response.json()) as PuntosCliente;
}

export async function ajustarPuntos(
  token: string,
  organizationId: string,
  customerId: string,
  datos: { points: number; note: string; branchId?: string },
): Promise<{ id: string; saldo: number }> {
  return conClaveDeOperacion(
    ["puntos", organizationId, customerId, datos],
    async (requestId) => {
      const response = await apiFetch(
        ruta(organizationId, `/clientes/${customerId}/ajustes`),
        {
          method: "POST",
          headers: conToken(token),
          body: JSON.stringify({ ...datos, requestId }),
        },
      );
      if (!response.ok)
        throw await error(response, "No se pudo ajustar los puntos.");
      return (await response.json()) as { id: string; saldo: number };
    },
  );
}

/** Reglas para calcular en la web (vista previa; la API decide). */
export function reglasDe(configuracion: ConfiguracionPuntos): ReglasPuntos {
  return {
    earnMode: configuracion.earnMode,
    earnPercentBps: configuracion.earnPercentBps,
    earnStepMinor:
      configuracion.earnStepMinor === null
        ? null
        : BigInt(configuracion.earnStepMinor),
    pointValueMinor: BigInt(configuracion.pointValueMinor),
    pointsPerValue: configuracion.pointsPerValue ?? 1,
    minRedeemPoints: configuracion.minRedeemPoints,
    maxRedeemPercentBps: configuracion.maxRedeemPercentBps,
  };
}

/** "1.250 puntos". */
export function textoPuntos(puntos: number): string {
  return `${puntos.toLocaleString("es-AR")} ${Math.abs(puntos) === 1 ? "punto" : "puntos"}`;
}

/** Cómo se suman, en una línea ("10 % de lo que paga" / "1 punto cada $ 1.000"). */
export function textoFormaDeSumar(configuracion: ConfiguracionPuntos): string {
  if (configuracion.earnMode === "PER_AMOUNT")
    return `1 punto cada ${pesosTexto(configuracion.earnStepMinor ?? "0")}`;
  return `${((configuracion.earnPercentBps ?? 0) / 100).toLocaleString("es-AR")} % de lo que paga`;
}

export function pesosTexto(minor: string | bigint): string {
  const valor = typeof minor === "bigint" ? minor : BigInt(minor);
  const pesos = Number(valor) / 100;
  return `$ ${pesos.toLocaleString("es-AR", {
    minimumFractionDigits: valor % 100n === 0n ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
