import { BadRequestException, Injectable } from "@nestjs/common";
import type { IvaDeLosProductos } from "@gestion/contracts";
import { readFiscalProfile } from "../organizations/fiscal-profile";
import { OrganizationsService } from "../organizations/organizations.service";
import { PrismaService } from "../prisma/prisma.service";
import { alicuotaDe } from "./importes-del-comprobante";

/**
 * Con qué IVA se van a facturar los productos (SISTEMA-207). La responsable
 * inscripta lo confirma una vez, antes de activar: hasta entonces la C no lo
 * necesitaba y pudo quedar sin revisar.
 */
@Injectable()
export class IvaDeProductosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
  ) {}

  /** Cuántos productos activos hay con cada IVA. */
  async resumen(actor: string, org: string): Promise<IvaDeLosProductos> {
    await this.organizations.authorizeFiscalManagement(actor, org);
    const grupos = await this.prisma.product.groupBy({
      by: ["isMedication", "vatRate"],
      where: { organizationId: org, active: true },
      _count: true,
    });
    const resumen: IvaDeLosProductos = [];
    for (const { isMedication, vatRate, _count } of grupos) {
      const alicuota = alicuotaDe({ isMedication, vatRate });
      const fila = resumen.find(
        (una) =>
          una.esMedicamento === isMedication && una.alicuota === alicuota,
      );
      if (fila) fila.cantidad += _count;
      else
        resumen.push({
          esMedicamento: isMedication,
          alicuota,
          cantidad: _count,
        });
    }
    return resumen.sort((a, b) => b.cantidad - a.cantidad);
  }

  async confirmar(actor: string, org: string) {
    await this.organizations.authorizeFiscalManagement(actor, org);
    await this.prisma.$transaction(async (tx) => {
      const { fiscalProfile, vatConfirmedAt } =
        await tx.organization.findUniqueOrThrow({
          where: { id: org },
          select: { fiscalProfile: true, vatConfirmedAt: true },
        });
      if (readFiscalProfile(fiscalProfile).vatCondition !== "REGISTERED")
        throw new BadRequestException(
          "Sólo una empresa responsable inscripta informa el IVA de sus productos.",
        );
      if (vatConfirmedAt) return;
      await tx.organization.update({
        where: { id: org },
        data: { vatConfirmedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          organizationId: org,
          actorId: actor,
          entityType: "ORGANIZATION",
          entityId: org,
          action: "IVA_DE_PRODUCTOS_CONFIRMADO",
        },
      });
    });
  }
}
