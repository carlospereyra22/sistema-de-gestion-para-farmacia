import type {
  EmpresaVinculada,
  ProveedorFiscal,
  PruebaDeCertificado,
} from "@gestion/contracts";
import { platformFile, platformRequest } from "./platform-api";

// Facturación con autorización, del lado de la plataforma (SISTEMA-207).

const RUTA = "/arca";

export const getProveedorFiscal = (token: string) =>
  platformRequest<ProveedorFiscal>(token, `${RUTA}/proveedor`);

/** ¿Anda la factura electrónica de ARCA en este momento? */
export const getEstadoDeArca = (token: string) =>
  platformRequest<{ anda: boolean }>(token, `${RUTA}/estado`);

export const guardarProveedorFiscal = (
  token: string,
  input: { cuit: string; nombre: string; confirmarOtroCuit?: boolean },
) => platformRequest<ProveedorFiscal>(token, `${RUTA}/proveedor`, input, "PUT");

export const prepararCertificado = (
  token: string,
  input: { alias: string; reemplazar?: boolean },
) => platformRequest<ProveedorFiscal>(token, `${RUTA}/certificados`, input);

export const getSolicitudDeCertificado = (token: string, id: string) =>
  platformRequest<{ csr: string; filename: string }>(
    token,
    `${RUTA}/certificados/${id}/solicitud`,
  );

export const cargarCertificado = (
  token: string,
  id: string,
  certificado: string,
) =>
  platformRequest<ProveedorFiscal>(
    token,
    `${RUTA}/certificados/${id}/archivo`,
    {
      certificado,
    },
  );

/** Le pide el acceso a ARCA con ese certificado, sin emitir nada. */
export const probarCertificado = (token: string, id: string) =>
  platformRequest<PruebaDeCertificado>(
    token,
    `${RUTA}/certificados/${id}/probar`,
    {},
  );

export const activarCertificado = (
  token: string,
  id: string,
  confirmarFaltantes = false,
) =>
  platformRequest<ProveedorFiscal>(
    token,
    `${RUTA}/certificados/${id}/activar`,
    {
      confirmarFaltantes,
    },
  );

export const frenarFacturacion = (token: string, motivo: string) =>
  platformRequest<ProveedorFiscal>(token, `${RUTA}/frenar`, { motivo });

export const reanudarFacturacion = (token: string) =>
  platformRequest<ProveedorFiscal>(token, `${RUTA}/reanudar`, {});

export const getEmpresasVinculadas = (token: string) =>
  platformRequest<EmpresaVinculada[]>(token, `${RUTA}/empresas`);

const cambio = (
  token: string,
  id: string,
  accion: string,
  input: object = {},
) =>
  platformRequest<EmpresaVinculada[]>(
    token,
    `${RUTA}/empresas/${id}/${accion}`,
    input,
  );

export const marcarPasosDeEmpresa = (
  token: string,
  id: string,
  pasos: { designacionAceptada?: boolean; computadorAsociado?: boolean },
) => cambio(token, id, "pasos", pasos);

export const aprobarEmpresa = (
  token: string,
  id: string,
  input: { cuit: string; motivo?: string; confirmarOtroDueno?: boolean },
) => cambio(token, id, "aprobar", input);

export const pedirCorreccion = (token: string, id: string, nota: string) =>
  cambio(token, id, "corregir", { nota });

export const pausarEmpresa = (token: string, id: string, motivo: string) =>
  cambio(token, id, "pausar", { motivo });

export const reanudarEmpresa = (token: string, id: string) =>
  cambio(token, id, "reanudar");

export const verificarEmpresa = (token: string, id: string) =>
  cambio(token, id, "verificar");

export const getConstanciaDeEmpresa = (
  token: string,
  id: string,
  constanciaId: string,
) => platformFile(token, `${RUTA}/empresas/${id}/constancias/${constanciaId}`);
