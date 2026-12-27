import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
} from "@nestjs/common";
import { OrganizationsService } from "../organizations/organizations.service";
import { readFiscalProfile } from "../organizations/fiscal-profile";
import { PrismaService } from "../prisma/prisma.service";
import { esAutomatico, type FiscalActor } from "./actor-fiscal";
import { ArcaSoap, arcaMessages, escapeXml, list, obj, str } from "./arca-soap";
import {
  PROBLEMA_DEL_PROVEEDOR,
  REINTENTO_TRAS_NEGATIVA_MS,
  exigirConexion,
  type ConexionFiscal,
} from "./conexion-fiscal";
import { CredentialVault } from "./credential-vault";
import {
  assertFiscalEnvironment,
  type FiscalEnvironment,
} from "./fiscal-environment";
import { horaArgentina } from "./fecha-fiscal";
import { cuitsDelPermiso } from "./permiso-arca";
import {
  PermisosArcaService,
  esRechazo,
  type PedidoDePermiso,
} from "./permisos-arca.service";
import { leerPuntos, paraCae, type PuntoDeArca } from "./puntos-arca";
import { ultimoAutorizado } from "./resolucion-incierta";

/** Servicio de factura electrónica, como lo nombra el permiso de acceso. */
export const SERVICIO_FACTURA = "wsfe";

export type ArcaAccess = {
  environment?: FiscalEnvironment;
  token: string;
  sign: string;
  /** La empresa que factura. */
  cuit: string;
  version: number;
  /** Con qué certificado se firmó: queda anotado en cada envío. */
  signer?: string;
  /** Sólo con la autorización: para anotar lo que conteste ARCA. */
  vinculo?: { id: string; organizationId: string; conectado: boolean };
};
export const authXml = (a: ArcaAccess) =>
  `<Auth><Token>${escapeXml(a.token)}</Token><Sign>${escapeXml(a.sign)}</Sign><Cuit>${escapeXml(a.cuit)}</Cuit></Auth>`;

/** ARCA contestó que la empresa no autorizó a quien firma. */
export class AutorizacionNegada extends BadRequestException {
  constructor() {
    super(
      "ARCA no reconoce la autorización de esta empresa. Revisala en Organización → Facturación.",
    );
  }
}

/** ARCA todavía no da un permiso nuevo, y el que hay es anterior a la autorización. */
export class PermisoDemorado extends ConflictException {
  constructor(readonly desde: Date) {
    super(
      `ARCA todavía no muestra la autorización. Volvé a probar después de las ${horaArgentina(desde)}.`,
    );
  }
}

/** Último número que autorizó ARCA en una serie; 0 si todavía no hubo. */
export async function ultimoEnArca(
  soap: ArcaSoap,
  access: ArcaAccess,
  { point, voucherType }: { point: number; voucherType: number },
): Promise<number> {
  const respuesta = await soap.call(
    "wsfe",
    "FECompUltimoAutorizado",
    pedidoDeUltimo(access, { point, voucherType }),
    access.environment ?? "HOMOLOGATION",
  );
  const ultimo = ultimoAutorizado(respuesta, point, voucherType);
  if (ultimo === null)
    throw new BadRequestException(
      arcaMessages(respuesta)
        ? `ARCA respondió: ${arcaMessages(respuesta).slice(0, 700)}`
        : "ARCA no devolvió una numeración coincidente y válida.",
    );
  return ultimo;
}
export const pedidoDeUltimo = (
  access: ArcaAccess,
  { point, voucherType }: { point: number; voucherType: number },
) =>
  `${authXml(access)}<PtoVta>${point}</PtoVta><CbteTipo>${voucherType}</CbteTipo>`;

/** Error 600 de WSFEv1: el CUIT no está entre los que autorizaron a quien firma. */
const sinRelacion = (mensaje: string) =>
  /\b600\b/.test(mensaje) && /lista\s+de\s+relaciones/i.test(mensaje);

@Injectable()
export class ArcaConnectionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly vault: CredentialVault,
    private readonly soap: ArcaSoap,
    private readonly permisos: PermisosArcaService,
  ) {}

  /** Acceso para operar por la empresa, con la modalidad que tenga en uso. */
  async access(
    actor: FiscalActor,
    org: string,
    purpose: "setup" | "sale" = "setup",
    environment: FiscalEnvironment = "HOMOLOGATION",
    cachedOnly = false,
  ): Promise<ArcaAccess> {
    assertFiscalEnvironment(environment);
    // La cola fiscal sólo envía comprobantes de ventas ya autorizadas.
    if (esAutomatico(actor)) {
      if (purpose !== "sale")
        throw new BadRequestException(
          "El proceso automático sólo envía comprobantes de ventas.",
        );
    } else if (purpose === "sale")
      await this.organizations.authorizeFiscalSale(actor, org);
    else await this.organizations.authorizeFiscalManagement(actor, org);
    const conexion = await exigirConexion(this.prisma, org, environment);
    try {
      return await this.abrir(conexion, org, {
        // Con la autorización el permiso es del sistema y se renueva solo.
        soloGuardado: cachedOnly && conexion.modo === "OWN",
        insistir: purpose === "setup",
      });
    } catch (error) {
      // El detalle del certificado del proveedor es para su panel, no para la
      // empresa.
      if (conexion.modo === "DELEGATED" && esRechazo(error))
        throw new BadGatewayException(PROBLEMA_DEL_PROVEEDOR);
      throw error;
    }
  }

  /**
   * Acceso con el certificado de la empresa, aunque hoy facture con la
   * autorización: es para probarlo antes de pasarse.
   */
  async accesoConCertificado(
    actor: string,
    org: string,
    environment: FiscalEnvironment,
    soloGuardado = false,
  ): Promise<ArcaAccess> {
    assertFiscalEnvironment(environment);
    await this.organizations.authorizeFiscalManagement(actor, org);
    return this.abrir(
      await exigirConexion(this.prisma, org, environment, "OWN"),
      org,
      { soloGuardado, insistir: true },
    );
  }

  /**
   * Acceso con esa conexión. No revisa permisos: los revisa quien lo llama. Con
   * `reciente` pide uno nuevo, para ver las autorizaciones como están ahora.
   */
  async abrir(
    conexion: ConexionFiscal,
    organizationId: string,
    pedido: PedidoDePermiso & { reciente?: boolean } = {},
  ): Promise<ArcaAccess> {
    const { firmante, ambiente, cuit, version, vinculo } = conexion;
    if (ambiente === "PRODUCTION" && this.vault.provider() !== "AES256_GCM")
      throw new BadRequestException(
        "Producción requiere el custodio cifrado del servidor.",
      );
    let permiso = await this.permisos.obtener(
      firmante,
      SERVICIO_FACTURA,
      pedido,
    );
    // La empresa pudo autorizar después de que ARCA diera este permiso.
    const falta =
      vinculo && cuitsDelPermiso(permiso.token)?.has(cuit) === false;
    const viejo =
      Date.now() - permiso.emitido.getTime() >= REINTENTO_TRAS_NEGATIVA_MS;
    if (vinculo && (pedido.reciente || (falta && viejo))) {
      const nuevo = await this.permisos
        .renovar(firmante, SERVICIO_FACTURA, permiso)
        .catch((error: unknown) => {
          // El que hay todavía sirve: que no se pueda renovar no es un problema.
          if (falta) throw error;
          return null;
        });
      if (nuevo && "token" in nuevo) permiso = nuevo;
      else if (nuevo && falta && pedido.reciente)
        throw new PermisoDemorado(nuevo.desde);
    }
    return {
      environment: ambiente,
      token: permiso.token,
      sign: permiso.sign,
      cuit,
      version,
      signer: firmante.clave,
      ...(vinculo
        ? {
            vinculo: {
              id: vinculo.id,
              organizationId,
              conectado: vinculo.conectado,
            },
          }
        : {}),
    };
  }

  /**
   * Todos los puntos de venta del CUIT, sirvan o no. Es también la prueba de que
   * ARCA reconoce la autorización: no emite nada.
   */
  async puntos(access: ArcaAccess): Promise<PuntoDeArca[]> {
    return (await this.consultarPuntos(access)).puntos;
  }

  /** Los puntos que sirven para facturar todos los días. */
  async points(access: ArcaAccess): Promise<PuntoDeArca[]> {
    const { puntos, informados } = await this.consultarPuntos(access);
    const usables = puntos.filter(paraCae);
    if (informados && !usables.length)
      throw new BadRequestException(
        "ARCA devolvió puntos, pero ninguno está activo y habilitado para CAE.",
      );
    return usables;
  }

  private async consultarPuntos(access: ArcaAccess) {
    const respuesta = await this.soap.call(
      "wsfe",
      "FEParamGetPtosVenta",
      authXml(access),
      access.environment ?? "HOMOLOGATION",
    );
    const errores = list(obj(respuesta.Errors).Err);
    // 602: no hay puntos cargados. La consulta sí se contestó.
    const sinPuntos =
      errores.length > 0 &&
      errores.every((error) => str(obj(error).Code) === "602");
    const mensajes = sinPuntos ? "" : arcaMessages(respuesta);
    if (sinRelacion(mensajes)) {
      if (!access.vinculo)
        throw new BadRequestException(
          "ARCA no reconoce tu certificado para el CUIT de la empresa. En el Administrador de Relaciones de ARCA autorizá el alias para «Facturación Electrónica».",
        );
      await this.anotar(access, false);
      throw new AutorizacionNegada();
    }
    if (mensajes) throw new BadRequestException(`ARCA: ${mensajes}`);
    await this.anotar(access, true);
    return {
      informados: list(obj(respuesta.ResultGet).PtoVenta).length,
      puntos: leerPuntos(respuesta),
    };
  }

  /**
   * Guarda en el vínculo lo que contestó ARCA. Sólo lo cambian estas dos
   * respuestas claras: un corte nunca se toma como una autorización revocada.
   */
  private async anotar({ vinculo }: ArcaAccess, reconocida: boolean) {
    if (!vinculo || (reconocida && vinculo.conectado)) return;
    const ahora = new Date();
    const connection = reconocida ? "CONNECTED" : "DENIED";
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.fiscalLink.updateMany({
        where: { id: vinculo.id, connection: { not: connection } },
        data: {
          connection,
          checkedAt: ahora,
          checkCode: reconocida ? "CONECTADA" : "NEGADA",
          checkDetail: null,
          ...(reconocida ? { connectedAt: ahora } : {}),
        },
      });
      // Ya estaba negada: se corre la hora desde la que se vuelve a probar.
      if (!count) {
        await tx.fiscalLink.updateMany({
          where: { id: vinculo.id },
          data: { checkedAt: ahora },
        });
        return;
      }
      await tx.auditLog.create({
        data: {
          organizationId: vinculo.organizationId,
          entityType: "FISCAL_LINK",
          entityId: vinculo.id,
          action: reconocida ? "ARCA_RECONOCE" : "ARCA_NIEGA",
          after: { connection },
        },
      });
    });
    vinculo.conectado = reconocida;
  }

  ultimo(access: ArcaAccess, point: number, voucherType: number) {
    return ultimoEnArca(this.soap, access, { point, voucherType });
  }

  /** ¿Está andando la factura electrónica de ARCA? No usa ningún certificado. */
  async estadoDeArca(environment: FiscalEnvironment) {
    const respuesta = await this.soap.call("wsfe", "FEDummy", "", environment);
    return ["AppServer", "DbServer", "AuthServer"].every(
      (servidor) => str(respuesta[servidor]).toUpperCase() === "OK",
    );
  }

  /**
   * ARCA contestó por el CUIT de la empresa con el certificado de ella. Vale
   * también para las sucursales ya activadas con ese CUIT: renovarlo no cambia
   * ni el punto ni la numeración.
   */
  async anotarCertificado(
    organizationId: string,
    environment: FiscalEnvironment,
    { cuit, version }: { cuit: string; version: number },
  ) {
    const { count } = await this.prisma.fiscalCredential.updateMany({
      where: { organizationId, environment, version, representedCuit: cuit },
      data: { verifiedAt: new Date() },
    });
    if (count && environment === "PRODUCTION")
      await this.prisma.fiscalProductionConfiguration.updateMany({
        where: { organizationId, issuerCuit: cuit },
        data: { credentialVersion: version },
      });
  }

  async connect(actor: string, org: string) {
    const access = await this.accesoConCertificado(actor, org, "HOMOLOGATION");
    const points = await this.points(access);
    await this.anotarCertificado(org, "HOMOLOGATION", access);
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: org },
    });
    const profile = readFiscalProfile(organization.fiscalProfile);
    return {
      environment: "HOMOLOGATION",
      connected: true,
      points: points.map((p) => ({ number: p.number })),
      trialType: profile.vatCondition === "REGISTERED" ? 6 : 11,
      totalMinor: profile.vatCondition === "REGISTERED" ? 12100 : 10000,
      message: points.length
        ? "Conexión verificada con ARCA. Elegí un punto para emitir la prueba."
        : "Conexión verificada. Homologación no devolvió un listado de puntos. Podés indicar un número exclusivamente para la prueba: se consulta su numeración antes de enviar. Esto no da de alta un punto de venta real.",
    };
  }
}
