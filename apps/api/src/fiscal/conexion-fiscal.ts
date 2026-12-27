import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { readFiscalProfile } from "../organizations/fiscal-profile";
import {
  fiscalCredentialContext,
  type FiscalEnvironment,
} from "./fiscal-environment";

// Con qué se conecta una empresa a ARCA (SISTEMA-207): con su certificado o con
// la autorización que le dio al proveedor del sistema. Es la única función que
// lo decide; la usan la emisión, la configuración, Ventas y el asistente.

type Lector = Pick<
  Prisma.TransactionClient,
  "organization" | "fiscalLink" | "fiscalCredential"
>;

/** OWN: certificado propio. DELEGATED: la empresa autorizó al proveedor. */
export type ModoDeConexion = "OWN" | "DELEGATED";

/** Con qué certificado se firma ante ARCA. */
export type Firmante = {
  /** Cambia con cada certificado: un permiso nunca se usa con otro. */
  clave: string;
  ambiente: FiscalEnvironment;
  deQuien: "empresa" | "proveedor" | "padron";
  certificado: string;
  clavePrivada: { cifrada: string; contexto: string };
  /** Permiso que dejó la versión anterior, si todavía sirve. */
  anterior?: { cifrado: string; contexto: string; vence: Date };
};

export type ConexionFiscal = {
  modo: ModoDeConexion;
  ambiente: FiscalEnvironment;
  /** La empresa que factura, no quien firma. */
  cuit: string;
  /** Versión del certificado propio; 0 con la autorización. */
  version: number;
  firmante: Firmante;
  /** Cuándo contestó ARCA por este CUIT; null si nunca se comprobó. */
  comprobada: Date | null;
  vinculo: { id: string; conectado: boolean; negadaEl: Date | null } | null;
};

export type SinConexion = {
  codigo:
    | "SIN_CERTIFICADO"
    | "CAMBIO_DE_CUIT"
    | "SIN_APROBAR"
    | "EMPRESA_PAUSADA"
    | "PROVEEDOR";
  motivo: string;
};

export const hayConexion = (
  conexion: ConexionFiscal | SinConexion,
): conexion is ConexionFiscal => "firmante" in conexion;

/** Lo que ve la empresa si el problema es del proveedor del sistema. */
export const PROBLEMA_DEL_PROVEEDOR =
  "La conexión con ARCA está pausada por un problema del sistema. No repitas la venta: la factura sale cuando se resuelva.";

const vigente = (vence: Date | null) =>
  Boolean(vence && vence.getTime() > Date.now());

/** Contexto de cifrado de la clave privada de un certificado del proveedor. */
export const contextoDelProveedor = (
  ambiente: FiscalEnvironment,
  certificadoId: string,
) => `fiscal-provider:v1:${ambiente}:${certificadoId}`;

export function firmanteDelProveedor(
  ambiente: FiscalEnvironment,
  certificado: {
    id: string;
    certificate: string | null;
    encryptedPrivateKey: string;
  },
): Firmante {
  return {
    clave: `${ambiente}:proveedor:${certificado.id}`,
    ambiente,
    deQuien: "proveedor",
    certificado: certificado.certificate ?? "",
    clavePrivada: {
      cifrada: certificado.encryptedPrivateKey,
      contexto: contextoDelProveedor(ambiente, certificado.id),
    },
  };
}

/**
 * Cómo se conecta hoy la empresa, o por qué no puede. Con `modo` contesta por
 * esa modalidad aunque la que esté en uso sea la otra: así se comprueba la
 * autorización sin cortar a quien ya factura con su certificado.
 */
export async function buscarConexion(
  db: Lector,
  organizationId: string,
  ambiente: FiscalEnvironment,
  modo?: ModoDeConexion,
): Promise<ConexionFiscal | SinConexion> {
  const clave = {
    organizationId_environment: { organizationId, environment: ambiente },
  };
  const organizacion = await db.organization.findUniqueOrThrow({
    where: { id: organizationId },
    select: { fiscalProfile: true },
  });
  const { cuit } = readFiscalProfile(organizacion.fiscalProfile);
  const vinculo = await db.fiscalLink.findUnique({
    where: clave,
    include: {
      provider: {
        include: { certificates: { where: { status: "ACTIVE" }, take: 1 } },
      },
    },
  });
  if ((modo ?? vinculo?.mode ?? "OWN") === "OWN") {
    const credencial = await db.fiscalCredential.findUnique({ where: clave });
    if (!credencial?.certificate || !vigente(credencial.expiresAt))
      return {
        codigo: "SIN_CERTIFICADO",
        motivo: "Cargá un certificado vigente del ambiente seleccionado.",
      };
    if (credencial.representedCuit !== cuit)
      return {
        codigo: "CAMBIO_DE_CUIT",
        motivo:
          "Cambió el CUIT de la empresa. Revisá su configuración antes de conectar.",
      };
    const { id, version, encryptedTicket, ticketExpiresAt } = credencial;
    return {
      modo: "OWN",
      ambiente,
      cuit,
      version,
      comprobada: credencial.verifiedAt,
      vinculo: null,
      firmante: {
        clave: `${ambiente}:empresa:${id}:v${version}`,
        ambiente,
        deQuien: "empresa",
        certificado: credencial.certificate,
        clavePrivada: {
          cifrada: credencial.encryptedPrivateKey,
          contexto: fiscalCredentialContext(organizationId, ambiente),
        },
        ...(encryptedTicket && ticketExpiresAt
          ? {
              anterior: {
                cifrado: encryptedTicket,
                contexto: `fiscal-access:${ambiente}:${organizationId}:${version}`,
                vence: ticketExpiresAt,
              },
            }
          : {}),
      },
    };
  }
  if (!vinculo?.approvedCuit)
    return {
      codigo: "SIN_APROBAR",
      motivo:
        "Todavía no está aprobada la conexión de esta empresa con ARCA. Seguí los pasos en Organización → Facturación.",
    };
  if (vinculo.approvedCuit !== cuit)
    return {
      codigo: "CAMBIO_DE_CUIT",
      motivo:
        "Cambió el CUIT de la empresa: hay que hacer de nuevo la autorización en ARCA.",
    };
  if (vinculo.suspendedAt)
    return {
      codigo: "EMPRESA_PAUSADA",
      motivo: `La facturación de esta empresa está pausada.${vinculo.suspendedReason ? ` Motivo: ${vinculo.suspendedReason}` : ""}`,
    };
  const [certificado] = vinculo.provider.certificates;
  if (vinculo.provider.suspendedAt || !vigente(certificado?.expiresAt ?? null))
    return { codigo: "PROVEEDOR", motivo: PROBLEMA_DEL_PROVEEDOR };
  return {
    modo: "DELEGATED",
    ambiente,
    cuit,
    version: 0,
    comprobada: vinculo.connectedAt,
    vinculo: {
      id: vinculo.id,
      conectado: vinculo.connection === "CONNECTED",
      negadaEl: vinculo.connection === "DENIED" ? vinculo.checkedAt : null,
    },
    firmante: firmanteDelProveedor(ambiente, certificado!),
  };
}

export async function exigirConexion(
  ...datos: Parameters<typeof buscarConexion>
): Promise<ConexionFiscal> {
  const conexion = await buscarConexion(...datos);
  if (!hayConexion(conexion)) throw new BadRequestException(conexion.motivo);
  return conexion;
}

/** Cada cuánto se vuelve a probar sola una autorización que ARCA negó. */
export const REINTENTO_TRAS_NEGATIVA_MS = 60 * 60_000;

/**
 * Por qué no se puede emitir aunque haya conexión, o null. ARCA tiene que haber
 * contestado por este CUIT y no haberlo negado después. Con el certificado
 * propio de homologación alcanza con que esté vigente: es para probarlo.
 */
export function motivoParaNoEmitir(
  { modo, ambiente, comprobada, vinculo }: ConexionFiscal,
  /** Los envíos en cola vuelven a probar cada tanto: puede haber sido pasajero. */
  volverAProbar = false,
): string | null {
  if (!comprobada && (modo === "DELEGATED" || ambiente === "PRODUCTION"))
    return "Todavía no pudimos verificar el acceso de esta empresa en ARCA. Comprobá la conexión en Organización → Facturación.";
  const negada = vinculo?.negadaEl;
  if (
    negada &&
    !(
      volverAProbar &&
      Date.now() - negada.getTime() >= REINTENTO_TRAS_NEGATIVA_MS
    )
  )
    return "ARCA no reconoce la autorización de esta empresa. Revisala en Organización → Facturación.";
  return null;
}
