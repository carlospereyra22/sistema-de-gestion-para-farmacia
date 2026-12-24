import { Injectable, NotFoundException } from "@nestjs/common";
import type {
  EmpresaDestino,
  ProductoDeDestino,
  RecepcionEntreEmpresas,
  ResumenEntreEmpresas,
} from "@gestion/contracts";

import { rangoDeHistorial } from "../common/db/rango-historial";
import { PrismaService } from "../prisma/prisma.service";
import {
  exigirPermiso,
  permisosDelUsuario,
} from "../roles/permisos-del-usuario";
import { empresasDelDueno, nombreDeEmpresa } from "./empresas-del-dueno";
import {
  buscarEnDestino,
  numeroDeLote,
  productosDeOrigen,
  reconocerEnDestino,
} from "./producto-en-destino";
import { TransfersService } from "./transfers.service";

/**
 * Consultas de las transferencias entre empresas del mismo dueño (SISTEMA-203).
 * Los pasos (preparar, despachar, recibir, cancelar) son los de siempre y están
 * en `transfers.service.ts`.
 */
@Injectable()
export class EntreEmpresasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transfers: TransfersService,
  ) {}

  async destinos(
    actorId: string,
    organizationId: string,
  ): Promise<{ empresas: EmpresaDestino[] }> {
    await this.permisos(actorId, organizationId);
    return { empresas: await empresasDelDueno(this.prisma, organizationId) };
  }

  async porRecibir(actorId: string, organizationId: string, branchId: string) {
    await this.permisos(actorId, organizationId);
    return {
      cantidad: await this.prisma.transfer.count({
        where: {
          destinationOrganizationId: organizationId,
          destinationBranchId: branchId,
          status: "IN_TRANSIT",
        },
      }),
    };
  }

  async recepcion(
    actorId: string,
    organizationId: string,
    branchId: string,
    id: string,
  ): Promise<RecepcionEntreEmpresas> {
    const permisos = await this.permisos(actorId, organizationId);
    const transfer = await this.enCamino(organizationId, branchId, id);
    const origenes = await productosDeOrigen(
      this.prisma,
      transfer.organizationId,
      transfer.items.map((item) => item.productId),
    );
    const destinos = await reconocerEnDestino(
      this.prisma,
      { origenId: transfer.organizationId, organizationId, branchId },
      [...origenes.values()],
    );
    const lotes = new Map(
      (
        await this.prisma.productLot.findMany({
          where: { id: { in: transfer.items.map((item) => item.lotId) } },
          select: { id: true, number: true, expiresAt: true },
        })
      ).map((lote) => [lote.id, lote]),
    );
    const puntas = await this.transfers.entreEmpresas([transfer]);
    const veCostos = permisos.has("COST_READ");
    return {
      ...puntas.get(transfer.id)!,
      id: transfer.id,
      comprobante: transfer.comprobante,
      despachadaEl: transfer.dispatchedAt?.toISOString() ?? null,
      puedeCrear: permisos.has("CATALOG_MANAGE"),
      puedeCambiarPrecios: permisos.has("CATALOG_PRICE"),
      productos: [...origenes.values()]
        .sort((a, b) => a.name.localeCompare(b.name, "es-AR"))
        .map((p) => ({
          id: p.id,
          name: p.name,
          marca: p.brand || p.laboratory?.name || null,
          codigo: p.barcodes[0]?.code ?? null,
          bajoReceta: p.prescriptionRequired,
          lotes: transfer.items
            .filter((item) => item.productId === p.id)
            .map((item) => {
              const lote = lotes.get(item.lotId);
              return {
                itemId: item.id,
                numero: lote ? numeroDeLote(lote.number) : null,
                vence: lote?.expiresAt?.toISOString().slice(0, 10) ?? null,
                unidades: item.quantity,
                costoMinor: veCostos
                  ? (item.unitCostMinor?.toString() ?? null)
                  : null,
              };
            }),
          ...destinos.get(p.id)!,
        })),
    };
  }

  /** Elegir a mano a qué producto entra, si no es ninguno de los que se ofrecen. */
  async buscar(
    actorId: string,
    organizationId: string,
    branchId: string,
    id: string,
    { productId, texto }: { productId: string; texto: string },
  ): Promise<{ productos: ProductoDeDestino[] }> {
    await this.permisos(actorId, organizationId);
    const transfer = await this.enCamino(organizationId, branchId, id);
    const origen = transfer.items.some((item) => item.productId === productId)
      ? (
          await productosDeOrigen(this.prisma, transfer.organizationId, [
            productId,
          ])
        ).get(productId)
      : undefined;
    if (!origen)
      throw new NotFoundException("Ese producto no está en la transferencia.");
    return {
      productos: await buscarEnDestino(
        this.prisma,
        { origenId: transfer.organizationId, organizationId, branchId },
        origen,
        texto,
      ),
    };
  }

  /**
   * Cuánto se pasó con cada empresa, al costo: lo recibido en el período y lo
   * que sigue en camino. Como los reportes, sólo de las sucursales a las que
   * entra la persona.
   */
  async resumen(
    actorId: string,
    organizationId: string,
    periodo: { desde?: string; hasta?: string },
  ): Promise<ResumenEntreEmpresas> {
    const permisos = await this.permisos(actorId, organizationId);
    exigirPermiso(permisos, "COST_READ", "ver costos");
    const { inicio, fin } = rangoDeHistorial(periodo);
    const [propias, ajenas] = await Promise.all([
      this.prisma.userBranch.findMany({
        where: { userId: actorId, branch: { organizationId } },
        select: { branchId: true },
      }),
      this.prisma.branch.count({
        where: {
          organizationId,
          deletedAt: null,
          userMemberships: { none: { userId: actorId } },
        },
      }),
    ]);
    const sucursales = propias.map(({ branchId }) => branchId);
    const filas = await this.prisma.$queryRaw<
      { id: string; enviado: bigint; recibido: bigint; enCamino: bigint }[]
    >`
      SELECT otra::text AS id,
        COALESCE(sum(importe) FILTER (WHERE enviada AND recibida), 0)::bigint AS enviado,
        COALESCE(sum(importe) FILTER (WHERE NOT enviada AND recibida), 0)::bigint AS recibido,
        COALESCE(sum(importe) FILTER (WHERE enviada AND NOT recibida), 0)::bigint AS "enCamino"
      FROM (
        SELECT t."organizationId" = ${organizationId}::uuid AS enviada,
          t.status = 'RECEIVED' AS recibida,
          CASE WHEN t."organizationId" = ${organizationId}::uuid
            THEN t."destinationOrganizationId" ELSE t."organizationId" END AS otra,
          i.quantity * COALESCE(i."unitCostMinor", 0) AS importe
        FROM "Transfer" t JOIN "TransferItem" i ON i."transferId" = t.id
        WHERE t."destinationOrganizationId" IS NOT NULL
          AND ((t."organizationId" = ${organizationId}::uuid
                AND t."sourceBranchId" = ANY(${sucursales}::uuid[]))
            OR (t."destinationOrganizationId" = ${organizationId}::uuid
                AND t."destinationBranchId" = ANY(${sucursales}::uuid[])))
          AND (t.status = 'IN_TRANSIT'
            OR (t.status = 'RECEIVED' AND t."receivedAt" >= ${inicio}
                AND t."receivedAt" <= ${fin ?? new Date()}))
      ) x GROUP BY otra`;
    const nombres = new Map(
      (
        await this.prisma.organization.findMany({
          where: { id: { in: filas.map(({ id }) => id) } },
          select: { id: true, name: true, ticketHeader: true },
        })
      ).map((empresa) => [empresa.id, nombreDeEmpresa(empresa)]),
    );
    return {
      empresas: filas
        .map((fila) => ({
          id: fila.id,
          name: nombres.get(fila.id) ?? "",
          enviadoMinor: fila.enviado.toString(),
          recibidoMinor: fila.recibido.toString(),
          enCaminoMinor: fila.enCamino.toString(),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, "es-AR")),
      parcial: ajenas > 0,
    };
  }

  /** La transferencia que otra empresa le mandó a esta sucursal. */
  private async enCamino(organizationId: string, branchId: string, id: string) {
    const transfer = await this.prisma.transfer.findFirst({
      where: {
        id,
        destinationOrganizationId: organizationId,
        destinationBranchId: branchId,
      },
      include: { items: true },
    });
    if (transfer?.status !== "IN_TRANSIT")
      throw new NotFoundException(
        transfer?.status === "RECEIVED"
          ? "Esta transferencia ya se recibió. Actualizá la lista."
          : "La transferencia ya no está en camino. Actualizá la lista.",
      );
    return transfer;
  }

  private async permisos(actorId: string, organizationId: string) {
    const permisos = await permisosDelUsuario(
      this.prisma,
      actorId,
      organizationId,
    );
    exigirPermiso(permisos, "INVENTORY_MANAGE", "mover mercadería");
    return permisos;
  }
}
