import { apiFetch } from "../lib/api-fetch";
import { apiBaseUrl } from "../lib/api";
import { FinanzasError, type AlcanceFinanzas } from "./api";

/**
 * Link para el contador (SISTEMA-151): el dueño lo genera y decide si el
 * contador sólo ve o también modifica Finanzas.
 */

export type AccesoContador = "VER" | "MODIFICAR";

export type Contador = {
  userId: string;
  email: string;
  nombre: string | null;
  acceso: AccesoContador | null;
  /** Si además de Contabilidad ve Tesorería (SISTEMA-160). */
  conTesoreria: boolean;
  activo: boolean;
  otrosRoles: boolean;
  desde: string;
};

export type InvitacionPendiente = {
  id: string;
  acceso: AccesoContador;
  conTesoreria: boolean;
  creadoPor: string;
  creadaAt: string;
  expiraAt: string;
};

async function leer<T>(respuesta: Response): Promise<T> {
  if (!respuesta.ok) {
    const error = (await respuesta.json().catch(() => ({}))) as {
      message?: string | string[];
    };
    throw new FinanzasError(
      Array.isArray(error.message)
        ? error.message.join(" ")
        : (error.message ?? "No se pudo completar la operación."),
      respuesta.status,
    );
  }
  return respuesta.json() as Promise<T>;
}

const conSesion = <T>(
  alcance: AlcanceFinanzas,
  ruta: string,
  metodo: "GET" | "POST" | "PATCH" | "DELETE" = "GET",
  cuerpo?: unknown,
) =>
  apiFetch(
    `${apiBaseUrl}/organizations/${alcance.organizationId}/finanzas/contadores${ruta}`,
    {
      method: metodo,
      headers: {
        Authorization: `Bearer ${alcance.token}`,
        "Content-Type": "application/json",
      },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    },
  ).then((respuesta) => leer<T>(respuesta));

export const obtenerContadores = (alcance: AlcanceFinanzas) =>
  conSesion<{ contadores: Contador[]; invitaciones: InvitacionPendiente[] }>(
    alcance,
    "",
  );

export const invitarContador = (
  alcance: AlcanceFinanzas,
  acceso: AccesoContador,
  conTesoreria: boolean,
) =>
  conSesion<{
    id: string;
    codigo: string;
    acceso: AccesoContador;
    conTesoreria: boolean;
    expiraAt: string;
  }>(alcance, "/invitaciones", "POST", { acceso, conTesoreria });

export const anularInvitacion = (alcance: AlcanceFinanzas, id: string) =>
  conSesion<{ id: string }>(alcance, `/invitaciones/${id}/anular`, "POST");

/** null le quita el acceso. */
export const cambiarAccesoContador = (
  alcance: AlcanceFinanzas,
  userId: string,
  acceso: AccesoContador | null,
  /** Sin decir, queda como estaba. */
  conTesoreria?: boolean,
) =>
  conSesion<{ userId: string }>(alcance, `/${userId}`, "PATCH", {
    acceso,
    ...(conTesoreria === undefined ? {} : { conTesoreria }),
  });

/** Lo saca de la lista: borra su acceso a la farmacia, no su historial. */
export const quitarContador = (alcance: AlcanceFinanzas, userId: string) =>
  conSesion<{ userId: string; quitado: true; conservaOtrosRoles: boolean }>(
    alcance,
    `/${userId}`,
    "DELETE",
  );

/** La dirección que se le pasa al contador. */
export const linkDeInvitacion = (
  codigo: string,
  origen = window.location.origin,
) => `${origen}/contador/${codigo}`;

/** El código de la dirección /contador/<código>, o null. */
export function codigoDeLaDireccion(pathname: string): string | null {
  const encontrado = /^\/contador\/([A-Za-z0-9_-]{43})\/?$/.exec(pathname);
  return encontrado?.[1] ?? null;
}

// --- Sin sesión: lo que abre el contador ---
// Se usa fetch directo: sin sesión no hay token que renovar.

export const verInvitacion = (codigo: string) =>
  fetch(`${apiBaseUrl}/invitaciones-contador/${codigo}`).then((respuesta) =>
    leer<{
      farmacia: string;
      acceso: AccesoContador;
      conTesoreria?: boolean;
      expiraAt: string;
    }>(respuesta),
  );

export const aceptarInvitacion = (
  codigo: string,
  datos: { email: string; password: string; nombre?: string },
) =>
  fetch(`${apiBaseUrl}/invitaciones-contador/${codigo}/aceptar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  }).then((respuesta) =>
    leer<{ email: string; usuarioNuevo: boolean }>(respuesta),
  );
