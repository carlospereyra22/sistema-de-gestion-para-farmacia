import {
  BadRequestException,
  ConflictException,
  Injectable,
} from "@nestjs/common";
import type {
  PuntosDeLaEmpresa,
  SeriesDeLaSucursal,
  SucursalFiscal,
} from "@gestion/contracts";
import { nombreDelTipo, notaDeCreditoDe, tiposQueEmite } from "@gestion/fiscal";
import { Prisma } from "@prisma/client";
import {
  emisorDelPerfil,
  readFiscalProfile,
} from "../organizations/fiscal-profile";
import { OrganizationsService } from "../organizations/organizations.service";
import { PrismaService } from "../prisma/prisma.service";
import { ArcaConnectionService } from "./arca-connection.service";
import { ambienteDelAlta, type FiscalEnvironment } from "./fiscal-environment";
import {
  esPuntoValido,
  formatearPunto,
  motivoDelPunto,
  puntosPorCrear,
} from "./puntos-arca";

const PUNTO_EN_USO =
  "Ese punto de venta ya está en uso en el sistema. Elegí otro o creá uno nuevo en ARCA.";

type Asignacion = {
  branchId: string;
  punto: number;
  /** Confirmó que ese punto lo usa sólo este sistema. */
  exclusivo: boolean;
  /** Confirmó cambiarle el punto a una sucursal que ya factura. */
  confirmarCambio?: boolean;
};

/** Sucursales activas con el punto que tienen asignado en ese ambiente. */
export async function sucursalesConPunto(
  db: Pick<Prisma.TransactionClient, "branch">,
  organizationId: string,
  ambiente: FiscalEnvironment,
): Promise<SucursalFiscal[]> {
  const sucursales = await db.branch.findMany({
    where: { organizationId, active: true, deletedAt: null },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      address: true,
      city: true,
      province: true,
      invoiceByDefault: true,
      productionConfiguration: {
        select: { point: true, enabled: true, activatedAt: true },
      },
      fiscalPoints: {
        where: { environment: "HOMOLOGATION", active: true },
        select: { number: true },
      },
    },
  });
  return sucursales.map((sucursal) => {
    const real = sucursal.productionConfiguration;
    const [dePrueba] = sucursal.fiscalPoints;
    return {
      id: sucursal.id,
      nombre: sucursal.name,
      domicilio: [sucursal.address, sucursal.city, sucursal.province]
        .filter(Boolean)
        .join(", "),
      punto:
        (ambiente === "PRODUCTION" ? real?.point : dePrueba?.number) ?? null,
      activa:
        ambiente === "PRODUCTION" && real?.enabled
          ? (real.activatedAt?.toISOString() ?? null)
          : null,
      facturaPorDefecto: sucursal.invoiceByDefault,
    };
  });
}

/**
 * Los que ya usa alguien con ese CUIT. Un dueño puede tener varias empresas con
 * el mismo: cada punto es de una sola sucursal, también cuando se prueba.
 */
async function puntosTomados(
  db: Pick<
    Prisma.TransactionClient,
    "fiscalPoint" | "fiscalProductionConfiguration"
  >,
  ambiente: FiscalEnvironment,
  cuit: string,
): Promise<{ point: number; organizationId: string }[]> {
  if (ambiente === "PRODUCTION")
    return db.fiscalProductionConfiguration.findMany({
      where: { issuerCuit: cuit },
      select: { point: true, organizationId: true },
    });
  const dePrueba = await db.fiscalPoint.findMany({
    where: {
      environment: ambiente,
      active: true,
      organization: { fiscalProfile: { path: ["cuit"], equals: cuit } },
    },
    select: { number: true, organizationId: true },
  });
  return dePrueba.map(({ number, organizationId }) => ({
    point: number,
    organizationId,
  }));
}

/**
 * Puntos de venta de la empresa (SISTEMA-207): cuáles tiene en ARCA, cuáles
 * faltan crear y con cuál factura cada sucursal. Nunca emite nada.
 */
@Injectable()
export class PuntosFiscalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly connection: ArcaConnectionService,
  ) {}

  async listar(actor: string, org: string): Promise<PuntosDeLaEmpresa> {
    const { ambiente, access, deArca, condicionIva } = await this.deArca(
      actor,
      org,
    );
    const [sucursales, tomados] = await Promise.all([
      sucursalesConPunto(this.prisma, org, ambiente),
      puntosTomados(this.prisma, ambiente, access.cuit),
    ]);
    const puntos = deArca.map((punto) => {
      const motivo = motivoDelPunto(punto, condicionIva);
      return {
        numero: punto.number,
        tipo: punto.type,
        sirve: !motivo,
        motivo,
        sucursalId:
          sucursales.find((sucursal) => sucursal.punto === punto.number)?.id ??
          null,
        enOtraEmpresa: tomados.some(
          (uso) => uso.point === punto.number && uso.organizationId !== org,
        ),
      };
    });
    return {
      ambiente,
      sinListado: !puntos.length,
      puntos,
      // Homologación no informa puntos: se prueba con cualquier número.
      porCrear:
        ambiente === "PRODUCTION"
          ? puntosPorCrear({
              sucursales,
              numerosDeArca: deArca.map(({ number }) => number),
              libres: puntos.filter(
                (punto) =>
                  punto.sirve && !punto.sucursalId && !punto.enOtraEmpresa,
              ).length,
              condicionIva,
            })
          : [],
    };
  }

  /** Con qué punto factura la sucursal. En real todavía no la activa. */
  async asignar(actor: string, org: string, pedido: Asignacion) {
    await this.organizations.authorizeFiscalManagement(actor, org);
    const { punto, exclusivo } = pedido;
    if (!esPuntoValido(punto))
      throw new BadRequestException(
        "El punto de venta es un número de 1 a 99998.",
      );
    if (!exclusivo)
      throw new BadRequestException(
        "Confirmá que ese punto lo va a usar sólo este sistema, en esta sucursal.",
      );
    const { ambiente, access, deArca, condicionIva } = await this.deArca(
      actor,
      org,
    );
    if (ambiente === "PRODUCTION" || deArca.length) {
      const elegido = deArca.find(({ number }) => number === punto);
      if (!elegido)
        throw new BadRequestException(
          `ARCA no tiene el punto ${formatearPunto(punto)} entre los de esta empresa.`,
        );
      const motivo = motivoDelPunto(elegido, condicionIva);
      if (motivo)
        throw new BadRequestException(
          `No se puede usar el punto ${formatearPunto(punto)}. ${motivo}`,
        );
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`production-config:${org}`},0))`;
        const sucursal = await tx.branch.findFirst({
          where: {
            id: pedido.branchId,
            organizationId: org,
            active: true,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!sucursal) throw new BadRequestException("Sucursal no disponible.");
        if (ambiente === "PRODUCTION")
          await this.asignarReal(tx, actor, org, access, pedido);
        else await this.asignarDePrueba(tx, actor, org, access.cuit, pedido);
      });
    } catch (cause) {
      // El punto es de una sola sucursal, también entre empresas con el mismo
      // CUIT. No se dice de quién es: puede ser de otra empresa.
      if (
        cause instanceof Prisma.PrismaClientKnownRequestError &&
        cause.code === "P2002"
      )
        throw new ConflictException(PUNTO_EN_USO);
      throw cause;
    }
  }

  private async asignarReal(
    tx: Prisma.TransactionClient,
    actor: string,
    org: string,
    access: { cuit: string; version: number },
    { branchId, punto, confirmarCambio }: Asignacion,
  ) {
    const previa = await tx.fiscalProductionConfiguration.findUnique({
      where: { branchId },
    });
    const otroCuit = Boolean(previa && previa.issuerCuit !== access.cuit);
    if (previa?.point === punto && !otroCuit) return;
    if (previa?.activatedAt && !confirmarCambio)
      throw new ConflictException({
        error: "CAMBIO_DE_PUNTO",
        message: otroCuit
          ? `Esta sucursal facturaba con otro CUIT, en el punto ${formatearPunto(previa.point)}. Esas facturas quedan como están; las nuevas salen con el CUIT actual y hay que volver a activarla.`
          : `Esta sucursal ya factura con el punto ${formatearPunto(previa.point)}. Las facturas hechas quedan con ese número y las nuevas empiezan a salir con el ${formatearPunto(punto)}.`,
      });
    const datos = {
      point: punto,
      issuerCuit: access.cuit,
      credentialVersion: access.version,
      exclusiveConfirmed: true,
    };
    await tx.fiscalProductionConfiguration.upsert({
      where: { branchId },
      create: { organizationId: org, branchId, ...datos },
      // Con otro CUIT es otra numeración: se activa de nuevo.
      update: {
        ...datos,
        ...(otroCuit ? { enabled: false, activatedAt: null } : {}),
      },
    });
    await tx.auditLog.create({
      data: {
        organizationId: org,
        branchId,
        actorId: actor,
        entityType: "FISCAL_PRODUCTION_CONFIGURATION",
        entityId: branchId,
        action: previa ? "PUNTO_CAMBIADO" : "PUNTO_ASIGNADO",
        ...(previa
          ? { before: { point: previa.point, issuerCuit: previa.issuerCuit } }
          : {}),
        after: { point: punto, issuerCuit: access.cuit },
      },
    });
  }

  /** En homologación cada sucursal usa uno solo: el elegido reemplaza al otro. */
  private async asignarDePrueba(
    tx: Prisma.TransactionClient,
    actor: string,
    org: string,
    cuit: string,
    { branchId, punto }: Asignacion,
  ) {
    // En real lo asegura la base; acá se decide de a una empresa por CUIT.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`fiscal-point:${cuit}`},0))`;
    const delMismoNumero = await tx.fiscalPoint.findUnique({
      where: {
        organizationId_environment_number: {
          organizationId: org,
          environment: "HOMOLOGATION",
          number: punto,
        },
      },
    });
    if (delMismoNumero && delMismoNumero.branchId !== branchId)
      throw new ConflictException(
        "Ese punto ya está asignado a otra sucursal. Elegí otro número.",
      );
    const tomados = await puntosTomados(tx, "HOMOLOGATION", cuit);
    if (
      !delMismoNumero?.active &&
      tomados.some((uso) => uso.point === punto && uso.organizationId !== org)
    )
      throw new ConflictException(PUNTO_EN_USO);
    await tx.fiscalPoint.updateMany({
      where: {
        organizationId: org,
        branchId,
        environment: "HOMOLOGATION",
        active: true,
        number: { not: punto },
      },
      data: { active: false },
    });
    if (delMismoNumero?.active) return;
    const { id } = delMismoNumero
      ? await tx.fiscalPoint.update({
          where: { id: delMismoNumero.id },
          data: { active: true },
        })
      : await tx.fiscalPoint.create({
          data: { organizationId: org, branchId, number: punto },
        });
    await tx.auditLog.create({
      data: {
        organizationId: org,
        branchId,
        actorId: actor,
        entityType: "FISCAL_POINT",
        entityId: id,
        action: "PUNTO_ASIGNADO",
        after: { number: punto, environment: "HOMOLOGATION" },
      },
    });
  }

  /**
   * Por qué número va cada comprobante, para revisarlo antes de activar. Con
   * `elegido` contesta por ese punto, antes de asignárselo a la sucursal: quien
   * viene de otro programa ve que la numeración sigue donde quedó.
   */
  async series(
    actor: string,
    org: string,
    branchId: string,
    elegido?: number,
  ): Promise<SeriesDeLaSucursal> {
    if (elegido !== undefined && !esPuntoValido(elegido))
      throw new BadRequestException(
        "El punto de venta es un número de 1 a 99998.",
      );
    const ambiente = ambienteDelAlta();
    const access = await this.connection.access(actor, org, "setup", ambiente);
    const sucursal = (
      await sucursalesConPunto(this.prisma, org, ambiente)
    ).find(({ id }) => id === branchId);
    const punto = sucursal && (elegido ?? sucursal.punto);
    if (!punto)
      throw new BadRequestException(
        "Elegí primero el punto de venta de la sucursal.",
      );
    const series: SeriesDeLaSucursal["series"] = [];
    const { fiscalProfile } = await this.prisma.organization.findUniqueOrThrow({
      where: { id: org },
      select: { fiscalProfile: true },
    });
    const emisor = emisorDelPerfil(readFiscalProfile(fiscalProfile));
    // Cada letra lleva su numeración, y las notas de crédito la suya.
    for (const tipo of tiposQueEmite(emisor).flatMap((factura) => [
      factura,
      notaDeCreditoDe(factura),
    ]))
      series.push({
        tipo,
        nombre: nombreDelTipo(tipo),
        ultimo: await this.connection.ultimo(access, punto, tipo),
      });
    return {
      punto,
      series,
      deOtroSistema:
        ambiente === "PRODUCTION" &&
        series.some(({ ultimo }) => ultimo > 0) &&
        !(await this.prisma.fiscalDocument.findFirst({
          where: {
            environment: ambiente,
            issuerCuit: access.cuit,
            point: punto,
            status: "AUTHORIZED",
          },
          select: { id: true },
        })),
    };
  }

  private async deArca(actor: string, org: string) {
    const ambiente = ambienteDelAlta();
    const access = await this.connection.access(actor, org, "setup", ambiente);
    const deArca = await this.connection.puntos(access);
    const { fiscalProfile } = await this.prisma.organization.findUniqueOrThrow({
      where: { id: org },
      select: { fiscalProfile: true },
    });
    return {
      ambiente,
      access,
      deArca,
      condicionIva: readFiscalProfile(fiscalProfile).vatCondition,
    };
  }
}
