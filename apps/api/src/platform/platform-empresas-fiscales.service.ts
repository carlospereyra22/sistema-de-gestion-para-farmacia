import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { EmpresaVinculada, ModalidadFiscal } from "@gestion/contracts";
import type { FiscalLink, Prisma } from "@prisma/client";
import {
  ARCHIVO_DE_CONSTANCIA,
  DATOS_DE_CONSTANCIA,
  constanciaDe,
} from "../fiscal/constancia-arca";
import {
  ambienteDelAlta,
  type FiscalEnvironment,
} from "../fiscal/fiscal-environment";
import {
  VinculosFiscalesService,
  controlDe,
} from "../fiscal/vinculos-fiscales.service";
import {
  readFiscalProfile,
  validateFiscalDraft,
} from "../organizations/fiscal-profile";
import { PrismaService } from "../prisma/prisma.service";
import { DUENO_ACTIVO, nombreDeEmpresa } from "../transfers/empresas-del-dueno";
import { recordPlatformAudit } from "./platform-audit";

type Tx = Prisma.TransactionClient;

/** Un motivo de verdad, no dos letras para pasar de largo. */
const MOTIVO_MINIMO = 10;

/** Quién usa cada CUIT: para no aprobar el de otro dueño sin darse cuenta. */
type UsoDeCuit = {
  empresa: string;
  duenos: string[];
  cuits: string[];
  /** El que ARCA ya reconoce con nuestro certificado. */
  conectado: string | null;
  id: string;
};

const compartenDueno = (a: string[], b: string[]) =>
  a.some((dueno) => b.includes(dueno));

/**
 * Empresas que piden facturar con la autorización (SISTEMA-207). La plataforma
 * comprueba que el CUIT sea de esa empresa antes de firmar por ella: ARCA no
 * sabe quién usa el sistema, así que sin este control una empresa podría
 * facturar con el CUIT de otra.
 */
@Injectable()
export class PlatformEmpresasFiscalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vinculos: VinculosFiscalesService,
  ) {}

  async listar(): Promise<EmpresaVinculada[]> {
    const environment = ambienteDelAlta();
    const [vinculos, usos] = await Promise.all([
      this.prisma.fiscalLink.findMany({
        where: { environment },
        orderBy: { createdAt: "asc" },
        include: {
          provider: { select: { current: true } },
          receipts: {
            select: DATOS_DE_CONSTANCIA,
            orderBy: { createdAt: "desc" },
          },
          organization: {
            select: {
              fiscalProfile: true,
              userMemberships: {
                where: DUENO_ACTIVO,
                select: {
                  displayName: true,
                  user: { select: { id: true, email: true } },
                },
              },
              _count: {
                select: {
                  productionConfigurations: { where: { enabled: true } },
                  // En la de prueba no se activa: alcanza con tener el punto.
                  fiscalPoints: { where: { environment, active: true } },
                },
              },
            },
          },
        },
      }),
      this.usosDeCuit(this.prisma, environment),
    ]);
    return vinculos.map((vinculo) => {
      const { organization, organizationId } = vinculo;
      const perfil = readFiscalProfile(organization.fiscalProfile);
      const { mismoDueno, yaHechaEnArca, otroDueno } = this.quienMas(
        usos,
        organizationId,
        perfil.cuit,
      );
      return {
        id: vinculo.id,
        organizationId,
        empresa:
          usos.find(({ id }) => id === organizationId)?.empresa ??
          perfil.legalName,
        duenos: organization.userMemberships.map(({ displayName, user }) => ({
          id: user.id,
          nombre: displayName || user.email,
        })),
        cuit: perfil.cuit,
        razonSocial: perfil.legalName,
        condicionIva: perfil.vatCondition,
        modalidad: vinculo.mode as ModalidadFiscal,
        proveedorAnterior: !vinculo.provider.current,
        avisada: vinculo.declaredCuit
          ? {
              cuit: vinculo.declaredCuit,
              fecha: vinculo.declaredAt!.toISOString(),
            }
          : null,
        designacionAceptada:
          vinculo.designationAcceptedAt?.toISOString() ?? null,
        computadorAsociado: vinculo.computerLinkedAt?.toISOString() ?? null,
        aprobada: vinculo.approvedCuit
          ? {
              cuit: vinculo.approvedCuit,
              fecha: vinculo.approvedAt!.toISOString(),
            }
          : null,
        nota: vinculo.approvalNote,
        conexion: vinculo.connection as EmpresaVinculada["conexion"],
        control: controlDe(vinculo),
        pausada: vinculo.suspendedAt && {
          desde: vinculo.suspendedAt.toISOString(),
          motivo: vinculo.suspendedReason,
        },
        constancias: vinculo.receipts.map(constanciaDe),
        mismoDuenoYaAprobado: mismoDueno,
        yaHechaEnArca,
        otroDueno,
        sucursalesFacturando:
          environment === "HOMOLOGATION"
            ? organization._count.fiscalPoints
            : organization._count.productionConfigurations,
      };
    });
  }

  /** Los dos pasos que hace la plataforma a mano en ARCA. */
  async marcarPasos(
    actorId: string,
    id: string,
    pasos: { designacionAceptada?: boolean; computadorAsociado?: boolean },
  ) {
    await this.cambiar(id, async (tx, vinculo) => {
      const fecha = (marcado: boolean | undefined, antes: Date | null) =>
        marcado === undefined ? antes : marcado ? (antes ?? new Date()) : null;
      await tx.fiscalLink.update({
        where: { id },
        data: {
          designationAcceptedAt: fecha(
            pasos.designacionAceptada,
            vinculo.designationAcceptedAt,
          ),
          computerLinkedAt: fecha(
            pasos.computadorAsociado,
            vinculo.computerLinkedAt,
          ),
        },
      });
      await this.auditar(tx, actorId, vinculo, "PASOS", { ...pasos });
    });
    return this.listar();
  }

  /**
   * El CUIT es de esta empresa: el sistema puede firmar por ella. Hace falta la
   * constancia de ARCA, que el mismo dueño ya lo tenga aprobado, o un motivo.
   * La ARCA de prueba no da constancia: ahí no se pide.
   */
  async aprobar(
    actorId: string,
    id: string,
    pedido: { cuit: string; motivo?: string; confirmarOtroDueno?: boolean },
  ) {
    const motivo = pedido.motivo?.trim() || null;
    const conMotivo = (motivo?.length ?? 0) >= MOTIVO_MINIMO;
    await this.cambiar(id, async (tx, vinculo) => {
      const { fiscalProfile } = await tx.organization.findUniqueOrThrow({
        where: { id: vinculo.organizationId },
        select: { fiscalProfile: true },
      });
      const perfil = readFiscalProfile(fiscalProfile);
      validateFiscalDraft(perfil);
      if (!perfil.cuit || perfil.cuit !== pedido.cuit)
        throw new ConflictException(
          "La empresa cambió su CUIT. Actualizá la pantalla y revisalo de nuevo.",
        );
      const { mismoDueno, otroDueno } = this.quienMas(
        await this.usosDeCuit(tx, vinculo.environment as FiscalEnvironment),
        vinculo.organizationId,
        perfil.cuit,
      );
      if (otroDueno && !(pedido.confirmarOtroDueno && conMotivo))
        throw new ConflictException({
          error: "OTRO_DUENO",
          message: `Ese CUIT ya lo usa ${otroDueno}, que es de otro dueño. Si corresponde, confirmalo y escribí el motivo.`,
        });
      const conConstancia =
        vinculo.environment === "HOMOLOGATION" ||
        (await tx.fiscalLinkReceipt.count({
          where: { linkId: id, cuit: perfil.cuit },
        }));
      if (!conConstancia && !mismoDueno && !conMotivo)
        throw new BadRequestException(
          "Falta la constancia de ARCA de ese CUIT. Pedila, o escribí cómo comprobaste que es de esta empresa.",
        );
      const ahora = new Date();
      await tx.fiscalLink.update({
        where: { id },
        data: {
          approvedCuit: perfil.cuit,
          approvedAt: ahora,
          approvedById: actorId,
          approvalNote: motivo,
          // Aprobar otro CUIT: lo que ARCA contestó por el anterior no vale.
          ...(vinculo.approvedCuit === perfil.cuit
            ? {}
            : {
                connection: "PENDING",
                connectedAt: null,
                checkedAt: null,
                checkCode: null,
                checkDetail: null,
              }),
        },
      });
      await this.auditar(tx, actorId, vinculo, "APROBADA", {
        cuit: perfil.cuit,
        ...(motivo ? { motivo } : {}),
        ...(otroDueno ? { otroDueno: true } : {}),
      });
    });
    // Aprobada queda aunque ARCA no conteste: el control dice cómo salió.
    return this.verificar(id);
  }

  /** La devuelve con lo que hay que corregir. */
  async pedirCorreccion(actorId: string, id: string, nota: string) {
    await this.cambiar(id, async (tx, vinculo) => {
      if (vinculo.approvedCuit)
        throw new ConflictException(
          "Esta empresa ya está aprobada. Si no tiene que facturar, pausala.",
        );
      await tx.fiscalLink.update({
        where: { id },
        data: {
          approvalNote: nota.trim(),
          declaredCuit: null,
          declaredAt: null,
          declaredById: null,
        },
      });
      await this.auditar(tx, actorId, vinculo, "CORRECCION_PEDIDA", {
        nota: nota.trim(),
      });
    });
    return this.listar();
  }

  /** Sin motivo, la reanuda. */
  async pausar(actorId: string, id: string, motivo: string | null) {
    await this.cambiar(id, async (tx, vinculo) => {
      if (Boolean(vinculo.suspendedAt) === Boolean(motivo)) return;
      await tx.fiscalLink.update({
        where: { id },
        data: {
          suspendedAt: motivo ? new Date() : null,
          suspendedById: motivo ? actorId : null,
          suspendedReason: motivo,
        },
      });
      await this.auditar(
        tx,
        actorId,
        vinculo,
        motivo ? "PAUSADA" : "REANUDADA",
        motivo ? { motivo } : {},
      );
    });
    return this.listar();
  }

  /** Le pregunta a ARCA si la reconoce, sin emitir nada. */
  async verificar(id: string) {
    const { organizationId, environment } = await this.vinculo(id);
    await this.vinculos.comprobar(
      organizationId,
      environment as FiscalEnvironment,
    );
    return this.listar();
  }

  async constancia(id: string, constanciaId: string) {
    const recibo = await this.prisma.fiscalLinkReceipt.findFirst({
      where: { id: constanciaId, linkId: id },
      select: ARCHIVO_DE_CONSTANCIA,
    });
    if (!recibo) throw new NotFoundException("No encontramos ese archivo.");
    return recibo;
  }

  private async vinculo(id: string) {
    const vinculo = await this.prisma.fiscalLink.findFirst({
      where: { id, environment: ambienteDelAlta() },
    });
    if (!vinculo) throw new NotFoundException("No encontramos esa empresa.");
    return vinculo;
  }

  /** El vínculo queda tomado: la empresa no lo cambia mientras se decide. */
  private async cambiar(
    id: string,
    cambio: (tx: Tx, vinculo: FiscalLink) => Promise<void>,
  ) {
    const { organizationId, environment } = await this.vinculo(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`fiscal-link:${environment}:${organizationId}`},0))`;
      await cambio(
        tx,
        await tx.fiscalLink.findUniqueOrThrow({ where: { id } }),
      );
    });
  }

  /** Los CUIT ya comprobados de cada empresa, con sus dueños. */
  private async usosDeCuit(
    db: Pick<Tx, "organization">,
    environment: FiscalEnvironment,
  ): Promise<UsoDeCuit[]> {
    const real = environment === "PRODUCTION";
    const empresas = await db.organization.findMany({
      where: {
        OR: [
          { fiscalLinks: { some: { environment } } },
          ...(real ? [{ productionConfigurations: { some: {} } }] : []),
        ],
      },
      select: {
        id: true,
        name: true,
        ticketHeader: true,
        fiscalLinks: {
          where: { environment },
          select: {
            approvedCuit: true,
            connection: true,
            provider: { select: { current: true } },
          },
        },
        productionConfigurations: { select: { issuerCuit: true } },
        userMemberships: { where: DUENO_ACTIVO, select: { userId: true } },
      },
    });
    return empresas.map((empresa) => ({
      id: empresa.id,
      empresa: nombreDeEmpresa(empresa),
      duenos: empresa.userMemberships.map(({ userId }) => userId),
      cuits: [
        ...empresa.fiscalLinks.flatMap(
          ({ approvedCuit }) => approvedCuit ?? [],
        ),
        ...(real
          ? empresa.productionConfigurations.map(({ issuerCuit }) => issuerCuit)
          : []),
      ],
      conectado:
        empresa.fiscalLinks.find(
          ({ connection, provider }) =>
            connection === "CONNECTED" && provider.current,
        )?.approvedCuit ?? null,
    }));
  }

  /** Quién más tiene comprobado ese CUIT, sin contar a la propia empresa. */
  private quienMas(usos: UsoDeCuit[], organizationId: string, cuit: string) {
    const duenos = usos.find(({ id }) => id === organizationId)?.duenos ?? [];
    const otras = usos.filter(
      (uso) => uso.id !== organizationId && uso.cuits.includes(cuit),
    );
    const suyas = otras.filter((uso) => compartenDueno(uso.duenos, duenos));
    return {
      mismoDueno: suyas.length > 0,
      // Con certificado propio el CUIT es suyo, pero en ARCA no nos autorizó.
      yaHechaEnArca: suyas.some(({ conectado }) => conectado === cuit),
      otroDueno:
        otras.find((uso) => !compartenDueno(uso.duenos, duenos))?.empresa ??
        null,
    };
  }

  /** En la plataforma, quién lo hizo; en la empresa, sólo qué pasó. */
  private async auditar(
    tx: Tx,
    actorId: string,
    { id, organizationId, environment }: FiscalLink,
    action: string,
    after: Prisma.InputJsonObject,
  ) {
    await recordPlatformAudit(tx, {
      actorId,
      organizationId,
      action: `FISCAL_EMPRESA_${action}`,
      entityType: "FISCAL_LINK",
      entityId: id,
      after: { environment, ...after },
    });
    if (action !== "PASOS")
      await tx.auditLog.create({
        data: {
          organizationId,
          entityType: "FISCAL_LINK",
          entityId: id,
          action,
          after: { environment, ...after },
        },
      });
  }
}
