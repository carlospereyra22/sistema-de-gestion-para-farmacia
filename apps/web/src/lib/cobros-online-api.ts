import { apiBaseUrl } from "./api";
import { apiFetch } from "./api-fetch";
import type { PendientesDeCuentaMp } from "./mercado-pago-api";

/** Con quiénes se conecta la empresa cargando las claves de su cuenta. */
export type ProveedorDeCobros = "MODO" | "PAYWAY";

/** Cuenta de MODO o de Payway de la empresa (SISTEMA-225). Nunca trae claves. */
export type ConexionDeCobros = {
  proveedor: ProveedorDeCobros;
  /** La plataforma lo habilitó para la empresa. */
  habilitado: boolean;
  /** Con este proveedor la tienda ya puede cobrar. */
  cobraEnLaTienda: boolean;
  /** Qué cuentas acepta el servidor: de prueba o reales. */
  entorno: "PRUEBA" | "PRODUCCION";
  conexion: {
    estado: "ACTIVA" | "REVINCULAR";
    /** Usuario de MODO o Site ID de Payway. */
    cuenta: string;
    procesador: string | null;
    clavePublica: string | null;
    conectadaAt: string;
    verificadaAt: string | null;
    catalogo: boolean;
  } | null;
  primerCobro: boolean;
};

export type ClavesDeCobros = {
  cuenta: string;
  /** Vacía: queda la guardada. */
  clave?: string;
  clavePublica?: string;
  procesador?: string;
};

async function pedir<T>(
  token: string,
  organizationId: string,
  proveedor: ProveedorDeCobros,
  ruta = "",
  opciones: { method?: string; body?: unknown } = {},
): Promise<T> {
  const response = await apiFetch(
    `${apiBaseUrl}/organizations/${organizationId}/cobros-online/${proveedor}${ruta}`,
    {
      method: opciones.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      ...(opciones.body !== undefined
        ? { body: JSON.stringify(opciones.body) }
        : {}),
    },
  );
  if (!response.ok) {
    const { message } = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new Error(message || "No se pudo completar. Probá de nuevo.");
  }
  return (await response.json()) as T;
}

export const cobrosOnlineApi = {
  leer: (token: string, org: string, proveedor: ProveedorDeCobros) =>
    pedir<ConexionDeCobros>(token, org, proveedor),
  conectar: (
    token: string,
    org: string,
    proveedor: ProveedorDeCobros,
    claves: ClavesDeCobros,
  ) =>
    pedir<ConexionDeCobros>(token, org, proveedor, "", {
      method: "PUT",
      body: claves,
    }),
  /** Prueba las claves guardadas sin cobrar. */
  probar: (token: string, org: string, proveedor: ProveedorDeCobros) =>
    pedir<ConexionDeCobros>(token, org, proveedor, "/probar", {
      method: "POST",
      body: {},
    }),
  cambiarTienda: (
    token: string,
    org: string,
    proveedor: ProveedorDeCobros,
    habilitar: boolean,
  ) =>
    pedir<ConexionDeCobros>(token, org, proveedor, "/tienda", {
      method: "PATCH",
      body: { habilitar },
    }),
  /** Qué impide desconectar o cambiar la cuenta, y qué hacer. */
  pendientes: (token: string, org: string, proveedor: ProveedorDeCobros) =>
    pedir<Pick<PendientesDeCuentaMp, "pedidos">>(
      token,
      org,
      proveedor,
      "/pendientes",
    ),
  desconectar: (token: string, org: string, proveedor: ProveedorDeCobros) =>
    pedir<ConexionDeCobros>(token, org, proveedor, "/desconectar", {
      method: "POST",
      body: {},
    }),
};
