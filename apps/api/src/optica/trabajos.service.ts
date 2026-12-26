import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  CobroDeTrabajo,
  EstadoDeTrabajo,
  FichaDeTrabajo,
  PaginaDeTrabajos,
  TipoDeRenglonDeTrabajo,
  TipoDeTrabajo,
  TrabajoDeOptica,
} from "@gestion/contracts";
import { ESTADOS_DE_TRABAJO } from "@gestion/contracts";
import { Prisma } from "@prisma/client";

import { cargarReglas, precioRedondeado } from "../catalog/reglas-redondeo";
import { comoFecha, diasHasta, esDia } from "../mascotas/reglas";
import { fechaArgentina } from "../parties/ficha-cliente";
import { PrismaService } from "../prisma/prisma.service";
import { exigirPermiso } from "../roles/permisos-del-usuario";
import { nombreDeLaFarmacia } from "../seguimientos/acceso";
import { armarCobro } from "./cobro-de-trabajos";
import {
  ajustesDe,
  auditar,
  CLIENTE,
  comoCliente,
  comoReceta,
  dia,
  instante,
  POR_PAGINA,
  queDiga,
  quienEs,
  sinCambios,
  texto,
  unaSolaVez,
} from "./comun";
import type {
  CambioDeTrabajoDto,
  CobroQuery,
  EstadoDeTrabajoDto,
  ListaDeTrabajosQuery,
  NuevoTrabajoDto,
  TrabajoDto,
} from "./optica.dto";
import {
  marcasAlPasar,
  mensajeDeRetiro,
  repartirCobertura,
  totalDelTrabajo,
} from "./reglas";

export const ABIERTOS: EstadoDeTrabajo[] = [
  "A_PEDIR",
  "EN_LABORATORIO",
  "LISTO",
];

const PARA_LISTAR = {
  customer: CLIENTE,
  laboratorio: { select: { id: true, name: true } },
  renglones: { orderBy: { orden: "asc" } },
  sale: { select: { payments: { select: { method: true } } } },
} as const satisfies Prisma.OpticaTrabajoInclude;

type TrabajoLeido = Prisma.OpticaTrabajoGetPayload<{
  include: typeof PARA_LISTAR;
}>;

/** «Armazón Vulk + Cristales orgánicos». */
export const resumenDe = (
  renglones: readonly { descripcion: string; cantidad: number }[],
) =>
  renglones
    .map((r) =>
      r.cantidad > 1 ? `${r.cantidad} x ${r.descripcion}` : r.descripcion,
    )
    .join(" + ");

function comoTrabajo(t: TrabajoLeido, hoy: string): TrabajoDeOptica {
  const prometidoPara = dia(t.prometidoPara);
  return {
    id: t.id,
    numero: t.numero,
    tipo: t.tipo as TipoDeTrabajo,
    estado: t.estado as EstadoDeTrabajo,
    cliente: comoCliente(t.customer),
    resumen: resumenDe(t.renglones),
    prometidoPara,
    dias: prometidoPara ? diasHasta(prometidoPara, hoy) : null,
    laboratorio: t.laboratorio,
    totalMinor: totalDelTrabajo(t.renglones).toString(),
    coberturaMinor: t.coberturaMinor.toString(),
    cobrado: Boolean(t.saleId),
    quedoACuenta: Boolean(
      t.sale?.payments.some(({ method }) => method === "ACCOUNT"),
    ),
    coberturaCobrada: Boolean(t.coberturaSaleId),
    avisadoEn: instante(t.avisadoEn),
    creadoEn: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

/**
 * Trabajos de una óptica (SISTEMA-206), por sucursal: qué se encargó, a qué
 * laboratorio fue y cómo va. No cobran ni mueven stock: eso lo hace la venta
 * que queda enlazada. No se borran: se anulan.
 */
@Injectable()
export class TrabajosService {
  constructor(private readonly prisma: PrismaService) {}

  async lista(
    actorId: string,
    organizationId: string,
    {
      branchId,
      buscar = "",
      cliente,
      estado = "ABIERTOS",
      pagina = 1,
    }: ListaDeTrabajosQuery,
  ): Promise<PaginaDeTrabajos> {
    const { puedeCambiar, enSucursal } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_READ",
    );
    enSucursal(branchId);
    const ids = buscar.trim()
      ? (
          await this.prisma.$queryRaw<{ id: string }[]>`
            SELECT t.id FROM "OpticaTrabajo" t
            JOIN "Customer" c ON c.id = t."customerId"
            WHERE t."organizationId" = ${organizationId}::uuid
              AND t."branchId" = ${branchId}::uuid
              AND ${queDiga(Prisma.sql`concat_ws(' ', t.numero::text, c.name, c.document, c."billingPhone")`, buscar)}
            ORDER BY t.numero DESC LIMIT 1000`
        ).map(({ id }) => id)
      : undefined;
    const todos: Prisma.OpticaTrabajoWhereInput = {
      organizationId,
      branchId,
      ...(cliente ? { customerId: cliente } : {}),
      ...(ids ? { id: { in: ids } } : {}),
    };
    const where: Prisma.OpticaTrabajoWhereInput = {
      ...todos,
      ...(estado === "TODOS"
        ? {}
        : { estado: estado === "ABIERTOS" ? { in: ABIERTOS } : estado }),
    };
    const enCurso =
      estado === "ABIERTOS" || ABIERTOS.includes(estado as EstadoDeTrabajo);
    const [total, items, porEstado] = await Promise.all([
      this.prisma.opticaTrabajo.count({ where }),
      this.prisma.opticaTrabajo.findMany({
        where,
        include: PARA_LISTAR,
        // Lo que está en curso, por lo que vence antes; lo demás, lo último.
        orderBy: enCurso
          ? [
              { prometidoPara: { sort: "asc", nulls: "last" } },
              { numero: "asc" },
            ]
          : { numero: "desc" },
        skip: (pagina - 1) * POR_PAGINA,
        take: POR_PAGINA,
      }),
      this.prisma.opticaTrabajo.groupBy({
        by: ["estado"],
        where: todos,
        _count: true,
      }),
    ]);
    const hoy = fechaArgentina(new Date());
    return {
      items: items.map((t) => comoTrabajo(t, hoy)),
      total,
      pagina,
      porPagina: POR_PAGINA,
      cuenta: Object.fromEntries(
        ESTADOS_DE_TRABAJO.map(({ codigo }) => [
          codigo,
          porEstado.find((g) => g.estado === codigo)?._count ?? 0,
        ]),
      ) as PaginaDeTrabajos["cuenta"],
      puedeCambiar,
    };
  }

  async ficha(
    actorId: string,
    organizationId: string,
    id: string,
  ): Promise<FichaDeTrabajo> {
    const { puedeCambiar, veCostos, enSucursal } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_READ",
    );
    const venta = { include: { payments: true } } as const;
    const t = await this.prisma.opticaTrabajo.findFirst({
      where: { id, organizationId },
      include: {
        ...PARA_LISTAR,
        customer: {
          select: {
            ...CLIENTE.select,
            billingAddress: true,
            billingCity: true,
          },
        },
        obraSocial: { select: { id: true, name: true } },
        receta: { include: { customer: CLIENTE } },
        sale: venta,
        coberturaSale: venta,
      },
    });
    if (!t) throw new NotFoundException("Ese trabajo no está.");
    enSucursal(t.branchId);
    const [saldo, tecnico, empresa] = await Promise.all([
      this.prisma.customerAccountMovement.groupBy({
        by: ["type"],
        where: { organizationId, customerId: t.customerId },
        _sum: { amountMinor: true },
      }),
      ajustesDe(this.prisma, t.branchId),
      nombreDeLaFarmacia(this.prisma, organizationId),
    ]);
    const comoCobro = (s: typeof t.sale): CobroDeTrabajo | null =>
      s && {
        saleId: s.id,
        fecha: instante(s.completedAt),
        totalMinor: s.totalMinor.toString(),
        aCuentaMinor: s.payments
          .filter(({ method }) => method === "ACCOUNT")
          .reduce((suma, pago) => suma + pago.amountMinor, 0n)
          .toString(),
      };
    return {
      ...comoTrabajo(t, fechaArgentina(new Date())),
      domicilio:
        [t.customer.billingAddress, t.customer.billingCity]
          .filter(Boolean)
          .join(", ") || null,
      recetaId: t.recetaId,
      receta: t.receta && comoReceta(t.receta),
      tipoDeCristal: t.tipoDeCristal,
      material: t.material,
      tratamientos: t.tratamientos,
      medidas: t.medidas,
      indicaciones: t.indicaciones,
      notas: t.notas,
      laboratorioId: t.laboratorioId,
      veCostos,
      costoMinor: veCostos ? (t.costoMinor?.toString() ?? null) : null,
      obraSocialId: t.obraSocialId,
      obraSocial: t.obraSocial,
      afiliado: t.afiliado,
      autorizacion: t.autorizacion,
      renglones: t.renglones.map((r) => ({
        tipo: r.tipo as TipoDeRenglonDeTrabajo,
        productId: r.productId,
        descripcion: r.descripcion,
        cantidad: r.cantidad,
        precioMinor: r.precioMinor.toString(),
      })),
      reponerEl: dia(t.reponerEl),
      cobro: comoCobro(t.sale),
      cobroDeObraSocial: comoCobro(t.coberturaSale),
      saldoDelClienteMinor: saldo
        .reduce(
          (suma, m) =>
            suma + (m.type === "DEBIT" ? 1n : -1n) * (m._sum.amountMinor ?? 0n),
          0n,
        )
        .toString(),
      mensajeDeRetiro: mensajeDeRetiro({
        cliente: t.customer.name,
        empresa,
        tipo: t.tipo,
        numero: t.numero,
      }),
      enLaboratorioEn: instante(t.enLaboratorioEn),
      listoEn: instante(t.listoEn),
      entregadoEn: instante(t.entregadoEn),
      anulado: t.anuladoEn
        ? { fecha: t.anuladoEn.toISOString(), motivo: t.anuladoMotivo ?? "" }
        : null,
      cargadoPor: t.createdByName,
      tecnico,
      puedeCambiar,
    };
  }

  /** Lo que va al carrito de Ventas para cobrar esos trabajos. */
  async cobro(
    actorId: string,
    organizationId: string,
    { branchId, parte, trabajos }: CobroQuery,
  ) {
    const { enSucursal } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_READ",
    );
    enSucursal(branchId);
    return armarCobro(
      this.prisma,
      { organizationId, branchId },
      { parte, trabajoIds: trabajos },
    );
  }

  private datos(datos: TrabajoDto) {
    for (const [fecha, que] of [
      [datos.prometidoPara, "La fecha prometida"],
      [datos.reponerEl, "La fecha para reponer"],
    ] as const)
      if (fecha && !esDia(fecha))
        throw new BadRequestException(`${que} no es válida.`);
    const renglones = datos.renglones.map((r, orden) => ({
      orden,
      tipo: r.tipo,
      productId: r.productId ?? null,
      descripcion: r.descripcion.trim(),
      cantidad: r.cantidad,
      precioMinor: BigInt(r.precioMinor),
    }));
    const productos = renglones.flatMap((r) => r.productId ?? []);
    if (new Set(productos).size !== productos.length)
      throw new BadRequestException(
        "Un mismo producto va en un solo renglón: cambiale la cantidad.",
      );
    for (const r of renglones) {
      if (r.precioMinor * BigInt(r.cantidad) > 2_147_483_647n)
        throw new BadRequestException(`Revisá el precio de ${r.descripcion}.`);
      if (r.productId && !r.precioMinor)
        throw new BadRequestException(
          `${r.descripcion} sale del stock: necesita precio. Si no se cobra, escribilo a mano.`,
        );
    }
    const coberturaMinor = BigInt(datos.coberturaMinor);
    if (coberturaMinor && !datos.obraSocialId)
      throw new BadRequestException("Elegí la obra social que cubre.");
    if (datos.obraSocialId === datos.customerId)
      throw new BadRequestException(
        "La obra social no puede ser el mismo cliente.",
      );
    if (coberturaMinor > totalDelTrabajo(renglones))
      throw new BadRequestException(
        "La obra social no puede cubrir más que el total del trabajo.",
      );
    if (!repartirCobertura(renglones, coberturaMinor))
      throw new BadRequestException(
        "Esa cobertura no se puede repartir justo entre las unidades. Ajustala unos pesos.",
      );
    return {
      renglones,
      campos: {
        tipo: datos.tipo,
        customerId: datos.customerId,
        recetaId: datos.recetaId ?? null,
        prometidoPara: datos.prometidoPara
          ? comoFecha(datos.prometidoPara)
          : null,
        tipoDeCristal: texto(datos.tipoDeCristal),
        material: texto(datos.material),
        tratamientos: datos.tratamientos.map((t) => t.trim()).filter(Boolean),
        medidas: texto(datos.medidas),
        indicaciones: texto(datos.indicaciones),
        notas: texto(datos.notas),
        laboratorioId: datos.laboratorioId ?? null,
        obraSocialId: datos.obraSocialId ?? null,
        afiliado: texto(datos.afiliado),
        autorizacion: texto(datos.autorizacion),
        coberturaMinor,
        reponerEl: datos.reponerEl ? comoFecha(datos.reponerEl) : null,
      },
    };
  }

  /** Que el cliente, la receta, el laboratorio y la obra social existan y sirvan. */
  private async revisar(
    tx: Prisma.TransactionClient,
    organizationId: string,
    campos: ReturnType<TrabajosService["datos"]>["campos"],
    antes?: {
      customerId: string;
      recetaId: string | null;
      laboratorioId: string | null;
      obraSocialId: string | null;
    },
  ) {
    const { customerId, recetaId, laboratorioId, obraSocialId } = campos;
    // Lo que ya tenía sigue valiendo aunque después lo hayan dado de baja.
    const activo = (cambio: boolean) => (cambio ? { active: true } : {});
    if (
      !(await tx.customer.count({
        where: {
          id: customerId,
          organizationId,
          ...activo(customerId !== antes?.customerId),
        },
      }))
    )
      throw new NotFoundException("Cliente no disponible.");
    if (
      obraSocialId &&
      !(await tx.customer.count({
        where: {
          id: obraSocialId,
          organizationId,
          ...activo(obraSocialId !== antes?.obraSocialId),
        },
      }))
    )
      throw new NotFoundException("Esa obra social no está disponible.");
    if (
      laboratorioId &&
      !(await tx.supplier.count({
        where: {
          id: laboratorioId,
          organizationId,
          ...activo(laboratorioId !== antes?.laboratorioId),
        },
      }))
    )
      throw new NotFoundException("Ese laboratorio no está disponible.");
    if (recetaId) {
      await tx.$queryRaw`SELECT id FROM "OpticaReceta" WHERE id=${recetaId}::uuid AND "organizationId"=${organizationId}::uuid FOR SHARE`;
      if (
        !(await tx.opticaReceta.count({
          where: { id: recetaId, organizationId, customerId, anuladaEn: null },
        }))
      )
        throw new BadRequestException(
          "Esa receta no es de este cliente o está anulada.",
        );
    }
  }

  /**
   * Un producto del stock va a su precio de lista. Otro precio pide el mismo
   * permiso que en Ventas: después se cobra al precio que quedó acá.
   */
  private async revisarPrecios(
    tx: Prisma.TransactionClient,
    organizationId: string,
    customerId: string,
    permisos: ReadonlySet<string>,
    renglones: ReturnType<TrabajosService["datos"]>["renglones"],
    antes: readonly { productId: string | null; precioMinor: bigint }[] = [],
  ) {
    const nuevos = renglones.filter(
      (r) =>
        r.productId &&
        !antes.some(
          (a) => a.productId === r.productId && a.precioMinor === r.precioMinor,
        ),
    );
    if (!nuevos.length) return;
    const [productos, cliente, reglas] = await Promise.all([
      tx.product.findMany({
        where: {
          id: { in: nuevos.map((r) => r.productId!) },
          organizationId,
          active: true,
        },
        include: {
          prices: { include: { priceList: true } },
        },
      }),
      tx.customer.findFirst({
        where: { id: customerId, organizationId },
        select: {
          priceListId: true,
          priceList: { select: { active: true, fallbackPriceListId: true } },
        },
      }),
      cargarReglas(tx, organizationId),
    ]);
    for (const r of nuevos) {
      const producto = productos.find((p) => p.id === r.productId);
      if (!producto)
        throw new NotFoundException(`${r.descripcion} ya no está disponible.`);
      const activos = producto.prices.filter((p) => p.priceList.active);
      const general = activos.find(
        (p) => p.priceList.name === "Precio general",
      );
      const deLista = (id?: string | null) =>
        activos.find((p) => p.priceListId === id);
      // Como en Ventas: su lista, la de respaldo de ésa o el Precio general.
      const suyo =
        deLista(cliente?.priceListId) ??
        (cliente?.priceList?.active
          ? deLista(cliente.priceList.fallbackPriceListId)
          : undefined) ??
        general;
      const lista =
        suyo &&
        precioRedondeado(reglas, producto, suyo.amountMinor, {
          general: suyo === general,
        });
      if (lista !== undefined && r.precioMinor === lista) continue;
      if (lista !== undefined && r.precioMinor < lista)
        exigirPermiso(permisos, "SALE_DISCOUNT", "hacer descuentos");
      else
        exigirPermiso(
          permisos,
          "SALE_PRICE_OVERRIDE",
          "cambiar el precio de un producto",
        );
    }
  }

  async crear(actorId: string, organizationId: string, datos: NuevoTrabajoDto) {
    const { nombre, enSucursal, veCostos, permisos } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_MANAGE",
    );
    const { id, branchId } = datos;
    enSucursal(branchId);
    const { campos, renglones } = this.datos(datos);
    return unaSolaVez(
      () =>
        this.prisma.$transaction(async (tx) => {
          await this.revisar(tx, organizationId, campos);
          await this.revisarPrecios(
            tx,
            organizationId,
            campos.customerId,
            permisos,
            renglones,
          );
          // Un número por vez y por sucursal: sin huecos ni repetidos.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`optica-trabajo:${branchId}`}, 0))`;
          const { _max } = await tx.opticaTrabajo.aggregate({
            where: { branchId },
            _max: { numero: true },
          });
          const numero = (_max.numero ?? 0) + 1;
          await tx.opticaTrabajo.create({
            data: {
              ...campos,
              id,
              organizationId,
              branchId,
              numero,
              costoMinor:
                veCostos && datos.costoMinor ? BigInt(datos.costoMinor) : null,
              createdById: actorId,
              createdByName: nombre,
            },
          });
          await tx.opticaTrabajoRenglon.createMany({
            data: renglones.map((r) => ({
              ...r,
              organizationId,
              trabajoId: id,
            })),
          });
          await auditar(
            tx,
            { actorId, organizationId, branchId },
            "OpticaTrabajo",
            id,
            {
              action: "TRABAJO_CREATED",
              after: { numero, ...campos, renglones },
            },
          );
          return { id, numero };
        }),
      () =>
        this.prisma.opticaTrabajo.findFirst({
          where: { id, organizationId, branchId },
          select: { id: true, numero: true },
        }),
    );
  }

  async cambiar(
    actorId: string,
    organizationId: string,
    id: string,
    datos: CambioDeTrabajoDto,
  ) {
    const { enSucursal, veCostos, permisos } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_MANAGE",
    );
    const { campos, renglones } = this.datos(datos);
    return this.prisma.$transaction(async (tx) => {
      const antes = await this.abierto(tx, organizationId, id);
      enSucursal(antes.branchId);
      sinCambios(antes.updatedAt, datos.expectedUpdatedAt);
      const { renglones: deAntes } = antes;
      const mismoCobro =
        antes.customerId === campos.customerId &&
        antes.obraSocialId === campos.obraSocialId &&
        antes.coberturaMinor === campos.coberturaMinor &&
        deAntes.length === renglones.length &&
        deAntes.every((r, i) => {
          const otro = renglones[i]!;
          return (
            r.tipo === otro.tipo &&
            r.productId === otro.productId &&
            r.descripcion === otro.descripcion &&
            r.cantidad === otro.cantidad &&
            r.precioMinor === otro.precioMinor
          );
        });
      if (!mismoCobro && (antes.saleId || antes.coberturaSaleId))
        throw new ConflictException(
          "Ya se cobró: no se puede cambiar el cliente, lo que lleva, los precios ni la cobertura. Primero anulá la venta o hacele la nota de crédito por todo.",
        );
      if (antes.estado === "ENTREGADO" && antes.recetaId !== campos.recetaId)
        throw new ConflictException(
          "Ya se entregó con esa receta: es la que figura en el libro recetario.",
        );
      await this.revisar(tx, organizationId, campos, antes);
      if (!mismoCobro) {
        await this.revisarPrecios(
          tx,
          organizationId,
          campos.customerId,
          permisos,
          renglones,
          deAntes,
        );
        await tx.opticaTrabajoRenglon.deleteMany({ where: { trabajoId: id } });
        await tx.opticaTrabajoRenglon.createMany({
          data: renglones.map((r) => ({
            ...r,
            organizationId,
            trabajoId: id,
          })),
        });
      }
      await tx.opticaTrabajo.update({
        where: { id },
        data: {
          ...campos,
          ...(veCostos && datos.costoMinor !== undefined
            ? {
                costoMinor: datos.costoMinor ? BigInt(datos.costoMinor) : null,
              }
            : {}),
          // Es otra fecha: vuelve a estar pendiente y sin avisar.
          ...(antes.reponerEl?.getTime() !== campos.reponerEl?.getTime()
            ? { reponerAvisadoEn: null, reponerDescartadoEn: null }
            : {}),
        },
      });
      await auditar(
        tx,
        { actorId, organizationId, branchId: antes.branchId },
        "OpticaTrabajo",
        id,
        {
          action: "TRABAJO_UPDATED",
          before: antes,
          after: { ...campos, renglones },
        },
      );
      return { id, numero: antes.numero };
    });
  }

  async pasarA(
    actorId: string,
    organizationId: string,
    id: string,
    { estado, expectedUpdatedAt }: EstadoDeTrabajoDto,
  ) {
    const { enSucursal } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_MANAGE",
    );
    return this.prisma.$transaction(async (tx) => {
      const antes = await this.abierto(tx, organizationId, id);
      enSucursal(antes.branchId);
      if (antes.estado === estado) return { id, numero: antes.numero };
      sinCambios(antes.updatedAt, expectedUpdatedAt);
      await tx.opticaTrabajo.update({
        where: { id },
        data: { estado, ...marcasAlPasar(estado, antes, new Date()) },
      });
      await auditar(
        tx,
        { actorId, organizationId, branchId: antes.branchId },
        "OpticaTrabajo",
        id,
        {
          action: "TRABAJO_STATUS_CHANGED",
          before: { estado: antes.estado },
          after: { estado },
        },
      );
      return { id, numero: antes.numero };
    });
  }

  async anular(
    actorId: string,
    organizationId: string,
    id: string,
    motivo: string,
  ) {
    const { enSucursal } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_MANAGE",
    );
    return this.prisma.$transaction(async (tx) => {
      const antes = await this.abierto(tx, organizationId, id);
      enSucursal(antes.branchId);
      await tx.opticaTrabajo.update({
        where: { id },
        data: {
          estado: "ANULADO",
          anuladoEn: new Date(),
          anuladoById: actorId,
          anuladoMotivo: motivo.trim(),
        },
      });
      await auditar(
        tx,
        { actorId, organizationId, branchId: antes.branchId },
        "OpticaTrabajo",
        id,
        {
          action: "TRABAJO_VOIDED",
          before: { estado: antes.estado },
          after: { motivo: motivo.trim() },
        },
      );
      return { id, numero: antes.numero };
    });
  }

  /** El trabajo bloqueado, si no está anulado. */
  private async abierto(
    tx: Prisma.TransactionClient,
    organizationId: string,
    id: string,
  ) {
    await tx.$queryRaw`SELECT id FROM "OpticaTrabajo" WHERE id=${id}::uuid AND "organizationId"=${organizationId}::uuid FOR UPDATE`;
    const trabajo = await tx.opticaTrabajo.findFirst({
      where: { id, organizationId },
      include: { renglones: { orderBy: { orden: "asc" } } },
    });
    if (!trabajo) throw new NotFoundException("Ese trabajo no está.");
    if (trabajo.estado === "ANULADO")
      throw new ConflictException("Ese trabajo está anulado.");
    return trabajo;
  }
}
