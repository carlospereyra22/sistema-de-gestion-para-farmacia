import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CredentialVault } from "./credential-vault";
import { rechazoDeArca } from "./arca-rechazo";
import { ArcaSoap, PADRON_SERVICE, arcaCaida, escapeXml } from "./arca-soap";
import {
  buscarConexion,
  firmanteDelProveedor,
  hayConexion,
  type Firmante,
} from "./conexion-fiscal";
import type { FiscalEnvironment } from "./fiscal-environment";
import { cuitValido, datosDePadron } from "./padron-arca";
import { yaDioUnPermiso } from "./permiso-arca";
import { PermisosArcaService, codigoDe } from "./permisos-arca.service";
import { contextoPadronPlataforma } from "../platform/platform-padron.service";

type AccesoPadron = {
  environment: FiscalEnvironment;
  token: string;
  sign: string;
  /** CUIT con el que se consulta (cuitRepresentada). */
  cuit: string;
};

/** ARCA dijo que no: ni un corte ni un permiso que dio hace un momento. */
const negado = (codigo?: string | null) =>
  Boolean(codigo) && !arcaCaida(codigo!) && !yaDioUnPermiso(codigo!);

/** Acceso al padrón que dejó la versión anterior, si hay. */
const permisoAnterior = (
  cifrado: string | null,
  vence: Date | null,
  contexto: string,
): Firmante["anterior"] =>
  cifrado && vence ? { cifrado, contexto, vence } : undefined;

/**
 * Consulta de un CUIT en el padrón de ARCA (SISTEMA-70), para completar la
 * ficha de un cliente o los datos de la empresa. Sólo consulta: no emite nada.
 */
@Injectable()
export class PadronService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: CredentialVault,
    private readonly soap: ArcaSoap,
    private readonly permisos: PermisosArcaService,
  ) {}

  async consultar(actorId: string, organizationId: string, valor: string) {
    await this.assert(actorId, organizationId, [
      "PARTY_MANAGE",
      "FISCAL_MANAGE",
    ]);
    const cuit = cuitValido(valor);
    try {
      return await this.consultarEnArca(organizationId, cuit);
    } catch (cause) {
      // Un 502 la web lo toma como corte de internet: los problemas con ARCA
      // se devuelven como 422, con su mensaje y el código para soporte.
      throw rechazoDeArca(cause);
    }
  }

  /** Para mostrar el botón al cargar un cliente (SISTEMA-218). */
  async seOfrece(actorId: string, organizationId: string) {
    await this.assert(actorId, organizationId, [
      "PARTY_MANAGE",
      "FISCAL_MANAGE",
    ]);
    return { disponible: await this.disponible(organizationId) };
  }

  /**
   * ¿Se puede buscar? Hay un certificado y ARCA no le negó el permiso. Si está
   * caída igual se ofrece: vuelve sola. Si se lo negó se prueba de nuevo por
   * atrás, así el botón aparece cuando lo autorizan, sin que nadie avise.
   */
  async disponible(organizationId: string) {
    const negados: Firmante[] = [];
    for (const { firmante } of await this.certificados(organizationId)) {
      const problema = await this.permisos.problema(firmante, PADRON_SERVICE);
      if (!negado(problema?.codigo)) return true;
      negados.push(firmante);
    }
    // Respeta la espera anotada (15 minutos): no le insiste a ARCA.
    for (const firmante of negados)
      void this.permisos
        .obtener(firmante, PADRON_SERVICE)
        .catch(() => undefined);
    return false;
  }

  private async consultarEnArca(organizationId: string, cuit: string) {
    const acceso = await this.acceso(organizationId);
    const persona = await this.soap.call(
      "padron",
      "getPersona_v2",
      `<token>${escapeXml(acceso.token)}</token><sign>${escapeXml(acceso.sign)}</sign><cuitRepresentada>${escapeXml(acceso.cuit)}</cuitRepresentada><idPersona>${cuit}</idPersona>`,
      acceso.environment,
    );
    const datos = datosDePadron(cuit, persona);
    if (!datos)
      throw new BadGatewayException("ARCA no devolvió datos para ese CUIT.");
    return { ...datos, environment: acceso.environment };
  }

  /**
   * Acceso de ARCA para el padrón, con el primer certificado que sirva: el que
   * tiene la plataforma para el padrón, el propio de la empresa o el del
   * proveedor. Si uno no está habilitado se prueba el siguiente.
   */
  private async acceso(organizationId: string): Promise<AccesoPadron> {
    let error: unknown;
    for (const { cuit, firmante } of await this.certificados(organizationId))
      try {
        const { token, sign } = await this.permisos.obtener(
          firmante,
          PADRON_SERVICE,
        );
        return { environment: firmante.ambiente, token, sign, cuit };
      } catch (cause) {
        error ??= this.explicar(cause, firmante);
      }
    throw (
      error ??
      new BadRequestException(
        "La búsqueda en ARCA todavía no está configurada.",
      )
    );
  }

  /** Certificados vigentes, en el orden en que se prueban. */
  private async certificados(organizationId: string) {
    // Nunca producción en el entorno local de pruebas.
    const ambientes: FiscalEnvironment[] =
      this.vault.provider() === "AES256_GCM" &&
      process.env.FISCAL_LOCAL_TESTING !== "true"
        ? ["PRODUCTION", "HOMOLOGATION"]
        : ["HOMOLOGATION"];
    const vigentes: { cuit: string; firmante: Firmante }[] = [];
    for (const ambiente of ambientes)
      vigentes.push(
        ...(await this.dePlataforma(ambiente)),
        ...(await this.dePropia(organizationId, ambiente)),
        ...(await this.deProveedor(ambiente)),
      );
    return vigentes;
  }

  private async dePlataforma(ambiente: FiscalEnvironment) {
    const value = await this.prisma.platformPadronCredential.findFirst({
      where: {
        environment: ambiente,
        certificate: { not: null },
        expiresAt: { gt: new Date() },
      },
    });
    if (!value) return [];
    const contexto = contextoPadronPlataforma(ambiente);
    const firmante: Firmante = {
      clave: `${ambiente}:padron:${value.id}:v${value.version}`,
      ambiente,
      deQuien: "padron",
      certificado: value.certificate!,
      clavePrivada: { cifrada: value.encryptedPrivateKey, contexto },
      anterior: permisoAnterior(
        value.encryptedTicket,
        value.ticketExpiresAt,
        `${contexto}:acceso:${value.version}`,
      ),
    };
    return [{ cuit: value.cuit, firmante }];
  }

  private async dePropia(organizationId: string, ambiente: FiscalEnvironment) {
    const conexion = await buscarConexion(
      this.prisma,
      organizationId,
      ambiente,
      "OWN",
    );
    if (!hayConexion(conexion)) return [];
    const { cuit, firmante, version } = conexion;
    const guardado = await this.prisma.fiscalCredential.findUnique({
      where: {
        organizationId_environment: { organizationId, environment: ambiente },
      },
      select: { encryptedPadronTicket: true, padronTicketExpiresAt: true },
    });
    return [
      {
        cuit,
        firmante: {
          ...firmante,
          anterior: permisoAnterior(
            guardado?.encryptedPadronTicket ?? null,
            guardado?.padronTicketExpiresAt ?? null,
            `fiscal-padron:${ambiente}:${organizationId}:${version}`,
          ),
        },
      },
    ];
  }

  private async deProveedor(ambiente: FiscalEnvironment) {
    const certificado = await this.prisma.fiscalProviderCertificate.findFirst({
      where: {
        status: "ACTIVE",
        expiresAt: { gt: new Date() },
        provider: { environment: ambiente, current: true, suspendedAt: null },
      },
      include: { provider: { select: { cuit: true } } },
    });
    return certificado
      ? [
          {
            cuit: certificado.provider.cuit,
            firmante: firmanteDelProveedor(ambiente, certificado),
          },
        ]
      : [];
  }

  /**
   * Por qué no dio acceso, para quien está cargando los datos. Con qué
   * certificado se probó y qué contestó ARCA va aparte, para soporte.
   */
  private explicar(cause: unknown, { deQuien, ambiente }: Firmante) {
    const codigo = codigoDe(cause);
    if (!codigo) return cause;
    const mensaje = arcaCaida(codigo)
      ? "ARCA no responde en este momento."
      : yaDioUnPermiso(codigo)
        ? "ARCA todavía no deja buscar. Probá de nuevo en unos minutos."
        : deQuien === "empresa"
          ? "Tu certificado no tiene permiso para buscar datos en ARCA."
          : "La búsqueda en ARCA no está habilitada en este momento.";
    return Object.assign(new BadGatewayException(mensaje), {
      arcaFault: `${codigo} [${deQuien}, ${ambiente}, ${PADRON_SERVICE}]`,
    });
  }

  /** Alcanza con uno de esos permisos. */
  private async assert(
    actorId: string,
    organizationId: string,
    codes: string[],
  ) {
    const member = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
      include: {
        roles: {
          include: {
            role: {
              include: { permissions: { include: { permission: true } } },
            },
          },
        },
      },
    });
    if (
      !member?.active ||
      !member.roles.some(({ role }) =>
        role.permissions.some(({ permission }) =>
          codes.includes(permission.code),
        ),
      )
    )
      throw new ForbiddenException(
        "No tenés permiso para esta operación. Pedíselo al dueño de la empresa.",
      );
  }
}
