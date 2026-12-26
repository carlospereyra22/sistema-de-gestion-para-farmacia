import type {
  AgendaDeTurnos,
  DatosDeTurno,
  EstadoDeTurno,
  DatosDeAtencion,
  DatosDeMascota,
  FichaDeMascota,
  FiltroDeProximos,
  PaginaDeMascotas,
  PaginaDeProximos,
} from "@gestion/contracts";

import { apiBaseUrl } from "./api";
import { apiFetch as fetch } from "./api-fetch";

/** Ya hay otro a esa hora: se puede dar igual, si la persona quiere. */
export class TurnoSuperpuesto extends Error {}

/** Mascotas de una veterinaria (SISTEMA-202). Necesita conexión. */
export async function pedir<T>(
  token: string,
  organizationId: string,
  ruta: string,
  envio?: { method: "POST" | "PATCH" | "PUT"; body: unknown },
  base = "mascotas",
): Promise<T> {
  const response = await fetch(
    `${apiBaseUrl}/organizations/${organizationId}/${base}${ruta}`,
    {
      ...(envio
        ? { method: envio.method, body: JSON.stringify(envio.body) }
        : {}),
      headers: {
        Authorization: `Bearer ${token}`,
        ...(envio ? { "Content-Type": "application/json" } : {}),
      },
    },
  );
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
      error?: string;
    };
    if (error.error === "TURNO_SUPERPUESTO")
      throw new TurnoSuperpuesto(String(error.message));
    // La lista de mensajes es la validación interna: no le sirve a la persona.
    throw new Error(
      typeof error.message === "string"
        ? error.message
        : envio
          ? "No se pudo guardar. Revisá los datos."
          : "No se pudo traer la información.",
    );
  }
  return (await response.json()) as T;
}

export type FiltrosDeMascotas = {
  buscar?: string;
  especie?: string;
  cliente?: string;
  archivadas?: boolean;
  pagina?: number;
};

export function getMascotas(
  token: string,
  organizationId: string,
  filtros: FiltrosDeMascotas,
) {
  const consulta = new URLSearchParams();
  if (filtros.buscar?.trim()) consulta.set("buscar", filtros.buscar.trim());
  if (filtros.especie) consulta.set("especie", filtros.especie);
  if (filtros.cliente) consulta.set("cliente", filtros.cliente);
  if (filtros.archivadas) consulta.set("archivadas", "true");
  consulta.set("pagina", String(filtros.pagina ?? 1));
  return pedir<PaginaDeMascotas>(token, organizationId, `?${consulta}`);
}

export const getProximos = (
  token: string,
  organizationId: string,
  filtro: FiltroDeProximos,
  pagina: number,
) =>
  pedir<PaginaDeProximos>(
    token,
    organizationId,
    `/proximos?filtro=${filtro}&pagina=${pagina}`,
  );

export const getMascota = (token: string, organizationId: string, id: string) =>
  pedir<FichaDeMascota>(token, organizationId, `/${id}`);

export const crearMascota = (
  token: string,
  organizationId: string,
  datos: DatosDeMascota & { id: string; customerId: string },
) =>
  pedir<{ id: string }>(token, organizationId, "", {
    method: "POST",
    body: datos,
  });

export const cambiarMascota = (
  token: string,
  organizationId: string,
  id: string,
  datos: DatosDeMascota & { customerId: string; expectedUpdatedAt: string },
) =>
  pedir<{ id: string }>(token, organizationId, `/${id}`, {
    method: "PATCH",
    body: datos,
  });

export const cambiarEstadoDeMascota = (
  token: string,
  organizationId: string,
  id: string,
  active: boolean,
) =>
  pedir<{ id: string }>(token, organizationId, `/${id}/estado`, {
    method: "POST",
    body: { active },
  });

export const cargarAtencion = (
  token: string,
  organizationId: string,
  mascotaId: string,
  datos: DatosDeAtencion & { id: string; turnoId?: string },
) =>
  pedir<{ id: string }>(token, organizationId, `/${mascotaId}/atenciones`, {
    method: "POST",
    body: datos,
  });

export const corregirAtencion = (
  token: string,
  organizationId: string,
  mascotaId: string,
  id: string,
  datos: DatosDeAtencion & { expectedUpdatedAt: string },
) =>
  pedir<{ id: string }>(
    token,
    organizationId,
    `/${mascotaId}/atenciones/${id}`,
    { method: "PATCH", body: datos },
  );

export const anularAtencion = (
  token: string,
  organizationId: string,
  mascotaId: string,
  id: string,
  motivo: string,
) =>
  pedir<{ id: string }>(
    token,
    organizationId,
    `/${mascotaId}/atenciones/${id}/anular`,
    { method: "POST", body: { motivo } },
  );

/** `proxima-lista`: ya está hecha. `avisada`: se le escribió al dueño. */
export const marcarProxima = (
  token: string,
  organizationId: string,
  mascotaId: string,
  id: string,
  proximaFecha: string,
  que: "proxima-lista" | "avisada",
) =>
  pedir<{ id: string }>(
    token,
    organizationId,
    `/${mascotaId}/atenciones/${id}/${que}`,
    { method: "POST", body: { proximaFecha } },
  );

const TURNOS = "mascotas-turnos";

export const getAgenda = (
  token: string,
  organizationId: string,
  branchId: string,
  desde: string,
  hasta: string,
) =>
  pedir<AgendaDeTurnos>(
    token,
    organizationId,
    `?${new URLSearchParams({ branchId, desde, hasta })}`,
    undefined,
    TURNOS,
  );

export const darTurno = (
  token: string,
  organizationId: string,
  datos: DatosDeTurno & { id: string; branchId: string },
) =>
  pedir<{ id: string }>(
    token,
    organizationId,
    "",
    { method: "POST", body: datos },
    TURNOS,
  );

export const cambiarTurno = (
  token: string,
  organizationId: string,
  id: string,
  datos: DatosDeTurno & { expectedUpdatedAt: string },
) =>
  pedir<{ id: string }>(
    token,
    organizationId,
    `/${id}`,
    { method: "PATCH", body: datos },
    TURNOS,
  );

export const cambiarEstadoDeTurno = (
  token: string,
  organizationId: string,
  id: string,
  estado: EstadoDeTurno,
) =>
  pedir<{ id: string }>(
    token,
    organizationId,
    `/${id}/estado`,
    { method: "POST", body: { estado } },
    TURNOS,
  );

export const turnoAvisado = (
  token: string,
  organizationId: string,
  id: string,
) =>
  pedir<{ id: string }>(
    token,
    organizationId,
    `/${id}/avisado`,
    { method: "POST", body: {} },
    TURNOS,
  );
