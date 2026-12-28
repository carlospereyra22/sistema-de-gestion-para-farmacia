import { apiBaseUrl, createSale, type Sale } from "./api";
import { apiFetch } from "./api-fetch";

/** Cobro con Mercado Pago (SISTEMA-136). Ver docs/MERCADO_PAGO.md. */

export type EstadoCobroMp =
  | "CREANDO"
  | "PENDIENTE"
  | "PAGADO"
  | "CANCELADO"
  | "VENCIDO"
  | "RECHAZADO"
  | "DEVUELTO";

export type CobroMp = {
  id: string;
  estado: EstadoCobroMp;
  amountMinor: string;
  totalMinor: string;
  clientOperationId: string;
  qrData: string | null;
  detalle: string | null;
  saleId: string | null;
  venceAt: string;
  pagadoAt: string | null;
};

export type DevolucionMp = {
  id: string;
  estado: "PENDIENTE" | "HECHA" | "RECHAZADA";
  amountMinor: string;
  saleId: string | null;
  motivo: string;
  detalle: string | null;
  createdAt: string;
};

export type PendientesMp = {
  cobros: (CobroMp & { productos: { nombre: string; cantidad: number }[] })[];
  devoluciones: DevolucionMp[];
};

export type DisponibilidadMp = {
  /** La sucursal cobra con QR: se muestra el medio. */
  visible: boolean;
  /** Se muestra apagado, con este motivo. */
  motivo: string | null;
  /** Cobros sin venta y devoluciones sin terminar. */
  pendientes: number;
};

export type UbicacionMp = {
  calle: string;
  numero: string;
  ciudad: string;
  provincia: string;
  latitud: number;
  longitud: number;
  referencia?: string;
};

export type DireccionDelPuntoMp = {
  provincia: string | null;
  ciudad: string | null;
  calle: string;
  /** Vacío si el mapa no tiene la altura. */
  numero: string;
};

export type ConfiguracionMp = {
  habilitado: boolean;
  disponible: boolean;
  conexion: {
    estado: "ACTIVA" | "REVINCULAR";
    nombre: string | null;
    cuenta: string;
    esPrueba: boolean;
    conectadaAt: string;
    venceAt: string | null;
    /** Tiene la clave pública que pide el formulario de tarjeta (SISTEMA-179). */
    conClavePublica: boolean;
    /** Habilitada para cobrar en el catálogo online, aparte del QR. */
    catalogo: boolean;
  } | null;
  /** Ya hizo al menos una venta con QR. */
  primerCobro: boolean;
  provincias: string[];
  sucursales: {
    id: string;
    name: string;
    address: string;
    city: string;
    province: string;
    alta: boolean;
    activa: boolean;
    ubicacion: UbicacionMp | null;
  }[];
};

/** Lo que se manda al registrar la venta, tal cual. */
export type VentaParaCobrar = Parameters<typeof createSale>[3];

async function pedir<T>(
  token: string,
  ruta: string,
  opciones: { method?: string; body?: unknown } = {},
): Promise<T> {
  const response = await apiFetch(`${apiBaseUrl}/${ruta}`, {
    method: opciones.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    ...(opciones.body !== undefined
      ? { body: JSON.stringify(opciones.body) }
      : {}),
  });
  if (!response.ok) {
    const { message } = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new Error(message || "No se pudo completar con Mercado Pago.");
  }
  return (await response.json()) as T;
}

/** Lo que impide cambiar la cuenta (SISTEMA-182), con el texto de qué hacer. */
export type PendientesDeCuentaMp = {
  /** Cobros con QR sin venta o devoluciones de Ventas. */
  enVentas: number;
  pedidos: {
    tipo: "COBRO_EN_CURSO" | "REVISAR" | "DEVOLUCION" | "PAGADO_SIN_ENTREGAR";
    orderId: string;
    numero: number;
    hasta: string | null;
    texto: string;
  }[];
};

/** Cambió la cuenta o una sucursal: Ventas vuelve a mirar si puede cobrar. */
export const EVENTO_MERCADO_PAGO_CAMBIO = "farmatec:mercado-pago-cambio";

const avisar = (datos: ConfiguracionMp) => {
  window.dispatchEvent(new Event(EVENTO_MERCADO_PAGO_CAMBIO));
  return datos;
};

const deSucursal = (organizationId: string, branchId: string) =>
  `organizations/${organizationId}/branches/${branchId}/mercado-pago`;
const deFarmacia = (organizationId: string) =>
  `organizations/${organizationId}/mercado-pago`;
const enviar = (body: unknown = {}, method = "POST") => ({ method, body });

export const mercadoPagoApi = {
  disponibilidad: (token: string, org: string, branch: string) =>
    pedir<DisponibilidadMp>(token, deSucursal(org, branch)),
  pendientes: (token: string, org: string, branch: string) =>
    pedir<PendientesMp>(token, `${deSucursal(org, branch)}/pendientes`),
  crear: (
    token: string,
    org: string,
    branch: string,
    body: { requestId: string; venta: VentaParaCobrar },
  ) => pedir<CobroMp>(token, `${deSucursal(org, branch)}/cobros`, enviar(body)),
  consultar: (token: string, org: string, branch: string, id: string) =>
    pedir<CobroMp>(token, `${deSucursal(org, branch)}/cobros/${id}`),
  cancelar: (token: string, org: string, branch: string, id: string) =>
    pedir<CobroMp>(
      token,
      `${deSucursal(org, branch)}/cobros/${id}/cancelar`,
      enviar(),
    ),
  registrar: (
    token: string,
    org: string,
    branch: string,
    id: string,
    cashSessionId?: string,
  ) =>
    pedir<Sale>(
      token,
      `${deSucursal(org, branch)}/cobros/${id}/registrar`,
      enviar({ cashSessionId }),
    ),
  devolver: (
    token: string,
    org: string,
    branch: string,
    id: string,
    motivo: string,
  ) =>
    pedir<DevolucionMp>(
      token,
      `${deSucursal(org, branch)}/cobros/${id}/devolver`,
      enviar({ motivo }),
    ),
  reintentar: (token: string, org: string, branch: string, id: string) =>
    pedir<DevolucionMp>(
      token,
      `${deSucursal(org, branch)}/devoluciones/${id}/reintentar`,
      enviar(),
    ),

  configuracion: (token: string, org: string) =>
    pedir<ConfiguracionMp>(token, deFarmacia(org)),
  ciudades: (token: string, org: string, provincia: string) =>
    pedir<{ ciudades: string[] }>(
      token,
      `${deFarmacia(org)}/ciudades?provincia=${encodeURIComponent(provincia)}`,
    ),
  /** La dirección de un punto del mapa; null si no se encontró. */
  direccion: (
    token: string,
    org: string,
    punto: { latitud: number; longitud: number },
  ) =>
    pedir<{ direccion: DireccionDelPuntoMp | null }>(
      token,
      `${deFarmacia(org)}/direccion?latitud=${punto.latitud}&longitud=${punto.longitud}`,
    ),
  /** «Habilitar en el catálogo» (SISTEMA-179). */
  cambiarCatalogo: (token: string, org: string, habilitar: boolean) =>
    pedir<ConfiguracionMp>(
      token,
      `${deFarmacia(org)}/catalogo`,
      enviar({ habilitar }, "PATCH"),
    ).then(avisar),
  /** Consulta la cuenta sin hacer ningún cargo (SISTEMA-179). */
  probar: (token: string, org: string) =>
    pedir<{
      cuenta: string;
      nombre: string | null;
      esPrueba: boolean;
      conClavePublica: boolean;
      probadaAt: string;
    }>(token, `${deFarmacia(org)}/probar`, enviar()),
  conectar: (token: string, org: string) =>
    pedir<{ url: string }>(token, `${deFarmacia(org)}/conectar`, enviar()),
  vincular: (
    token: string,
    org: string,
    datos: { code: string; state: string },
  ) =>
    pedir<ConfiguracionMp>(
      token,
      `${deFarmacia(org)}/vincular`,
      enviar(datos),
    ).then(avisar),
  /** Qué impide desconectar o cambiar la cuenta, y qué hacer (SISTEMA-182). */
  pendientesDeCuenta: (token: string, org: string) =>
    pedir<PendientesDeCuentaMp>(
      token,
      `${deFarmacia(org)}/pendientes-de-cuenta`,
    ),
  desconectar: (token: string, org: string) =>
    pedir<ConfiguracionMp>(
      token,
      `${deFarmacia(org)}/desconectar`,
      enviar(),
    ).then(avisar),
  activarSucursal: (
    token: string,
    org: string,
    branch: string,
    ubicacion: UbicacionMp,
  ) =>
    pedir<ConfiguracionMp>(
      token,
      `${deFarmacia(org)}/sucursales/${branch}`,
      enviar(ubicacion, "PUT"),
    ).then(avisar),
  cambiarSucursal: (
    token: string,
    org: string,
    branch: string,
    activa: boolean,
  ) =>
    pedir<ConfiguracionMp>(
      token,
      `${deFarmacia(org)}/sucursales/${branch}`,
      enviar({ activa }, "PATCH"),
    ).then(avisar),
};
