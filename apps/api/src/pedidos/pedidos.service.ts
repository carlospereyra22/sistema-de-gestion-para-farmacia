import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";

import { CatalogoOnlineService } from "../catalogo-online/catalogo-online.service";
import { PreventaPedidosService } from "../preventa/preventa-pedidos.service";
import { escaparLike } from "../catalog/busqueda-productos";
import { PrismaService } from "../prisma/prisma.service";
import {
  ESTADOS_POR_GRUPO,
  grupoUsaFechas,
  paginaDePedidos,
  vistaUnificadaDisponible,
  type GrupoPedidos,
  type OrigenPedido,
} from "./pedidos-reglas";

export type FiltroPedidosUnificados = {
  grupo?: GrupoPedidos;
  origen?: OrigenPedido;
  desde?: string;
  hasta?: string;
  /** Preventista: sólo tiene sentido para los pedidos de preventa. */
  vendedorId?: string;
  /** Cliente o número de pedido. */
  buscar?: string;
  /** Página de la lista (SISTEMA-211); sin ella, los últimos 300. */
  pagina?: number;
  porPagina?: number;
};

/** Tope para quien no pide páginas (la web anterior a SISTEMA-211). */
const LIMITE = 300;
/**
 * Hasta cuántos clientes o números se miran por búsqueda: con una letra sola
 * coinciden casi todos y la base no recibe listas sin fin.
 */
const LIMITE_DE_BUSQUEDA = 5_000;

type PedidoDelCatalogo = Awaited<
  ReturnType<CatalogoOnlineService["pedidos"]>
>["items"][number];
type PedidoDePreventa = Awaited<
  ReturnType<PreventaPedidosService["listar"]>
>["items"][number];

/** Un origen que no se trae. */
const NINGUNO = { filas: [], total: 0, vivos: 0, totalMinor: 0n };

const SIN_PERMISO =
  "No tenés permiso para esta operación. Pedíselo al dueño de la empresa.";

const PERMISOS_PREVENTA = [
  "PREVENTA_SELL",
  "PREVENTA_DELIVER",
  "PREVENTA_MANAGE",
] as const;

/**
 * Pantalla Pedidos (SISTEMA-119): los pedidos del catálogo online y los de
 * preventa juntos, si la farmacia lo eligió. Sólo lee: cada pedido se resuelve
 * con los endpoints de su módulo, que siguen siendo la autoridad. Ver
 * docs/PEDIDOS.md.
 */
@Injectable()
export class PedidosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: CatalogoOnlineService,
    private readonly preventa: PreventaPedidosService,
  ) {}

  /** La farmacia elige ver los pedidos juntos o cada uno en su módulo. */
  async cambiarVista(actorId: string, organizationId: string, unir: boolean) {
    const codigos = await this.permisos(actorId, organizationId);
    if (!codigos.has("ORGANIZATION_MANAGE"))
      throw new ForbiddenException(SIN_PERMISO);
    return this.prisma.$transaction(async (tx) => {
      const [antes] = await tx.$queryRaw<
        {
          catalogEnabled: boolean;
          preventaEnabled: boolean;
          unifiedOrders: boolean;
        }[]
      >`SELECT "catalogEnabled", "preventaEnabled", "unifiedOrders"
        FROM "Organization" WHERE id = ${organizationId}::uuid FOR UPDATE`;
      if (!antes) throw new ForbiddenException(SIN_PERMISO);
      if (unir && !vistaUnificadaDisponible(antes))
        throw new BadRequestException(
          "Para ver los pedidos juntos la empresa necesita Catálogo online y Preventa.",
        );
      if (antes.unifiedOrders === unir) return { unifiedOrders: unir };
      await tx.organization.update({
        where: { id: organizationId },
        data: { unifiedOrders: unir },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "Organization",
          entityId: organizationId,
          action: "ORGANIZATION_UNIFIED_ORDERS_CHANGED",
          before: { unifiedOrders: antes.unifiedOrders },
          after: { unifiedOrders: unir },
        },
      });
      return { unifiedOrders: unir };
    });
  }

  async listar(
    actorId: string,
    organizationId: string,
    filtro: FiltroPedidosUnificados,
  ) {
    const organizacion = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        catalogEnabled: true,
        preventaEnabled: true,
        unifiedOrders: true,
      },
    });
    if (!organizacion?.unifiedOrders || !vistaUnificadaDisponible(organizacion))
      throw new ForbiddenException(
        "Esta empresa ve los pedidos en Catálogo online y en Preventa.",
      );
    const codigos = await this.permisos(actorId, organizationId);
    const verCatalogo = codigos.has("SALE_READ");
    const verPreventa = PERMISOS_PREVENTA.some((c) => codigos.has(c));
    if (!verCatalogo && !verPreventa) throw new ForbiddenException(SIN_PERMISO);

    const estados = filtro.grupo ? ESTADOS_POR_GRUPO[filtro.grupo] : undefined;
    const fechas = grupoUsaFechas(filtro.grupo)
      ? { desde: filtro.desde, hasta: filtro.hasta }
      : {};
    // El filtro de preventista deja afuera los del catálogo (no tienen).
    const traerCatalogo =
      verCatalogo && filtro.origen !== "preventa" && !filtro.vendedorId;
    const traerPreventa = verPreventa && filtro.origen !== "catalogo";

    const pagina = filtro.pagina ?? 1;
    const porPagina = filtro.pagina ? (filtro.porPagina ?? 10) : LIMITE;
    const tope = pagina * porPagina;
    const busqueda = await this.buscados(organizationId, filtro.buscar);

    const [catalogo, preventa, local, porAtenderPreventa] = await Promise.all([
      traerCatalogo
        ? this.catalogo.indiceDePedidos(
            actorId,
            organizationId,
            {
              estados: estados?.catalogo,
              ...fechas,
              busqueda: busqueda && {
                clientes: busqueda.clientes,
                pedidos: busqueda.catalogo,
              },
            },
            tope,
          )
        : NINGUNO,
      traerPreventa
        ? this.preventa.indice(
            actorId,
            organizationId,
            {
              estados: estados?.preventa,
              vendedorId: filtro.vendedorId,
              ...fechas,
              busqueda: busqueda && {
                clientes: busqueda.clientes,
                pedidos: busqueda.preventa,
              },
            },
            tope,
          )
        : NINGUNO,
      verCatalogo
        ? this.catalogo.pendientesDelLocal(actorId, organizationId)
        : { recibidos: 0, descuentaStock: false },
      verPreventa ? this.preventa.pendientes(actorId, organizationId) : 0,
    ]);

    // Con sus renglones, sólo los de la página.
    const enPagina = paginaDePedidos(
      catalogo.filas,
      preventa.filas,
      pagina,
      porPagina,
    );
    const ids = (origen: OrigenPedido) =>
      enPagina.filter((fila) => fila.origen === origen).map(({ id }) => id);
    const [delCatalogo, dePreventa] = await Promise.all([
      ids("catalogo").length
        ? this.catalogo
            .pedidos(actorId, organizationId, { ids: ids("catalogo") })
            .then(({ items }) => new Map(items.map((p) => [p.id, p] as const)))
        : undefined,
      ids("preventa").length
        ? this.preventa
            .listar(actorId, organizationId, { ids: ids("preventa") })
            .then(({ items }) => new Map(items.map((p) => [p.id, p] as const)))
        : undefined,
    ]);
    // En el orden de la página, cada uno con sus renglones.
    const items: (
      | { origen: "catalogo"; pedido: PedidoDelCatalogo }
      | { origen: "preventa"; pedido: PedidoDePreventa }
    )[] = [];
    for (const { origen, id } of enPagina)
      if (origen === "catalogo") {
        const pedido = delCatalogo?.get(id);
        if (pedido) items.push({ origen, pedido });
      } else {
        const pedido = dePreventa?.get(id);
        if (pedido) items.push({ origen, pedido });
      }
    return {
      origenes: { catalogo: verCatalogo, preventa: verPreventa },
      porAtender: {
        catalogo: local.recibidos,
        preventa: porAtenderPreventa,
      },
      descuentaStock: local.descuentaStock,
      total: catalogo.total + preventa.total,
      // De todo el filtro, no sólo de la página: sin cancelados ni rechazados.
      resumen: {
        cantidad: catalogo.vivos + preventa.vivos,
        totalMinor: (catalogo.totalMinor + preventa.totalMinor).toString(),
      },
      items,
    };
  }

  /**
   * Lo que se buscó (SISTEMA-211): clientes por nombre, sin importar tildes, y
   * pedidos por número como se ve en la pantalla (`000128`, `P-00512`). Se
   * busca en la base: la pantalla sólo tiene una página.
   */
  private async buscados(organizationId: string, buscar?: string) {
    const texto = buscar?.trim();
    if (!texto) return undefined;
    const patron = `%${escaparLike(texto)}%`;
    const conNumero = /\d/.test(texto);
    const [clientes, catalogo, preventa] = await Promise.all([
      this.prisma.$queryRaw<{ id: string }[]>`
        SELECT c.id FROM "Customer" c
        WHERE c."organizationId" = ${organizationId}::uuid
          AND texto_busqueda(c.name) LIKE texto_busqueda(${patron})
          AND (EXISTS (SELECT 1 FROM "CatalogOrder" o WHERE o."customerId" = c.id)
            OR EXISTS (SELECT 1 FROM "PreventaOrder" o WHERE o."customerId" = c.id))
        LIMIT ${LIMITE_DE_BUSQUEDA}`,
      conNumero
        ? this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM "CatalogOrder"
        WHERE "organizationId" = ${organizationId}::uuid
          AND lpad(number::text, greatest(6, length(number::text)), '0') LIKE ${patron}
        ORDER BY number DESC LIMIT ${LIMITE_DE_BUSQUEDA}`
        : [],
      conNumero
        ? this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM "PreventaOrder"
        WHERE "organizationId" = ${organizationId}::uuid
          AND 'p-' || lpad(number::text, greatest(5, length(number::text)), '0')
            LIKE lower(${patron})
        ORDER BY number DESC LIMIT ${LIMITE_DE_BUSQUEDA}`
        : [],
    ]);
    const ids = (filas: { id: string }[]) => filas.map(({ id }) => id);
    return {
      clientes: ids(clientes),
      catalogo: ids(catalogo),
      preventa: ids(preventa),
    };
  }

  private async permisos(actorId: string, organizationId: string) {
    const membership = await this.prisma.userOrganization.findUnique({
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
    return new Set(
      membership?.active
        ? membership.roles.flatMap(({ role }) =>
            role.permissions.map(({ permission }) => permission.code),
          )
        : [],
    );
  }
}
