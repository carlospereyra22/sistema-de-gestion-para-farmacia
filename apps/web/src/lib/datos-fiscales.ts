import type { DatosDeOtraEmpresa } from "@gestion/contracts";
import type { DatosDePadron, FiscalProfile } from "./api";
import { avisoCuit } from "./cuit";

/**
 * Datos de la farmacia para facturar (SISTEMA-96): vista previa de la
 * validación y autocompletado desde el padrón de ARCA. La validación de verdad
 * la hace el servidor al guardar.
 */

/** Los que se escriben; `aConRetencion` es una opción. */
export type CampoFiscal = Exclude<keyof FiscalProfile, "aConRetencion">;

/** Condiciones del padrón → las del perfil fiscal. */
const condiciones: Record<string, string> = {
  Monotributista: "MONOTAX",
  Exento: "EXEMPT",
  "Responsable inscripto": "REGISTERED",
};

/** Condición del perfil fiscal, como se lee en pantalla. */
export const NOMBRE_DE_CONDICION: Record<string, string> = {
  MONOTAX: "Monotributista",
  EXEMPT: "Exento",
  REGISTERED: "Responsable inscripto",
};

export function esResponsableInscripto(vatCondition: string): boolean {
  return vatCondition === "REGISTERED";
}

/** ¿La fecha AAAA-MM-DD existe y no es futura? */
export function fechaDeInicioValida(valor: string, hoy = new Date()): boolean {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!partes) return false;
  const [anio, mes, dia] = [
    Number(partes[1]),
    Number(partes[2]),
    Number(partes[3]),
  ];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia &&
    anio >= 1900 &&
    fecha.getTime() <= hoy.getTime()
  );
}

/** Avisos por campo para mostrar debajo de cada uno (sin bloquear el borrador). */
export function avisosDeDatosFiscales(
  perfil: FiscalProfile,
  hoy = new Date(),
): Partial<Record<CampoFiscal, string>> {
  const avisos: Partial<Record<CampoFiscal, string>> = {};
  const cuit = avisoCuit(perfil.cuit);
  if (cuit) avisos.cuit = cuit;
  if (perfil.activityStart && !fechaDeInicioValida(perfil.activityStart, hoy))
    avisos.activityStart =
      "Revisá la fecha: tiene que existir y no ser futura.";
  if (
    perfil.postalCode &&
    !/^[A-Za-z]?\d{4}[A-Za-z]{0,3}$/.test(perfil.postalCode.trim())
  )
    avisos.postalCode =
      "Revisá el código postal (por ejemplo 3300 o N3300ABC).";
  return avisos;
}

/** Cómo llama el servidor a cada dato que falta y qué campo es. */
const CAMPO_DE: Record<string, CampoFiscal> = {
  "Razón social": "legalName",
  CUIT: "cuit",
  "Condición frente al IVA": "vatCondition",
  "Domicilio fiscal": "address",
  Localidad: "city",
  Provincia: "province",
  "Inicio de actividades": "activityStart",
};

/** Marca los campos vacíos entre los que el servidor dijo que faltan. */
export function camposSinCompletar(
  faltan: string[],
  perfil: FiscalProfile,
): Partial<Record<CampoFiscal, string>> {
  return Object.fromEntries(
    faltan
      .map((dato) => CAMPO_DE[dato])
      .filter((campo) => campo && !perfil[campo].trim())
      .map((campo) => [campo, "Falta completar este dato."]),
  );
}

/**
 * Los de otra empresa del mismo dueño que factura con el mismo CUIT: todos estos
 * datos son del CUIT, también el domicilio fiscal.
 */
export const perfilDesdeOtraEmpresa = (
  otra: DatosDeOtraEmpresa,
): FiscalProfile => ({
  cuit: otra.cuit,
  legalName: otra.razonSocial,
  vatCondition: otra.condicionIva,
  aConRetencion: otra.aConRetencion,
  grossIncomeId: otra.ingresosBrutos,
  activityStart: otra.inicioActividades,
  address: otra.domicilio,
  city: otra.localidad,
  province: otra.provincia,
  postalCode: otra.codigoPostal,
});

/** Completa el perfil con lo que devolvió el padrón de ARCA. */
export function perfilDesdePadron(
  perfil: FiscalProfile,
  padron: DatosDePadron,
): FiscalProfile {
  return {
    ...perfil,
    cuit: padron.cuit,
    legalName: padron.nombre || perfil.legalName,
    address: padron.domicilio || perfil.address,
    city: padron.localidad || perfil.city,
    province: padron.provincia || perfil.province,
    postalCode: padron.codigoPostal || perfil.postalCode,
    vatCondition: condiciones[padron.condicionIva] ?? perfil.vatCondition,
  };
}
