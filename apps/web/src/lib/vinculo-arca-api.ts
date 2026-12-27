import type {
  DatosDeOtraEmpresa,
  EventoFiscal,
  IvaDeLosProductos,
  ModalidadFiscal,
  PuntosDeLaEmpresa,
  SeriesDeLaSucursal,
  VinculoArca,
} from "@gestion/contracts";
import { apiBaseUrl, errorFiscal } from "./api";
import { apiFetch } from "./api-fetch";

/**
 * Conexión de la empresa con ARCA (SISTEMA-207). Lo que cambia algo contesta
 * cómo quedó, así la pantalla no tiene que volver a preguntar.
 */
async function pedir(
  token: string,
  organizationId: string,
  ruta: string,
  fallback: string,
  {
    method = "GET",
    body,
    tipo = "application/json",
  }: { method?: string; body?: BodyInit; tipo?: string } = {},
) {
  const response = await apiFetch(
    `${apiBaseUrl}/organizations/${organizationId}/vinculo-arca${ruta}`,
    {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": tipo },
      ...(body === undefined ? {} : { body }),
    },
  );
  if (!response.ok) throw await errorFiscal(response, fallback);
  return response;
}

const leer = async <T>(
  token: string,
  org: string,
  ruta: string,
  fallback: string,
) => (await pedir(token, org, ruta, fallback)).json() as Promise<T>;

const cambiar = async (
  token: string,
  org: string,
  ruta: string,
  body: object,
  fallback: string,
  method = "POST",
) =>
  (
    await pedir(token, org, ruta, fallback, {
      method,
      body: JSON.stringify(body),
    })
  ).json() as Promise<VinculoArca>;

export const getVinculoArca = (token: string, org: string) =>
  leer<VinculoArca>(
    token,
    org,
    "",
    "No se pudo leer el estado de la facturación.",
  );

export const getHistorialFiscal = (token: string, org: string) =>
  leer<EventoFiscal[]>(
    token,
    org,
    "/historial",
    "No se pudo leer el historial.",
  );

export const getDatosDeOtrasEmpresas = (token: string, org: string) =>
  leer<DatosDeOtraEmpresa[]>(
    token,
    org,
    "/otras-empresas",
    "No se pudieron leer los datos de tus otras empresas.",
  );

/** Cuántos productos se facturan con cada IVA. */
export const getIvaDeProductos = (token: string, org: string) =>
  leer<IvaDeLosProductos>(
    token,
    org,
    "/iva",
    "No se pudo leer el IVA de los productos.",
  );

export const confirmarIva = (token: string, org: string) =>
  cambiar(token, org, "/iva", {}, "No se pudo confirmar el IVA.");

/** Si cada cobro de la sucursal arranca en Factura o en comprobante interno. */
export const elegirComprobanteHabitual = (
  token: string,
  org: string,
  branchId: string,
  factura: boolean,
) =>
  cambiar(
    token,
    org,
    `/comprobante-habitual/${branchId}`,
    { factura },
    "No se pudo guardar con qué empieza cada cobro.",
    "PUT",
  );

export const elegirModalidad = (
  token: string,
  org: string,
  modo: ModalidadFiscal,
) =>
  cambiar(
    token,
    org,
    "/modalidad",
    { modo },
    "No se pudo cambiar cómo se conecta la empresa.",
  );

/** «Ya hice la autorización»: avisa, no habilita nada. */
export const avisarAutorizacion = (token: string, org: string) =>
  cambiar(token, org, "/aviso", {}, "No se pudo mandar el aviso.");

export const subirConstancia = async (
  token: string,
  org: string,
  archivo: File,
) =>
  (
    await pedir(
      token,
      org,
      `/constancias?nombre=${encodeURIComponent(archivo.name)}`,
      "No se pudo subir la constancia.",
      { method: "POST", tipo: "application/octet-stream", body: archivo },
    )
  ).json() as Promise<VinculoArca>;

export const getConstancia = async (token: string, org: string, id: string) =>
  (
    await pedir(
      token,
      org,
      `/constancias/${id}`,
      "No se pudo abrir el archivo.",
    )
  ).blob();

/** Le pregunta a ARCA si reconoce la autorización, sin emitir nada. */
export const verificarAutorizacion = (token: string, org: string) =>
  cambiar(token, org, "/verificar", {}, "No se pudo verificar con ARCA.");

export const desvincularArca = (token: string, org: string) =>
  cambiar(token, org, "/desvincular", {}, "No se pudo desvincular.");

export const getPuntosDeArca = (token: string, org: string) =>
  leer<PuntosDeLaEmpresa>(
    token,
    org,
    "/puntos",
    "No se pudieron leer los puntos de venta.",
  );

export const asignarPunto = (
  token: string,
  org: string,
  branchId: string,
  input: { punto: number; exclusivo: boolean; confirmarCambio?: boolean },
) =>
  cambiar(
    token,
    org,
    `/puntos/${branchId}`,
    input,
    "No se pudo guardar el punto de venta.",
    "PUT",
  );

/** Por qué número va el punto de la sucursal, o el que se está por elegir. */
export const getSeries = (
  token: string,
  org: string,
  branchId: string,
  punto?: number,
) =>
  leer<SeriesDeLaSucursal>(
    token,
    org,
    `/puntos/${branchId}/series${punto ? `?punto=${punto}` : ""}`,
    "No se pudo leer la numeración en ARCA.",
  );
