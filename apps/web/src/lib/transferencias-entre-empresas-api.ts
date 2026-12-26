import type {
  EleccionAlRecibir,
  EmpresaDestino,
  ProductoDeDestino,
  RecepcionEntreEmpresas,
  ResumenEntreEmpresas,
} from "@gestion/contracts";

import { apiBaseUrl } from "./api";
import { apiFetch as fetch } from "./api-fetch";

// Transferencias entre empresas del mismo dueño (SISTEMA-203). A diferencia de
// las de siempre, no quedan guardadas en la PC: necesitan internet.

export type SucursalEnUso = {
  token: string;
  organizationId: string;
  branchId: string;
};

/** Se recibió algo: la campana vuelve a contar lo que falta. */
export const EVENTO_MERCADERIA_RECIBIDA = "transferencias:recibida";

/** Va algo bajo receta a una empresa que no es farmacia: decide la persona. */
export class FaltaAceptarReceta extends Error {
  readonly empresa: string;
  readonly productos: readonly string[];
  constructor(
    mensaje: string,
    { empresa, productos }: { empresa: string; productos: readonly string[] },
  ) {
    super(mensaje);
    this.empresa = empresa;
    this.productos = productos;
  }
}

async function pedir<T>(
  { token, organizationId, branchId }: SucursalEnUso,
  ruta: string,
  envio?: object,
): Promise<T> {
  const response = await fetch(
    `${apiBaseUrl}/organizations/${organizationId}/branches/${branchId}/transfers${ruta}`,
    {
      ...(envio ? { method: "POST", body: JSON.stringify(envio) } : {}),
      headers: {
        Authorization: `Bearer ${token}`,
        ...(envio ? { "Content-Type": "application/json" } : {}),
      },
    },
  );
  if (response.ok) return (await response.json()) as T;
  const error = (await response.json().catch(() => ({}))) as {
    code?: string;
    message?: string | string[];
    details?: { empresa: string; productos: string[] };
  };
  if (error.code === "CONFIRMAR_RECETA" && error.details)
    throw new FaltaAceptarReceta(String(error.message), error.details);
  // La lista de mensajes es la validación interna: no le sirve a la persona.
  throw new Error(
    typeof error.message === "string"
      ? error.message
      : envio
        ? "No se pudo guardar. Revisá los datos."
        : "No se pudo traer la información.",
  );
}

/** Las otras empresas del mismo dueño, puedan recibir ahora o no. */
export const getEmpresasDestino = async (sucursal: SucursalEnUso) =>
  (await pedir<{ empresas: EmpresaDestino[] }>(sucursal, "/destinos")).empresas;

/** Cuántas mandaron otras empresas y esta sucursal todavía no recibió. */
export const getPorRecibir = async (sucursal: SucursalEnUso) =>
  (await pedir<{ cantidad: number }>(sucursal, "/por-recibir")).cantidad;

export const prepararParaOtraEmpresa = async (
  sucursal: SucursalEnUso,
  datos: {
    destinationBranchId: string;
    items: { lotId: string; quantity: number }[];
    /** Aceptó mandar algo bajo receta a una empresa que no es farmacia. */
    confirmaReceta?: boolean;
  },
) => {
  // Cargado sin internet: el servidor todavía no conoce ese lote.
  if (datos.items.some(({ lotId }) => lotId.startsWith("sin-enviar:")))
    throw new Error(
      "Ese lote se cargó sin internet y todavía no se envió. Esperá a que se envíe y probá de nuevo.",
    );
  await pedir(sucursal, "", {
    ...datos,
    clientOperationId: crypto.randomUUID(),
  });
};

export const despacharAOtraEmpresa = (
  sucursal: SucursalEnUso,
  id: string,
  comprobante: string,
) =>
  pedir(sucursal, `/${id}/dispatch`, comprobante.trim() ? { comprobante } : {});

export const getRecepcion = (sucursal: SucursalEnUso, id: string) =>
  pedir<RecepcionEntreEmpresas>(sucursal, `/${id}/recepcion`);

/** Los productos de acá que coinciden con lo escrito. */
export const buscarParaRecibir = async (
  sucursal: SucursalEnUso,
  id: string,
  productId: string,
  texto: string,
) =>
  (
    await pedir<{ productos: ProductoDeDestino[] }>(
      sucursal,
      `/${id}/recepcion/buscar?${new URLSearchParams({ productId, texto })}`,
    )
  ).productos;

export const recibirDeOtraEmpresa = (
  sucursal: SucursalEnUso,
  id: string,
  productos: EleccionAlRecibir[],
) => pedir(sucursal, `/${id}/receive`, { productos });

/** Sólo quien envía y mientras no se recibió. También dentro de una empresa. */
export const cancelarTransferencia = (
  sucursal: SucursalEnUso,
  id: string,
  motivo: string,
) => pedir(sucursal, `/${id}/cancel`, motivo.trim() ? { motivo } : {});

export const getResumenEntreEmpresas = (
  sucursal: SucursalEnUso,
  periodo: { desde: string; hasta: string },
) =>
  pedir<ResumenEntreEmpresas>(
    sucursal,
    `/entre-empresas?${new URLSearchParams(periodo)}`,
  );
