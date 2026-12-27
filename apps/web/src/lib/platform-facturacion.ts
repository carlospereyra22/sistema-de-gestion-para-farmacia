import type {
  AmbienteFiscal,
  CertificadoDelProveedor,
  EmpresaVinculada,
  ProveedorFiscal,
} from "@gestion/contracts";
import type { StatusTone } from "../data-table";
import { fechaDelInstante } from "./finanzas";
import {
  AVISAR_ANTES_DIAS,
  diasHasta,
  textoDeVencimiento,
} from "./vencimiento-de-certificado";

// Facturación con autorización, vista desde el panel (SISTEMA-207). Sólo ordena
// y nombra lo que contesta el servidor: no decide nada.

export type AvisoDelPanel = {
  tono: "rose" | "amber";
  titulo: string;
  detalle: string;
};

/** Lo que hay que resolver del certificado, lo más grave primero. */
export function avisosDelProveedor(
  { proveedor, frenado, enUso, preparado, problema }: ProveedorFiscal,
  ahora = Date.now(),
): AvisoDelPanel[] {
  const avisos: AvisoDelPanel[] = [];
  if (frenado)
    avisos.push({
      tono: "rose",
      titulo: "La facturación con autorización está frenada",
      detalle: `Desde el ${fechaDelInstante(frenado.desde)} ninguna empresa que te autorizó factura.${frenado.motivo ? ` Motivo: ${frenado.motivo}` : ""}`,
    });
  if (!proveedor) return avisos;
  if (problema)
    avisos.push({
      tono: "rose",
      titulo: "ARCA no le da acceso a tu certificado",
      detalle: `${problema.detalle} Mientras tanto las facturas quedan esperando y salen solas cuando se resuelva.`,
    });
  if (!enUso)
    avisos.push({
      tono: "amber",
      titulo: "Falta tu certificado",
      detalle: preparado
        ? "Terminá los pasos en «Mi certificado» para que las empresas puedan facturar."
        : "Generá la solicitud en «Mi certificado» y llevala a ARCA.",
    });
  else if (diasHasta(enUso.vence!, ahora) <= 0)
    avisos.push({
      tono: "rose",
      titulo: "Tu certificado venció",
      detalle:
        "Ninguna empresa que te autorizó puede facturar. Renovalo en «Mi certificado».",
    });
  else if (diasHasta(enUso.vence!, ahora) <= AVISAR_ANTES_DIAS)
    avisos.push({
      tono: "amber",
      titulo: "Tu certificado está por vencer",
      detalle: `${textoDeVencimiento(enUso.vence!, ahora)} Renovalo antes: las empresas no tienen que hacer nada.`,
    });
  return avisos;
}

/** En qué anda el certificado que se está preparando. */
export const pasoDelCertificado = (
  preparado: CertificadoDelProveedor | null,
): "SOLICITUD" | "CARGAR" | "PROBAR" =>
  !preparado ? "SOLICITUD" : preparado.estado === "READY" ? "PROBAR" : "CARGAR";

export type SituacionDeEmpresa =
  "REVISAR" | "PROBLEMA" | "PAUSADA" | "CONECTADA" | "ESPERA";

export type EmpresaEnElPanel = {
  situacion: SituacionDeEmpresa;
  texto: string;
  tono: StatusTone;
  detalle: string;
};

export function situacionDe(
  empresa: EmpresaVinculada,
  ambiente: AmbienteFiscal = "PRODUCTION",
): EmpresaEnElPanel {
  const { avisada, aprobada, control, cuit } = empresa;
  if (empresa.pausada)
    return {
      situacion: "PAUSADA",
      texto: "Pausada",
      tono: "danger",
      detalle: `Desde el ${fechaDelInstante(empresa.pausada.desde)}.${empresa.pausada.motivo ? ` Motivo: ${empresa.pausada.motivo}` : ""}`,
    };
  if (avisada?.cuit === cuit && aprobada?.cuit !== cuit)
    return {
      situacion: "REVISAR",
      texto: "Para revisar",
      tono: "warning",
      detalle:
        ambiente === "HOMOLOGATION"
          ? `Pidió la conexión de prueba el ${fechaDelInstante(avisada.fecha)}.`
          : `Avisó que te autorizó el ${fechaDelInstante(avisada.fecha)}.`,
    };
  if (aprobada && aprobada.cuit !== cuit)
    return {
      situacion: "PROBLEMA",
      texto: "Cambió de CUIT",
      tono: "warning",
      detalle:
        "Se aprobó con otro CUIT. No factura hasta que autorice de nuevo y lo apruebes.",
    };
  if (aprobada && empresa.conexion === "CONNECTED")
    return {
      situacion: "CONECTADA",
      texto: "Conectada",
      tono: "ok",
      detalle:
        empresa.modalidad === "OWN"
          ? "Todavía factura con su propio certificado."
          : empresa.sucursalesFacturando
            ? `Factura en ${empresa.sucursalesFacturando} ${empresa.sucursalesFacturando === 1 ? "sucursal" : "sucursales"}.`
            : ambiente === "HOMOLOGATION"
              ? "Le falta elegir el punto de venta."
              : "Le falta elegir el punto de venta y activar.",
    };
  if (aprobada)
    return {
      situacion: "PROBLEMA",
      texto:
        empresa.conexion === "DENIED"
          ? "ARCA no la reconoce"
          : "Falta que ARCA la reconozca",
      tono: empresa.conexion === "DENIED" ? "danger" : "warning",
      detalle:
        control?.detalle ??
        "Verificala con ARCA cuando hayas terminado los pasos.",
    };
  return empresa.nota
    ? {
        situacion: "ESPERA",
        texto: "Tiene que corregir",
        tono: "info",
        detalle: `Le pediste: ${empresa.nota}`,
      }
    : {
        situacion: "ESPERA",
        texto: "Todavía no avisó",
        tono: "muted",
        detalle:
          ambiente === "HOMOLOGATION"
            ? "Eligió la autorización y todavía no pidió la conexión."
            : "Eligió la autorización y no terminó los pasos en ARCA.",
      };
}

/** Lo que hay que atender primero va primero. */
const ORDEN: SituacionDeEmpresa[] = [
  "REVISAR",
  "PROBLEMA",
  "PAUSADA",
  "ESPERA",
  "CONECTADA",
];

export type GrupoDeEmpresas = {
  clave: string;
  /** "Ana Pérez y Luis Gómez", o quién falta. */
  duenos: string;
  empresas: EmpresaVinculada[];
};

const unir = (nombres: string[]) =>
  nombres.length < 2
    ? (nombres[0] ?? "Sin dueño activo")
    : `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}`;

const prioridad = (empresas: EmpresaVinculada[]) =>
  Math.min(...empresas.map((una) => ORDEN.indexOf(situacionDe(una).situacion)));

/**
 * Las empresas de una misma persona van juntas, y entre ellas las que comparten
 * CUIT: así se ve de una vez qué falta de cada dueño.
 */
export function porDueno(
  empresas: readonly EmpresaVinculada[],
): GrupoDeEmpresas[] {
  let grupos: { ids: Set<string>; empresas: EmpresaVinculada[] }[] = [];
  for (const empresa of empresas) {
    const ids = new Set(empresa.duenos.map(({ id }) => id));
    const mismos = grupos.filter((grupo) =>
      [...grupo.ids].some((id) => ids.has(id)),
    );
    const junto = {
      ids: new Set([...ids, ...mismos.flatMap((grupo) => [...grupo.ids])]),
      empresas: [...mismos.flatMap((grupo) => grupo.empresas), empresa],
    };
    grupos = [...grupos.filter((grupo) => !mismos.includes(grupo)), junto];
  }
  return grupos
    .map(({ empresas: suyas }) => ({
      clave: suyas
        .map(({ id }) => id)
        .sort()
        .join(),
      duenos: unir([
        ...new Set(
          suyas.flatMap(({ duenos }) => duenos.map(({ nombre }) => nombre)),
        ),
      ]),
      empresas: [...suyas].sort(
        (a, b) =>
          a.cuit.localeCompare(b.cuit) || a.empresa.localeCompare(b.empresa),
      ),
    }))
    .sort(
      (a, b) =>
        prioridad(a.empresas) - prioridad(b.empresas) ||
        a.duenos.localeCompare(b.duenos),
    );
}

export type FiltroDeEmpresas = "TODAS" | SituacionDeEmpresa;

export function filtrarEmpresas(
  empresas: readonly EmpresaVinculada[],
  filtro: FiltroDeEmpresas,
  busqueda: string,
): EmpresaVinculada[] {
  const texto = sinAcentos(busqueda.trim());
  const numeros = busqueda.replace(/\D/g, "");
  return empresas.filter(
    (empresa) =>
      (filtro === "TODAS" || situacionDe(empresa).situacion === filtro) &&
      (!texto ||
        [
          empresa.empresa,
          empresa.razonSocial,
          ...empresa.duenos.map(({ nombre }) => nombre),
        ].some((nombre) => sinAcentos(nombre).includes(texto)) ||
        (numeros.length > 2 && empresa.cuit.includes(numeros))),
  );
}

const sinAcentos = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Letras que tiene que tener el motivo, como en el servidor. */
export const MOTIVO_MINIMO = 10;

/**
 * Por qué hay que escribir cómo se comprobó el CUIT antes de aprobar. La ARCA
 * de prueba no da constancia: ahí no se pide.
 */
export function motivoObligatorio(
  empresa: Pick<
    EmpresaVinculada,
    "otroDueno" | "constancias" | "cuit" | "mismoDuenoYaAprobado"
  >,
  ambiente: AmbienteFiscal = "PRODUCTION",
): "OTRO_DUENO" | "SIN_CONSTANCIA" | null {
  if (empresa.otroDueno) return "OTRO_DUENO";
  return ambiente === "HOMOLOGATION" ||
    empresa.mismoDuenoYaAprobado ||
    empresa.constancias.some(({ cuit }) => cuit === empresa.cuit)
    ? null
    : "SIN_CONSTANCIA";
}
