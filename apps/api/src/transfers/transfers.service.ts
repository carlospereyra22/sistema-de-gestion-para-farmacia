import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  EleccionAlRecibir,
  EmpresaDestino,
  EntreEmpresas,
} from "@gestion/contracts";
import { Prisma } from "@prisma/client";
import {
  esLoteInterno,
  loteInternoParaIngreso,
} from "../inventory/lote-interno";
import { AuditService } from "../audit/audit.service";
import { CatalogService } from "../catalog/catalog.service";
import {
  contextoSinConexion,
  guardarOperacionSinConexion,
  operacionYaRegistrada,
  type ContextoSinConexion,
} from "../common/offline/registro-sin-conexion";
import { PrismaService } from "../prisma/prisma.service";
import { permisosDelUsuario } from "../roles/permisos-del-usuario";
import { verificarOperacionDeOtro } from "../sales/operacion-firmada";
import {
  empresasDelDueno,
  mismoCuit,
  nombreDeEmpresa,
} from "./empresas-del-dueno";
import {
  numeroDeLote,
  productosDeOrigen,
  resolverDestinos,
} from "./producto-en-destino";
import {
  devolverAlOrigen,
  entrarDeOtraEmpresa,
  proveedoresDeLoEnviado,
} from "./stock-entre-empresas";
import {
  KIND_TRANSFERENCIA,
  descuentoDeDespacho,
  type OperacionTransferenciaSinConexion,
  type RenglonTransferencia,
} from "./transferencia-sin-conexion";

/** Terminadas que muestra la lista; las en curso van siempre todas. */
export const TERMINADAS_EN_LISTA = 50;

type Alcance = {
  actorId: string;
  organizationId: string;
  branchId: string;
};

type ConRenglones = Prisma.TransferGetPayload<{ include: { items: true } }>;
/** El costo no va en la lista: es BigInt y no pide permiso de ver costos. */
const RENGLONES_SIN_COSTO = {
  items: { omit: { unitCostMinor: true } },
} as const satisfies Prisma.TransferInclude;

/** Una transferencia lleva muchos productos: los 5 s de siempre no alcanzan. */
const CON_VARIOS_PRODUCTOS = { timeout: 30_000 };
const HACE_FALTA_INTERNET =
  "Entre empresas hace falta internet: hacelo de nuevo con conexión.";

@Injectable()
export class TransfersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly catalog: CatalogService,
  ) {}
  /**
   * Las que están en curso (preparadas o en tránsito), todas, y las últimas
   * terminadas. La lista no crece para siempre: la PC la precarga cada 10
   * minutos (SISTEMA-71).
   */
  async list(actorId: string, organizationId: string, branchId: string) {
    await this.assert(actorId, organizationId);
    const deLaSucursal = {
      OR: [
        {
          organizationId,
          OR: [{ sourceBranchId: branchId }, { destinationBranchId: branchId }],
        },
        // Lo que manda otra empresa se ve desde que sale (SISTEMA-203).
        {
          destinationOrganizationId: organizationId,
          destinationBranchId: branchId,
          dispatchedAt: { not: null },
        },
      ],
    } satisfies Prisma.TransferWhereInput;
    const [enCurso, terminadas] = await Promise.all([
      this.prisma.transfer.findMany({
        where: {
          ...deLaSucursal,
          status: { in: ["DRAFT", "PREPARED", "IN_TRANSIT"] },
        },
        include: RENGLONES_SIN_COSTO,
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.transfer.findMany({
        where: { ...deLaSucursal, status: { in: ["RECEIVED", "CANCELLED"] } },
        include: RENGLONES_SIN_COSTO,
        orderBy: { createdAt: "desc" },
        take: TERMINADAS_EN_LISTA,
      }),
    ]);
    const transferencias = [...enCurso, ...terminadas].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
    // El nombre de cada producto (SISTEMA-180), como en Compras: la pantalla
    // ya no tiene el catálogo entero para buscarlo. Una consulta para todos. Lo
    // que ya entró de otra empresa se ve con el nombre que tiene acá.
    const comoSeVe = (
      t: { organizationId: string },
      item: { productId: string; destinationProductId: string | null },
    ) =>
      t.organizationId === organizationId
        ? item.productId
        : (item.destinationProductId ?? item.productId);
    const ids = [
      ...new Set(
        transferencias.flatMap((t) => t.items.map((i) => comoSeVe(t, i))),
      ),
    ];
    const nombres = new Map(
      ids.length
        ? (
            await this.prisma.$queryRaw<{ id: string; name: string }[]>`
              SELECT id, name FROM "Product" WHERE id = ANY(${ids}::uuid[])`
          ).map((fila) => [fila.id, fila.name])
        : [],
    );
    // Quien despacha tiene que saber de qué lote sacar la mercadería.
    const lotes = new Map(
      ids.length
        ? (
            await this.prisma.productLot.findMany({
              where: {
                id: {
                  in: transferencias.flatMap((t) =>
                    t.items.map((i) => i.lotId),
                  ),
                },
              },
              select: { id: true, number: true },
            })
          ).map((lote) => [lote.id, lote.number])
        : [],
    );
    const entreEmpresas = await this.entreEmpresas(transferencias);
    return transferencias.map((t) => ({
      ...t,
      entreEmpresas: entreEmpresas.get(t.id) ?? null,
      items: t.items.map((item) => ({
        ...item,
        productName: nombres.get(comoSeVe(t, item)) ?? null,
        lotNumber: lotes.get(item.lotId),
      })),
    }));
  }
  /** De qué empresa sale y a cuál va cada una de las que cruzan de empresa. */
  async entreEmpresas(
    transferencias: readonly {
      id: string;
      organizationId: string;
      destinationOrganizationId: string | null;
      sourceBranchId: string;
      destinationBranchId: string;
    }[],
  ): Promise<Map<string, EntreEmpresas>> {
    const cruzan = transferencias.filter((t) => t.destinationOrganizationId);
    if (!cruzan.length) return new Map();
    const [empresas, sucursales] = await Promise.all([
      this.prisma.organization.findMany({
        where: {
          id: {
            in: [
              ...new Set(
                cruzan.flatMap((t) => [
                  t.organizationId,
                  t.destinationOrganizationId!,
                ]),
              ),
            ],
          },
        },
        select: {
          id: true,
          name: true,
          ticketHeader: true,
          fiscalProfile: true,
        },
      }),
      this.prisma.branch.findMany({
        where: {
          id: {
            in: [
              ...new Set(
                cruzan.flatMap((t) => [
                  t.sourceBranchId,
                  t.destinationBranchId,
                ]),
              ),
            ],
          },
        },
        select: { id: true, name: true },
      }),
    ]);
    const empresa = new Map(empresas.map((e) => [e.id, e]));
    const sucursal = new Map(sucursales.map((s) => [s.id, s.name]));
    const punta = (empresaId: string, branchId: string) => ({
      empresaId,
      empresa: nombreDeEmpresa(empresa.get(empresaId)!),
      sucursal: sucursal.get(branchId) ?? "",
    });
    return new Map(
      cruzan.map((t) => [
        t.id,
        {
          origen: punta(t.organizationId, t.sourceBranchId),
          destino: punta(t.destinationOrganizationId!, t.destinationBranchId),
          mismoCuit: mismoCuit(
            empresa.get(t.organizationId)!.fiscalProfile,
            empresa.get(t.destinationOrganizationId!)!.fiscalProfile,
          ),
        },
      ]),
    );
  }
  async create(
    actorId: string,
    organizationId: string,
    sourceBranchId: string,
    input: {
      destinationBranchId: string;
      items: RenglonTransferencia[];
      clientOperationId?: string;
      confirmaReceta?: boolean;
    },
  ) {
    await this.assert(actorId, organizationId);
    return this.prisma.$transaction(
      (tx) =>
        this.prepararEnTx(
          tx,
          { actorId, organizationId, branchId: sourceBranchId },
          input,
        ),
      CON_VARIOS_PRODUCTOS,
    );
  }
  async dispatch(
    actorId: string,
    organizationId: string,
    sourceBranchId: string,
    id: string,
    comprobante?: string,
  ) {
    await this.assert(actorId, organizationId);
    return this.prisma.$transaction(async (tx) => {
      const transfer = await this.bloquear(tx, organizationId, id);
      if (
        !transfer ||
        transfer.sourceBranchId !== sourceBranchId ||
        transfer.status !== "PREPARED"
      )
        throw new NotFoundException(
          "La transferencia preparada no está disponible.",
        );
      // Pudo pasar un tiempo desde que se preparó.
      if (transfer.destinationOrganizationId)
        await this.otraEmpresa(
          tx,
          organizationId,
          transfer.destinationOrganizationId,
        );
      return this.despacharEnTx(
        tx,
        { actorId, organizationId, branchId: sourceBranchId },
        transfer,
        undefined,
        comprobante?.trim() || undefined,
      );
    }, CON_VARIOS_PRODUCTOS);
  }
  /**
   * Recibe lo que está en camino. Si viene de otra empresa (SISTEMA-203) hay que
   * decir a qué producto de acá entra cada uno.
   */
  async receive(
    actorId: string,
    organizationId: string,
    destinationBranchId: string,
    id: string,
    elecciones?: readonly EleccionAlRecibir[],
  ) {
    await this.assert(actorId, organizationId);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const transfer = await this.bloquear(tx, organizationId, id);
        const alcance = {
          actorId,
          organizationId,
          branchId: destinationBranchId,
        };
        if (
          !transfer ||
          transfer.destinationBranchId !== destinationBranchId ||
          transfer.status !== "IN_TRANSIT"
        )
          throw new NotFoundException(
            "La transferencia en camino no está disponible.",
          );
        return transfer.destinationOrganizationId
          ? this.recibirDeOtraEnTx(tx, alcance, transfer, elecciones ?? [])
          : this.recibirEnTx(tx, alcance, transfer);
      }, CON_VARIOS_PRODUCTOS);
    } catch (causa) {
      if (
        causa instanceof Prisma.PrismaClientKnownRequestError &&
        causa.code === "P2002"
      )
        throw new ConflictException(
          "Otra persona cargó uno de estos productos al mismo tiempo. Actualizá y volvé a recibir.",
        );
      throw causa;
    }
  }
  /**
   * Cancela una que no se recibió (SISTEMA-203): lo que había salido vuelve a su
   * lote. Sólo quien la envía.
   */
  async cancel(
    actorId: string,
    organizationId: string,
    sourceBranchId: string,
    id: string,
    motivo?: string,
  ) {
    await this.assert(actorId, organizationId);
    return this.prisma.$transaction(async (tx) => {
      const transfer = await this.bloquear(tx, organizationId, id);
      if (
        !transfer ||
        transfer.organizationId !== organizationId ||
        transfer.sourceBranchId !== sourceBranchId
      )
        throw new NotFoundException("La transferencia no está disponible.");
      // Un reintento no devuelve el stock otra vez.
      if (transfer.status === "CANCELLED")
        return tx.transfer.findUniqueOrThrow({ where: { id: transfer.id } });
      if (transfer.status === "RECEIVED")
        throw new ConflictException(
          "Ya la recibieron: no se puede cancelar. Actualizá la lista.",
        );
      const cancelReason = motivo?.trim() || null;
      const enCamino = transfer.status === "IN_TRANSIT";
      if (enCamino && (cancelReason?.length ?? 0) < 3)
        throw new BadRequestException(
          "Contá por qué se cancela: la mercadería ya había salido.",
        );
      if (enCamino)
        await devolverAlOrigen(tx, {
          organizationId,
          branchId: sourceBranchId,
          actorId,
          transferId: transfer.id,
        });
      const updated = await tx.transfer.update({
        where: { id: transfer.id },
        data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason },
      });
      const cambio = {
        entityType: "TRANSFER",
        entityId: transfer.id,
        actorId,
        action: "CANCELLED",
        before: { status: transfer.status },
        after: { status: "CANCELLED", motivo: cancelReason },
      };
      await this.audit.recordInTransaction(tx, {
        ...cambio,
        organizationId,
        branchId: sourceBranchId,
      });
      // La otra empresa ya la estaba viendo.
      if (enCamino && transfer.destinationOrganizationId)
        await this.audit.recordInTransaction(tx, {
          ...cambio,
          organizationId: transfer.destinationOrganizationId,
          branchId: transfer.destinationBranchId,
        });
      return updated;
    }, CON_VARIOS_PRODUCTOS);
  }
  /**
   * Transferencia preparada, despachada o recibida sin conexión (SISTEMA-71),
   * que la PC manda al volver. Se registra una sola vez, con su hora real y en
   * una sola transacción con sus avisos.
   */
  async completeOffline(
    actorId: string,
    organizationId: string,
    branchId: string,
    op: OperacionTransferenciaSinConexion,
    reenviadaPor?: string,
  ) {
    await this.assert(actorId, organizationId);
    const contexto = await contextoSinConexion(this.prisma, organizationId, {
      operationId: op.clientOperationId,
      kind: KIND_TRANSFERENCIA[op.tipo],
      occurredAt: op.occurredAt,
      deviceId: op.deviceId,
      negocio: { tipo: op.tipo, cuerpo: op.cuerpo },
      reenviadaPor,
      permitirSoloLectura: op.tipo === "RECIBIR",
    });
    const alcance = { actorId, organizationId, branchId };
    return this.prisma.$transaction(async (tx) => {
      const registrada = await operacionYaRegistrada(
        tx,
        organizationId,
        contexto,
      );
      if (registrada) return registrada;
      const entityId =
        op.tipo === "PREPARAR"
          ? (
              await this.prepararEnTx(
                tx,
                alcance,
                { ...op.cuerpo, clientOperationId: op.clientOperationId },
                contexto,
              )
            ).id
          : await this.avanzarSinConexion(
              tx,
              alcance,
              op.tipo,
              op.cuerpo.transferId,
              contexto,
            );
      return guardarOperacionSinConexion(tx, contexto, {
        organizationId,
        branchId,
        actorId,
        entityId,
      });
    }, CON_VARIOS_PRODUCTOS);
  }
  /** La de otro usuario de esta PC: queda a nombre de quien la hizo. */
  async completeOfflineSigned(
    senderId: string,
    organizationId: string,
    branchId: string,
    firma: {
      actorId: string;
      deviceId: string;
      payload: string;
      signature: string;
    },
    op: OperacionTransferenciaSinConexion,
  ) {
    if (firma.actorId === senderId)
      return this.completeOffline(senderId, organizationId, branchId, op);
    await verificarOperacionDeOtro(this.prisma, {
      ...firma,
      senderId,
      organizationId,
      branchId,
    });
    try {
      await this.assert(firma.actorId, organizationId);
    } catch {
      throw new BadRequestException(
        "Quien hizo la transferencia ya no puede manejar inventario. Revisala a mano.",
      );
    }
    return this.completeOffline(
      firma.actorId,
      organizationId,
      branchId,
      op,
      senderId,
    );
  }
  /**
   * Despacho o recepción sin conexión. Si otra PC ya lo hizo, no se mueve stock
   * otra vez: queda registrada con aviso.
   */
  private async avanzarSinConexion(
    tx: Prisma.TransactionClient,
    alcance: Alcance,
    tipo: "DESPACHAR" | "RECIBIR",
    transferId: string,
    contexto: ContextoSinConexion,
  ) {
    const { organizationId, branchId } = alcance;
    const transfer = await this.bloquear(tx, organizationId, transferId);
    const propia =
      tipo === "DESPACHAR"
        ? transfer?.sourceBranchId === branchId
        : transfer?.destinationBranchId === branchId;
    if (!transfer || !propia)
      throw new NotFoundException(
        "La transferencia no está disponible en esta sucursal.",
      );
    if (transfer.destinationOrganizationId)
      throw new BadRequestException(HACE_FALTA_INTERNET);
    if (tipo === "DESPACHAR") {
      if (transfer.status === "PREPARED") {
        await this.despacharEnTx(tx, alcance, transfer, contexto);
        return transfer.id;
      }
      if (transfer.status === "IN_TRANSIT" || transfer.status === "RECEIVED") {
        contexto.avisos.push({
          kind: "TRANSFERENCIA_YA_DESPACHADA",
          detail: {
            motivo:
              "Otra PC ya había despachado esta transferencia: no se descontó stock otra vez.",
            transferId: transfer.id,
          },
        });
        return transfer.id;
      }
      throw new BadRequestException(
        "La transferencia fue cancelada: no se puede despachar.",
      );
    }
    if (transfer.status === "IN_TRANSIT") {
      await this.recibirEnTx(tx, alcance, transfer, contexto);
      return transfer.id;
    }
    if (transfer.status === "RECEIVED") {
      contexto.avisos.push({
        kind: "TRANSFERENCIA_YA_RECIBIDA",
        detail: {
          motivo:
            "Otra PC ya había recibido esta transferencia: no se sumó stock otra vez.",
          transferId: transfer.id,
        },
      });
      return transfer.id;
    }
    throw new BadRequestException(
      transfer.status === "CANCELLED"
        ? "La transferencia fue cancelada: no se puede recibir."
        : "La transferencia todavía no fue despachada: no se puede recibir.",
    );
  }
  /**
   * Busca la transferencia por id o por su clave y la bloquea para actualizar.
   * También la que manda otra empresa: quien llama mira qué puede hacer con ella.
   */
  private async bloquear(
    tx: Prisma.TransactionClient,
    organizationId: string,
    idOClave: string,
  ) {
    const encontrada = await tx.transfer.findFirst({
      where: {
        OR: [
          {
            organizationId,
            OR: [{ id: idOClave }, { clientOperationId: idOClave }],
          },
          { destinationOrganizationId: organizationId, id: idOClave },
        ],
      },
      select: { id: true },
    });
    if (!encontrada) return null;
    await tx.$queryRaw`SELECT id FROM "Transfer" WHERE id = ${encontrada.id}::uuid FOR UPDATE`;
    return tx.transfer.findUniqueOrThrow({
      where: { id: encontrada.id },
      include: { items: true },
    });
  }
  /**
   * Prepara la transferencia. Preparar no mueve stock: sin conexión se crea
   * aunque el lote ya no alcance, con aviso; el choque real es al despachar.
   */
  private async prepararEnTx(
    tx: Prisma.TransactionClient,
    alcance: Alcance,
    input: {
      destinationBranchId: string;
      items: RenglonTransferencia[];
      clientOperationId?: string;
      confirmaReceta?: boolean;
    },
    contexto?: ContextoSinConexion,
  ) {
    const { actorId, organizationId, branchId: sourceBranchId } = alcance;
    if (input.clientOperationId) {
      const previa = await tx.transfer.findUnique({
        where: {
          organizationId_clientOperationId: {
            organizationId,
            clientOperationId: input.clientOperationId,
          },
        },
      });
      // Ya llegó con conexión (la respuesta se perdió): no se repite.
      if (previa) return previa;
    }
    if (!input.items.length)
      throw new BadRequestException(
        "La transferencia necesita al menos un producto.",
      );
    if (sourceBranchId === input.destinationBranchId)
      throw new BadRequestException(
        "La sucursal de origen y la de destino tienen que ser distintas.",
      );
    const destination = await tx.branch.findFirst({
      where: { id: input.destinationBranchId, active: true },
    });
    if (!destination)
      throw new BadRequestException(
        "La sucursal de destino no está disponible.",
      );
    const empresa =
      destination.organizationId === organizationId
        ? null
        : await this.otraEmpresa(
            tx,
            organizationId,
            destination.organizationId,
          );
    if (empresa && contexto) throw new BadRequestException(HACE_FALTA_INTERNET);
    const lots = [];
    for (const item of input.items) {
      const lot = await tx.productLot.findFirst({
        where: {
          organizationId,
          branchId: sourceBranchId,
          ...(item.lotId
            ? { id: item.lotId }
            : { productId: item.productId, number: item.lotNumber }),
        },
      });
      if (!lot)
        throw new BadRequestException(
          contexto
            ? "Un lote de la transferencia no existe en la sucursal de origen."
            : "Uno de los lotes ya no está en esta sucursal. Actualizá y volvé a elegirlo.",
        );
      if (lot.quantity < item.quantity) {
        if (!contexto)
          throw new BadRequestException(
            await this.noAlcanza(tx, lot, item.quantity),
          );
        contexto.avisos.push({
          kind: "STOCK_FALTANTE",
          detail: {
            motivo:
              "Al preparar la transferencia el lote ya no tenía todo ese stock.",
            nombre: await this.nombreDe(tx, lot.productId),
            lote: lot.number,
            productId: lot.productId,
            lotId: lot.id,
            pedido: item.quantity,
            disponible: lot.quantity,
          },
        });
      }
      lots.push({ lot, quantity: item.quantity });
    }
    if (new Set(lots.map(({ lot }) => lot.id)).size !== lots.length)
      throw new BadRequestException(
        "Cada lote puede aparecer una sola vez en la transferencia.",
      );
    const bajoReceta = empresa
      ? await this.avisoDeReceta(
          tx,
          empresa,
          lots.map(({ lot }) => lot.productId),
          input.confirmaReceta,
        )
      : [];
    const transfer = await tx.transfer.create({
      data: {
        organizationId,
        sourceBranchId,
        destinationBranchId: input.destinationBranchId,
        destinationOrganizationId: empresa?.id,
        status: "PREPARED",
        clientOperationId: input.clientOperationId,
        ...(contexto ? { createdAt: contexto.occurredAt } : {}),
      },
    });
    await tx.transferItem.createMany({
      data: lots.map(({ lot, quantity }) => ({
        transferId: transfer.id,
        lotId: lot.id,
        productId: lot.productId,
        quantity,
      })),
    });
    await this.audit.recordInTransaction(tx, {
      organizationId,
      branchId: sourceBranchId,
      actorId,
      entityType: "TRANSFER",
      entityId: transfer.id,
      action: "PREPARED",
      after: {
        destinationBranchId: input.destinationBranchId,
        items: lots.map(({ lot, quantity }) => ({ lotId: lot.id, quantity })),
        ...(empresa ? { otraEmpresa: empresa.name } : {}),
        // Quién aceptó mandar algo bajo receta a una que no es farmacia.
        ...(bajoReceta.length ? { bajoRecetaAceptado: bajoReceta } : {}),
        ...this.origen(contexto),
      },
    });
    return transfer;
  }
  /** La otra empresa, si es del mismo dueño y ahora puede recibir. */
  private async otraEmpresa(
    tx: Prisma.TransactionClient,
    organizationId: string,
    destinoId: string,
  ): Promise<EmpresaDestino> {
    const [empresa] = await empresasDelDueno(tx, organizationId, destinoId);
    if (!empresa)
      throw new BadRequestException(
        "Sólo se puede transferir a empresas del mismo dueño.",
      );
    if (empresa.motivo)
      throw new BadRequestException(
        `${empresa.name} no puede recibir ahora. ${empresa.motivo}`,
      );
    return empresa;
  }
  /**
   * Lo que va bajo receta a una empresa que no lleva medicamentos: se avisa y
   * decide la persona (SISTEMA-203). Devuelve lo que aceptó.
   */
  private async avisoDeReceta(
    tx: Prisma.TransactionClient,
    empresa: EmpresaDestino,
    productIds: string[],
    aceptado = false,
  ): Promise<string[]> {
    if (empresa.llevaMedicamentos) return [];
    const productos = (
      await tx.product.findMany({
        where: { id: { in: productIds }, prescriptionRequired: true },
        select: { name: true },
        orderBy: { name: "asc" },
      })
    ).map(({ name }) => name);
    if (productos.length && !aceptado)
      throw new ConflictException({
        error: "CONFIRMAR_RECETA",
        message: `${productos.join(", ")}: se ${productos.length > 1 ? "venden" : "vende"} bajo receta y ${empresa.name} no es una farmacia.`,
        details: { empresa: empresa.name, productos },
      });
    return productos;
  }
  /**
   * Descuenta el stock del origen. Con conexión, si no alcanza se rechaza. Sin
   * conexión la mercadería ya salió: el lote queda en cero (nunca negativo) y
   * lo que falta queda como aviso para revisar el origen.
   */
  private async despacharEnTx(
    tx: Prisma.TransactionClient,
    alcance: Alcance,
    transfer: ConRenglones,
    contexto?: ContextoSinConexion,
    comprobante?: string,
  ) {
    const { actorId, organizationId, branchId } = alcance;
    // Siempre en el mismo orden: dos despachos a la vez no se traban.
    const items = [...transfer.items].sort(
      (a, b) =>
        a.productId.localeCompare(b.productId) ||
        a.lotId.localeCompare(b.lotId),
    );
    for (const item of items) {
      await tx.$queryRaw`SELECT id FROM "ProductLot" WHERE id = ${item.lotId}::uuid FOR UPDATE`;
      const lot = await tx.productLot.findUniqueOrThrow({
        where: { id: item.lotId },
      });
      const { descontar, faltan } = descuentoDeDespacho(
        lot.quantity,
        item.quantity,
      );
      if (faltan > 0) {
        if (!contexto)
          throw new BadRequestException(
            await this.noAlcanza(tx, lot, item.quantity),
          );
        contexto.avisos.push({
          kind: "STOCK_FALTANTE",
          detail: {
            motivo:
              "Se despachó sin conexión más de lo que tenía el lote: quedó en cero. Revisá el stock de origen.",
            nombre: await this.nombreDe(tx, item.productId),
            lote: lot.number,
            productId: item.productId,
            lotId: item.lotId,
            enviado: item.quantity,
            faltan,
          },
        });
      }
      // Lo que vale entre empresas queda fijo al salir, aunque después cambie.
      if (transfer.destinationOrganizationId)
        await tx.transferItem.update({
          where: { id: item.id },
          data: { unitCostMinor: lot.unitCostMinor },
        });
      if (descontar > 0) {
        await tx.productLot.update({
          where: { id: item.lotId },
          data: { quantity: { decrement: descontar } },
        });
        await tx.inventoryMovement.create({
          data: {
            organizationId,
            branchId,
            productId: item.productId,
            lotId: item.lotId,
            type: "TRANSFER_OUT",
            quantity: -descontar,
            actorId,
            referenceType: "TRANSFER",
            referenceId: transfer.id,
            ...(contexto ? { occurredAt: contexto.occurredAt } : {}),
          },
        });
      }
    }
    const updated = await tx.transfer.update({
      where: { id: transfer.id },
      data: {
        status: "IN_TRANSIT",
        dispatchedAt: contexto?.occurredAt ?? new Date(),
        comprobante,
      },
    });
    await this.audit.recordInTransaction(tx, {
      organizationId,
      branchId,
      actorId,
      entityType: "TRANSFER",
      entityId: transfer.id,
      action: "DISPATCHED",
      before: { status: "PREPARED" },
      after: {
        status: "IN_TRANSIT",
        ...(comprobante ? { comprobante } : {}),
        ...this.origen(contexto),
      },
    });
    return updated;
  }
  private async recibirEnTx(
    tx: Prisma.TransactionClient,
    alcance: Alcance,
    transfer: ConRenglones,
    contexto?: ContextoSinConexion,
  ) {
    const { actorId, organizationId, branchId: destinationBranchId } = alcance;
    // Por producto, como Compras: en el mismo orden, dos recepciones no se traban.
    const items = [...transfer.items].sort((a, b) =>
      a.productId.localeCompare(b.productId),
    );
    for (const item of items) {
      const sourceLot = await tx.productLot.findUniqueOrThrow({
        where: { id: item.lotId },
      });
      // El stock interno (SISTEMA-183) entra al lote interno de su costo: el
      // mismo número puede tener otro costo en esta sucursal. Uno con lote de
      // antes lo conserva.
      const { number, expiresAt } =
        (esLoteInterno(sourceLot.number)
          ? await loteInternoParaIngreso(tx, {
              organizationId,
              branchId: destinationBranchId,
              productId: item.productId,
              costoMinor: sourceLot.unitCostMinor,
              vence: sourceLot.expiresAt,
            })
          : null) ?? sourceLot;
      const lot = await tx.productLot.upsert({
        where: {
          branchId_productId_number: {
            branchId: destinationBranchId,
            productId: item.productId,
            number,
          },
        },
        create: {
          organizationId,
          branchId: destinationBranchId,
          productId: item.productId,
          number,
          quantity: item.quantity,
          unitCostMinor: sourceLot.unitCostMinor,
          expiresAt,
        },
        update: { quantity: { increment: item.quantity } },
      });
      // El lote conserva su origen: lo transferido es lo más viejo del lote,
      // así que se reparte por proveedor con ese mismo criterio.
      for (const { supplierId, quantity } of await proveedoresDeLoEnviado(
        tx,
        sourceLot,
        item.quantity,
      ))
        await tx.inventoryMovement.create({
          data: {
            organizationId,
            branchId: destinationBranchId,
            productId: item.productId,
            lotId: lot.id,
            type: "TRANSFER_IN",
            quantity,
            supplierId,
            actorId,
            referenceType: "TRANSFER",
            referenceId: transfer.id,
            ...(contexto ? { occurredAt: contexto.occurredAt } : {}),
          },
        });
      await tx.transferItem.update({
        where: { id: item.id },
        data: { receivedQuantity: item.quantity },
      });
    }
    const updated = await tx.transfer.update({
      where: { id: transfer.id },
      data: {
        status: "RECEIVED",
        receivedAt: contexto?.occurredAt ?? new Date(),
      },
    });
    await this.audit.recordInTransaction(tx, {
      organizationId,
      branchId: destinationBranchId,
      actorId,
      entityType: "TRANSFER",
      entityId: transfer.id,
      action: "RECEIVED",
      before: { status: "IN_TRANSIT" },
      after: { status: "RECEIVED", ...this.origen(contexto) },
    });
    return updated;
  }
  /**
   * Recibe lo que manda otra empresa (SISTEMA-203): cada producto entra al que
   * se eligió de acá, con el lote, el vencimiento y el costo con que salió.
   */
  private async recibirDeOtraEnTx(
    tx: Prisma.TransactionClient,
    alcance: Alcance,
    transfer: ConRenglones,
    elecciones: readonly EleccionAlRecibir[],
  ) {
    const { actorId, organizationId, branchId } = alcance;
    const porProducto = new Map(elecciones.map((e) => [e.productId, e]));
    const llegan = new Set(transfer.items.map((i) => i.productId));
    // Una web anterior a SISTEMA-203 no manda nada.
    if (
      porProducto.size !== elecciones.length ||
      porProducto.size !== llegan.size ||
      [...llegan].some((id) => !porProducto.has(id))
    )
      throw new BadRequestException(
        "Viene de otra empresa: actualizá la página y elegí a qué producto entra cada uno.",
      );
    const origenes = await productosDeOrigen(tx, transfer.organizationId, [
      ...llegan,
    ]);
    const destinos = await resolverDestinos(
      tx,
      this.catalog,
      {
        origenId: transfer.organizationId,
        organizationId,
        branchId,
        actorId,
        permisos: await permisosDelUsuario(tx, actorId, organizationId),
      },
      origenes,
      elecciones,
    );
    const items = [...transfer.items].sort(
      (a, b) =>
        destinos.get(a.productId)!.localeCompare(destinos.get(b.productId)!) ||
        a.id.localeCompare(b.id),
    );
    for (const item of items) {
      const lote = await tx.productLot.findUniqueOrThrow({
        where: { id: item.lotId },
      });
      const cargado = porProducto
        .get(item.productId)!
        .lotes?.find((l) => l.itemId === item.id);
      const productId = destinos.get(item.productId)!;
      const destino = await tx.product.findUniqueOrThrow({
        where: { id: productId },
        select: { name: true, sinLote: true },
      });
      const numero = numeroDeLote(lote.number) ?? cargado?.numero.trim();
      if (!numero && !destino.sinLote)
        throw new BadRequestException(
          `Cargá el lote de «${destino.name}»: llegó sin número.`,
        );
      await entrarDeOtraEmpresa(tx, {
        organizationId,
        branchId,
        actorId,
        transferId: transfer.id,
        productId,
        nombre: destino.name,
        numero: numero || lote.number,
        vence:
          lote.expiresAt ??
          (cargado?.vence ? new Date(`${cargado.vence}T00:00:00.000Z`) : null),
        unidades: item.quantity,
        costoMinor: item.unitCostMinor ?? lote.unitCostMinor,
      });
      await tx.transferItem.update({
        where: { id: item.id },
        data: {
          destinationProductId: productId,
          receivedQuantity: item.quantity,
        },
      });
    }
    const updated = await tx.transfer.update({
      where: { id: transfer.id },
      data: { status: "RECEIVED", receivedAt: new Date() },
    });
    const cambio = {
      actorId,
      entityType: "TRANSFER",
      entityId: transfer.id,
      action: "RECEIVED",
      before: { status: "IN_TRANSIT" },
    };
    // En las dos: cada empresa ve sólo su auditoría.
    await this.audit.recordInTransaction(tx, {
      ...cambio,
      organizationId,
      branchId,
      after: { status: "RECEIVED", productos: Object.fromEntries(destinos) },
    });
    await this.audit.recordInTransaction(tx, {
      ...cambio,
      organizationId: transfer.organizationId,
      branchId: transfer.sourceBranchId,
      after: { status: "RECEIVED", porOtraEmpresa: true },
    });
    return updated;
  }
  /** De qué producto falta: una transferencia puede llevar muchos. */
  private async noAlcanza(
    tx: Prisma.TransactionClient,
    lot: { productId: string; number: string; quantity: number },
    pedido: number,
  ) {
    const nombre = await this.nombreDe(tx, lot.productId);
    const lote = esLoteInterno(lot.number) ? "" : `, lote ${lot.number}`;
    return `No hay stock suficiente de ${nombre}${lote}: hay ${lot.quantity} y la transferencia lleva ${pedido}.`;
  }
  private async nombreDe(tx: Prisma.TransactionClient, productId: string) {
    return (
      (
        await tx.product.findUnique({
          where: { id: productId },
          select: { name: true },
        })
      )?.name ?? "Producto"
    );
  }
  private origen(contexto?: ContextoSinConexion) {
    return contexto
      ? {
          origen: "SIN_CONEXION",
          deviceId: contexto.deviceId,
          occurredAt: contexto.occurredAt.toISOString(),
        }
      : {};
  }
  private async assert(actorId: string, organizationId: string) {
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
        role.permissions.some(
          ({ permission }) => permission.code === "INVENTORY_MANAGE",
        ),
      )
    )
      throw new ForbiddenException(
        "No tenés permiso para esta operación. Pedíselo al dueño de la empresa.",
      );
  }
}
