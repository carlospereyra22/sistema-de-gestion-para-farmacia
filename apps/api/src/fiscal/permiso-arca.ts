import { BadGatewayException } from "@nestjs/common";
import { arcaCaida, obj, parseXml, str } from "./arca-soap";
import type { FiscalEnvironment } from "./fiscal-environment";

// Permiso de acceso (WSAA). ARCA se lo da a quien firma con un certificado y
// dura 12 horas. Adentro lleva los CUIT que lo autorizaron en ese momento: una
// empresa nueva recién aparece en el permiso siguiente.

export type PermisoArca = {
  token: string;
  sign: string;
  emitido: Date;
  vence: Date;
};

const MINUTO = 60_000;

/**
 * Cuánto pasa hasta que ARCA acepta dar otro permiso al mismo certificado, según
 * el manual del desarrollador de WSAA (10.6). Avisa que puede cambiar.
 */
export const esperaEntrePermisos = (ambiente: FiscalEnvironment) =>
  (ambiente === "PRODUCTION" ? 2 : 10) * MINUTO;

/** Un permiso que vence enseguida no alcanza para mandar un comprobante. */
export const sigueVigente = (vence: Date | null, ahora = Date.now()) =>
  Boolean(vence && vence.getTime() > ahora + MINUTO);

export function leerPermiso(respuesta: Record<string, unknown>): PermisoArca {
  const ticket = obj(
    parseXml(str(respuesta.loginCmsReturn)).loginTicketResponse,
  );
  const credenciales = obj(ticket.credentials);
  const cabecera = obj(ticket.header);
  const vence = new Date(str(cabecera.expirationTime));
  const emitido = new Date(str(cabecera.generationTime));
  if (
    !str(credenciales.token) ||
    !str(credenciales.sign) ||
    Number.isNaN(vence.getTime()) ||
    !sigueVigente(vence)
  )
    throw new BadGatewayException("ARCA no devolvió un acceso vigente.");
  return {
    token: str(credenciales.token),
    sign: str(credenciales.sign),
    emitido: Number.isNaN(emitido.getTime()) ? new Date() : emitido,
    vence,
  };
}

/**
 * Los CUIT que ese permiso puede representar, o null si no se pudo leer. Sólo
 * sirve para saber si conviene pedir uno nuevo: quien decide es ARCA.
 */
export function cuitsDelPermiso(token: string): Set<string> | null {
  const xml = Buffer.from(token, "base64").toString("utf8");
  if (!/<relations?\b/.test(xml)) return null;
  return new Set(
    [...xml.matchAll(/<relation\b[^>]*\bkey="(\d{11})"/g)].map(
      ([, cuit]) => cuit!,
    ),
  );
}

/** ARCA dio un permiso hace un momento y no lo repite. */
export const yaDioUnPermiso = (codigo: string) =>
  /alreadyAuthenticated/i.test(codigo);

/**
 * Cuánto esperar después de un error al pedirlo. El manual pide 60 segundos si
 * falló el servicio y no insistir con lo demás hasta resolverlo; los envíos
 * automáticos vuelven a probar cada 15 minutos.
 */
export function esperaTrasError(codigo: string, ambiente: FiscalEnvironment) {
  if (yaDioUnPermiso(codigo)) return esperaEntrePermisos(ambiente);
  if (!codigo || arcaCaida(codigo)) return MINUTO;
  return 15 * MINUTO;
}
