import {
  Injectable,
  BadRequestException,
  ConflictException,
  HttpException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { OrganizationsService } from "../organizations/organizations.service";
import {
  emisorDelPerfil,
  readFiscalProfile,
  validateFiscalDraft,
  type FiscalProfileDto,
} from "../organizations/fiscal-profile";
import { fiscalReadiness } from "../organizations/fiscal-readiness";
import { ArcaConnectionService } from "./arca-connection.service";
import {
  buscarConexion,
  hayConexion,
  motivoParaNoEmitir,
} from "./conexion-fiscal";
import { CredentialVault } from "./credential-vault";
import type { FiscalEnvironment } from "./fiscal-environment";
import { assertProductionIssuance } from "./production-issuance";
import { esDeLaCondicion, esPuntoValido, formatearPunto } from "./puntos-arca";

/** Cuánto se exige, según para qué se pregunta. */
export type Exigencia = {
  /**
   * false sólo para dejar en cola una factura pedida sin conexión: la venta ya
   * ocurrió y la cola fiscal la envía cuando la emisión esté habilitada. Emitir
   * siempre exige la bandera (process()).
   */
  requireIssuance?: boolean;
  /** Un envío pendiente vuelve a probar cada tanto aunque ARCA haya negado. */
  volverAProbar?: boolean;
  /**
   * Se está vendiendo y la factura puede salir después: un problema de quien
   * firma por la empresa no impide vender. La cola la manda al resolverse.
   */
  puedeEsperar?: boolean;
};

/** Qué necesita una sucursal para facturar, en prueba o en producción. */
@Injectable()
export class ConfiguracionFiscalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly connection: ArcaConnectionService,
    private readonly vault: CredentialVault,
  ) {}
  /** Emisor y punto con los que se vende en la sucursal en ese ambiente. */
  async emisor(
    tx: Prisma.TransactionClient,
    org: string,
    branch: string,
    ambiente: FiscalEnvironment,
    exigencia: Exigencia = {},
  ) {
    if (ambiente === "HOMOLOGATION") return this.prueba(tx, org, branch);
    const { organization, profile, configuration } = await this.validate(
      tx,
      org,
      branch,
      { ...exigencia, puedeEsperar: true },
    );
    return { organization, profile, point: configuration.point };
  }
  /** Con qué factura la sucursal, para Ventas, o por qué no puede ahora. */
  async paraVender(org: string, branch: string, ambiente: FiscalEnvironment) {
    try {
      const { profile, point } = await this.emisor(
        this.prisma,
        org,
        branch,
        ambiente,
      );
      return { reason: null, emisor: emisorDelPerfil(profile), point };
    } catch (error) {
      if (error instanceof HttpException) return { reason: error.message };
      throw error;
    }
  }
  /** Homologación: perfil completo, un punto de prueba y conexión con ARCA. */
  private async prueba(
    tx: Prisma.TransactionClient,
    org: string,
    branch: string,
  ) {
    const organization = await tx.organization.findUniqueOrThrow({
      where: { id: org },
    });
    const profile = readFiscalProfile(organization.fiscalProfile);
    if (!fiscalReadiness(profile, 1).checks[0]?.ready)
      throw new BadRequestException(
        "Completá el perfil fiscal antes de registrar una venta con factura.",
      );
    const points = await tx.fiscalPoint.findMany({
      where: {
        organizationId: org,
        branchId: branch,
        environment: "HOMOLOGATION",
        active: true,
      },
    });
    if (points.length !== 1)
      throw new BadRequestException(
        "Asociá un único punto de homologación activo a esta sucursal en Organización → Facturación.",
      );
    await this.conexion(tx, org, "HOMOLOGATION", { puedeEsperar: true });
    return { organization, profile, point: points[0]!.number };
  }
  /**
   * La conexión en uso, si ARCA ya contestó por el CUIT de la empresa. Es null
   * si falla quien firma por ella y la factura puede esperar.
   */
  private async conexion(
    tx: Prisma.TransactionClient,
    org: string,
    ambiente: FiscalEnvironment,
    { volverAProbar, puedeEsperar }: Exigencia,
  ) {
    const conexion = await buscarConexion(tx, org, ambiente);
    if (!hayConexion(conexion)) {
      if (puedeEsperar && conexion.codigo === "PROVEEDOR") return null;
      throw new BadRequestException(conexion.motivo);
    }
    const motivo = motivoParaNoEmitir(conexion, volverAProbar);
    if (motivo) throw new BadRequestException(motivo);
    return conexion;
  }
  /** Producción: todo lo anterior y la sucursal activada con su punto. */
  async validate(
    tx: Prisma.TransactionClient,
    org: string,
    branch: string,
    exigencia: Exigencia = {},
  ) {
    if (exigencia.requireIssuance ?? true) assertProductionIssuance();
    if (this.vault.provider() !== "AES256_GCM")
      throw new BadRequestException(
        "Producción requiere custodia AES recuperable.",
      );
    const organization = await tx.organization.findUniqueOrThrow({
      where: { id: org },
    });
    const profile = readFiscalProfile(organization.fiscalProfile);
    validateFiscalDraft(profile);
    if (!fiscalReadiness(profile, 1).checks[0]?.ready || !profile.grossIncomeId)
      throw new BadRequestException(
        "Completá los datos fiscales de la empresa, también el número de Ingresos Brutos.",
      );
    if (profile.vatCondition === "REGISTERED" && !organization.vatConfirmedAt)
      throw new BadRequestException(
        "Antes de facturar, confirmá el IVA de tus productos en Organización → Facturación.",
      );
    const configuration = await tx.fiscalProductionConfiguration.findFirst({
      where: {
        organizationId: org,
        branchId: branch,
        enabled: true,
        exclusiveConfirmed: true,
      },
    });
    if (!configuration || configuration.issuerCuit !== profile.cuit)
      throw new BadRequestException(
        "Esta sucursal no tiene activada la facturación con el CUIT actual. Activala en Organización → Facturación.",
      );
    const conexion = await this.conexion(tx, org, "PRODUCTION", exigencia);
    // La autorización no depende de un certificado de la empresa.
    if (
      conexion?.modo === "OWN" &&
      configuration.credentialVersion !== conexion.version
    )
      throw new BadRequestException(
        "Cambió el certificado de la empresa. Probá la conexión con ARCA en Organización → Facturación.",
      );
    return { organization, profile, configuration };
  }
  async activate(
    actor: string,
    org: string,
    branch: string,
    point: number,
    exclusive: boolean,
  ) {
    await this.organizations.authorizeFiscalManagement(actor, org);
    assertProductionIssuance();
    if (!exclusive || !esPuntoValido(point))
      throw new BadRequestException(
        "Confirmá un punto exclusivo para esta sucursal.",
      );
    if (process.env.FISCAL_RECOVERY_VERIFIED !== "yes")
      throw new BadRequestException(
        "Falta verificar el respaldo externo y la recuperación del custodio fiscal antes de activar.",
      );
    const access = await this.connection.access(
      actor,
      org,
      "setup",
      "PRODUCTION",
      true,
    );
    const elegido = (await this.connection.points(access)).find(
      ({ number }) => number === point,
    );
    if (!elegido)
      throw new BadRequestException("ARCA no habilitó este punto para CAE.");
    const activar = this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`production-config:${org}`},0))`;
      const branchRecord = await tx.branch.findFirst({
        where: { id: branch, organizationId: org, active: true },
      });
      if (!branchRecord)
        throw new BadRequestException("Sucursal no disponible.");
      const prior = await tx.fiscalProductionConfiguration.findUnique({
        where: { branchId: branch },
      });
      // Hasta que se activa, el punto se puede cambiar libremente.
      if (
        prior?.activatedAt &&
        (prior.point !== point || prior.issuerCuit !== access.cuit)
      )
        throw new ConflictException(
          `Esta sucursal ya factura con el punto ${formatearPunto(prior.point)}. Para usar otro, cambialo en Organización → Facturación → Puntos de venta.`,
        );
      await tx.fiscalProductionConfiguration.upsert({
        where: { branchId: branch },
        create: {
          organizationId: org,
          branchId: branch,
          point,
          issuerCuit: access.cuit,
          credentialVersion: access.version,
          enabled: true,
          exclusiveConfirmed: true,
          activatedAt: new Date(),
        },
        update: {
          point,
          issuerCuit: access.cuit,
          credentialVersion: access.version,
          enabled: true,
          exclusiveConfirmed: true,
          activatedAt: new Date(),
        },
      });
      const { profile } = await this.validate(tx, org, branch);
      if (!esDeLaCondicion(elegido, profile.vatCondition))
        throw new BadRequestException(
          `El punto ${point} se creó en ARCA para otra condición frente al IVA. Creá uno nuevo para la condición actual.`,
        );
      await this.exigirMismaCondicion(tx, org, profile);
      await tx.auditLog.create({
        data: {
          organizationId: org,
          branchId: branch,
          actorId: actor,
          entityType: "FISCAL_PRODUCTION_CONFIGURATION",
          entityId: branch,
          action: "ACTIVATED",
          after: {
            point,
            issuerCuit: access.cuit,
            credentialVersion: access.version,
            exclusiveConfirmed: true,
          },
        },
      });
      return { environment: "PRODUCTION", point, issuanceEnabled: true };
    });
    return activar.catch((cause: unknown) => {
      // El punto es de una sola sucursal, también entre empresas con el mismo
      // CUIT. No se dice de quién es: puede ser de otra empresa.
      if (
        cause instanceof Prisma.PrismaClientKnownRequestError &&
        cause.code === "P2002"
      )
        throw new ConflictException(
          "Ese punto de venta ya está en uso en el sistema. Elegí otro o creá uno nuevo en ARCA.",
        );
      throw cause;
    });
  }

  /**
   * Ante ARCA un CUIT tiene una sola condición frente al IVA. Se compara con las
   * empresas que ya comprobaron ese CUIT, no con las que sólo lo escribieron.
   */
  private async exigirMismaCondicion(
    tx: Prisma.TransactionClient,
    org: string,
    { cuit, vatCondition }: FiscalProfileDto,
  ) {
    const otras = await tx.organization.findMany({
      where: {
        id: { not: org },
        fiscalProfile: { path: ["cuit"], equals: cuit },
        OR: [
          { fiscalLinks: { some: { approvedCuit: cuit } } },
          { productionConfigurations: { some: { issuerCuit: cuit } } },
        ],
      },
      select: { fiscalProfile: true },
    });
    if (
      otras.some(
        ({ fiscalProfile }) =>
          readFiscalProfile(fiscalProfile).vatCondition !== vatCondition,
      )
    )
      throw new ConflictException(
        "Otra empresa con este mismo CUIT tiene cargada otra condición frente al IVA, y ante ARCA es una sola. Corregí los datos fiscales de la que esté mal.",
      );
  }
}
