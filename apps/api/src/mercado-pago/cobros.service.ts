import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  Prisma,
  type MercadoPagoCobro,
  type MercadoPagoDevolucion,
} from "@prisma/client";

import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { esVentaConOtrosDatos } from "../sales/operacion-repetida";
import { SalesService, type SaleInput } from "../sales/sales.service";
import { anotarDevolucion, pagoMercadoPago } from "./cobro-en-venta";
import {
  errorParaUsuario,
  MercadoPagoConexionService,
} from "./conexion.service";
import { MercadoPagoDevolucionesService } from "./devoluciones.service";
import { MercadoPagoCliente, MercadoPagoError } from "./mercado-pago-cliente";
import {
  COBRO_ABIERTO,
  disponibleParaDevolver,
  estadoDeOrden,
  importeDeMp,
  MINUTOS_QR,
  motivoDelImporte,
  type EstadoCobro,
  type OrdenMp,
} from "./reglas";

/**
 * Cobros con QR (SISTEMA-136). Cada uno se guarda antes de llamar a Mercado
 * Pago, con su id como clave de idempotencia: si la respuesta se pierde se repite
 * el mismo pedido y nunca se cobra dos veces. Ninguna llamada se hace con una
 * transacción de la base abierta.
 */
@Injectable()
export class MercadoPagoCobrosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly sales: SalesService,
    private readonly conexion: MercadoPagoConexionService,
    private readonly devoluciones: MercadoPagoDevolucionesService,
    private readonly cliente: MercadoPagoCliente,
  ) {}

  async disponibilidad(actor: string, org: string, branch: string) {
    await this.sales.autorizar(actor, org, "SALE_MANAGE");
    const scope = { organizationId: org, branchId: branch };
    const [{ visible, motivo }, cobros, devoluciones] = await Promise.all([
      this.conexion.disponibilidad(org, branch),
      this.prisma.mercadoPagoCobro.count({
        where: { ...scope, saleId: null, estado: "PAGADO" },
      }),
      this.prisma.mercadoPagoDevolucion.count({
        where: { ...scope, estado: { in: ["PENDIENTE", "RECHAZADA"] } },
      }),
    ]);
    return { visible, motivo, pendientes: cobros + devoluciones };
  }

  /** Ensaya la venta, anota el cobro y pide el QR. */
  async crear(
    actor: string,
    org: string,
    branch: string,
    input: { requestId: string; venta: SaleInput },
  ) {
    await this.sales.autorizar(actor, org, "SALE_MANAGE");
    const repetido = await this.prisma.mercadoPagoCobro.findFirst({
      where: {
        organizationId: org,
        branchId: branch,
        requestId: input.requestId,
      },
    });
    if (repetido) return this.presentar(await this.actualizar(repetido));
    const { venta } = input;
    const clientOperationId = venta.clientOperationId;
    const pago = pagoMercadoPago(venta.payments, { ensayo: true });
    if (!clientOperationId || !pago)
      throw new BadRequestException(
        "La venta no tiene un pago con Mercado Pago.",
      );
    const amountMinor = BigInt(pago.amountMinor);
    const importeInvalido = motivoDelImporte(amountMinor);
    if (importeInvalido) throw new BadRequestException(importeInvalido);
    const { visible, motivo, caja, farmacia } =
      await this.conexion.disponibilidad(org, branch);
    if (!visible || !caja || motivo)
      throw new ConflictException(
        motivo ?? "Esta sucursal no tiene activado el cobro con Mercado Pago.",
      );
    // Un QR anterior de la misma venta se cierra antes de mostrar otro.
    const anterior = await this.prisma.mercadoPagoCobro.findFirst({
      where: {
        organizationId: org,
        branchId: branch,
        clientOperationId,
        estado: { in: [...COBRO_ABIERTO, "PAGADO"] },
      },
    });
    if (anterior) {
      const cerrado = await this.cerrar(anterior);
      if (cerrado.estado === "PAGADO") {
        if (!cerrado.saleId && cerrado.amountMinor === amountMinor)
          return this.presentar(cerrado);
        throw new ConflictException({
          error: "MERCADO_PAGO_YA_PAGADO",
          message: cerrado.saleId
            ? "Esta venta ya se cobró con Mercado Pago y está registrada."
            : "El cliente ya pagó esta venta con Mercado Pago por otro importe. Revisalo en «Cobros de Mercado Pago sin venta».",
        });
      }
    }
    await this.sales.ensayar(actor, org, branch, venta);
    let cobro: MercadoPagoCobro;
    try {
      cobro = await this.prisma.mercadoPagoCobro.create({
        data: {
          organizationId: org,
          branchId: branch,
          actorId: actor,
          requestId: input.requestId,
          clientOperationId,
          mpUserId: caja.mpUserId,
          posExternalId: caja.posExternalId,
          amountMinor,
          venta: JSON.parse(JSON.stringify(venta)) as Prisma.InputJsonValue,
          expiresAt: new Date(Date.now() + MINUTOS_QR * 60_000),
        },
      });
    } catch (causa) {
      if (
        causa instanceof Prisma.PrismaClientKnownRequestError &&
        causa.code === "P2002"
      )
        throw new ConflictException(
          "Ya hay un cobro de Mercado Pago en curso para esta venta. Esperá un momento.",
        );
      throw causa;
    }
    return this.presentar(await this.pedirQr(cobro, farmacia));
  }

  async consultar(actor: string, org: string, branch: string, id: string) {
    await this.sales.autorizar(actor, org, "SALE_MANAGE");
    return this.presentar(
      await this.actualizar(await this.buscar(org, branch, id)),
    );
  }

  /** Devuelve el estado real: si el cliente ya pagó, el cobro sigue en pie. */
  async cancelar(actor: string, org: string, branch: string, id: string) {
    await this.sales.autorizar(actor, org, "SALE_MANAGE");
    return this.presentar(
      await this.cerrar(await this.buscar(org, branch, id)),
    );
  }

  /** Plata que entró y todavía no es una venta, y devoluciones sin terminar. */
  async pendientes(actor: string, org: string, branch: string) {
    await this.sales.autorizar(actor, org, "SALE_MANAGE");
    const [cobros, devoluciones] = await Promise.all([
      this.prisma.mercadoPagoCobro.findMany({
        where: {
          organizationId: org,
          branchId: branch,
          saleId: null,
          estado: "PAGADO",
        },
        orderBy: { pagadoAt: "asc" },
        take: 100,
      }),
      this.prisma.mercadoPagoDevolucion.findMany({
        where: {
          organizationId: org,
          branchId: branch,
          estado: { in: ["PENDIENTE", "RECHAZADA"] },
        },
        orderBy: { createdAt: "asc" },
        take: 100,
      }),
    ]);
    const productos = new Set(
      cobros.flatMap((cobro) =>
        this.venta(cobro).items.flatMap(({ productId }) => productId ?? []),
      ),
    );
    const nombres = new Map(
      (
        await this.prisma.product.findMany({
          where: { organizationId: org, id: { in: [...productos] } },
          select: { id: true, name: true },
        })
      ).map(({ id, name }) => [id, name]),
    );
    return {
      cobros: cobros.map((cobro) => ({
        ...this.presentar(cobro),
        productos: this.venta(cobro).items.map((item) => ({
          nombre:
            item.description ?? nombres.get(item.productId ?? "") ?? "Producto",
          cantidad: item.quantity,
        })),
      })),
      devoluciones: devoluciones.map((d) => this.presentarDevolucion(d)),
    };
  }

  /** Registra la venta de un cobro que quedó suelto, tal como se había armado. */
  async registrar(
    actor: string,
    org: string,
    branch: string,
    id: string,
    opciones: { cashSessionId?: string; esSoporte?: boolean } = {},
  ) {
    await this.sales.autorizar(actor, org, "SALE_MANAGE");
    const cobro = await this.actualizar(await this.buscar(org, branch, id));
    if (cobro.estado !== "PAGADO" || cobro.saleId)
      throw new ConflictException(
        cobro.saleId
          ? "La venta de ese cobro ya está registrada."
          : "Ese cobro ya no tiene plata para registrar. Actualizá la lista.",
      );
    const venta = this.venta(cobro);
    if (opciones.esSoporte && venta.fiscalEnvironment === "PRODUCTION")
      throw new ConflictException(
        "Como soporte no se emiten comprobantes en ARCA producción. Pedíselo a la empresa.",
      );
    // La misma operación ya era una venta cobrada de otra forma: este pago sobra.
    const sobra = () =>
      new ConflictException(
        "Esa venta ya se registró con otro medio de pago. Devolvé este cobro.",
      );
    const registrada = await this.sales
      .complete(actor, org, branch, {
        ...venta,
        payments: venta.payments.map(({ method, amountMinor }) => ({
          method,
          amountMinor,
          ...(method !== "ACCOUNT" && opciones.cashSessionId
            ? { cashSessionId: opciones.cashSessionId }
            : {}),
          ...(method === "MERCADO_PAGO"
            ? { mercadoPagoCobroId: cobro.id }
            : {}),
        })),
      })
      .catch((causa: unknown) => {
        throw esVentaConOtrosDatos(causa) ? sobra() : causa;
      });
    if ((await this.leer(cobro.id)).saleId !== registrada.id) throw sobra();
    return registrada;
  }

  /** Devuelve todo un cobro que no llegó a ser venta. */
  async devolver(
    actor: string,
    org: string,
    branch: string,
    id: string,
    motivo: string,
  ) {
    await this.sales.autorizar(actor, org, "SALE_MANAGE");
    const devolucionId = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "MercadoPagoCobro" WHERE id=${id}::uuid AND "organizationId"=${org}::uuid FOR UPDATE`;
      const cobro = await tx.mercadoPagoCobro.findFirst({
        where: { id, organizationId: org, branchId: branch },
      });
      if (!cobro) throw new NotFoundException("No encontramos ese cobro.");
      if (cobro.saleId || cobro.estado !== "PAGADO")
        throw new ConflictException(
          cobro.saleId
            ? "Ese cobro ya es una venta: para devolver la plata, anulala."
            : "Ese cobro ya no tiene plata para devolver. Actualizá la lista.",
        );
      const creada = await anotarDevolucion(tx, {
        organizationId: org,
        branchId: branch,
        actorId: actor,
        cobroId: id,
        motivo,
      });
      // Desde acá ninguna venta puede usarlo.
      await tx.mercadoPagoCobro.update({
        where: { id },
        data: { estado: "DEVUELTO" },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId: org,
        branchId: branch,
        actorId: actor,
        entityType: "MERCADO_PAGO",
        entityId: id,
        action: "COBRO_SIN_VENTA_DEVUELTO",
        after: { motivo, amountMinor: cobro.amountMinor.toString() },
      });
      return creada;
    });
    return this.estadoDevolucion(devolucionId);
  }

  async reintentarDevolucion(
    actor: string,
    org: string,
    branch: string,
    id: string,
  ) {
    await this.sales.autorizar(actor, org, "SALE_MANAGE");
    await this.prisma.$transaction(async (tx) => {
      const { cobroId } = (await tx.mercadoPagoDevolucion.findFirst({
        where: { id, organizationId: org, branchId: branch },
        select: { cobroId: true },
      })) ?? { cobroId: undefined };
      if (!cobroId)
        throw new NotFoundException("No encontramos esa devolución.");
      await tx.$queryRaw`SELECT id FROM "MercadoPagoCobro" WHERE id=${cobroId}::uuid FOR UPDATE`;
      const cobro = await tx.mercadoPagoCobro.findUniqueOrThrow({
        where: { id: cobroId },
        include: { devoluciones: true },
      });
      const devolucion = cobro.devoluciones.find((d) => d.id === id)!;
      // Una pendiente sigue su propia espera: ya puede haber un intento en curso.
      if (devolucion.estado !== "RECHAZADA") return;
      // La rechazada liberó su importe: otra pudo haberlo usado mientras tanto.
      if (
        disponibleParaDevolver(cobro.amountMinor, cobro.devoluciones) <
        devolucion.amountMinor
      )
        throw new ConflictException(
          "Ese importe ya se devolvió con otra operación.",
        );
      await tx.mercadoPagoDevolucion.update({
        where: { id },
        data: { estado: "PENDIENTE", proximoIntentoAt: new Date() },
      });
    });
    return this.estadoDevolucion(id);
  }

  /** Aviso firmado de Mercado Pago: sólo dice cuál mirar; el estado se consulta. */
  async avisar(orderId: string) {
    const cobro = await this.prisma.mercadoPagoCobro.findUnique({
      where: { orderId },
    });
    if (cobro) await this.actualizar(cobro);
  }

  /** Cobros abiertos que ninguna pantalla está mirando. Corre en el worker. */
  async conciliar(ahora = new Date()): Promise<number> {
    const abiertos = await this.prisma.mercadoPagoCobro.findMany({
      where: {
        estado: { in: COBRO_ABIERTO },
        updatedAt: { lt: new Date(ahora.getTime() - 60_000) },
      },
      orderBy: { updatedAt: "asc" },
      take: 50,
    });
    for (const cobro of abiertos) {
      // Pasa al final de la fila aunque falle: uno trabado no tapa al resto.
      await this.prisma.mercadoPagoCobro.updateMany({
        where: { id: cobro.id, estado: cobro.estado },
        data: { updatedAt: ahora },
      });
      await this.actualizar(cobro).catch(() => undefined);
    }
    return abiertos.length;
  }

  private async buscar(org: string, branch: string, id: string) {
    const cobro = await this.prisma.mercadoPagoCobro.findFirst({
      where: { id, organizationId: org, branchId: branch },
    });
    if (!cobro) throw new NotFoundException("No encontramos ese cobro.");
    return cobro;
  }

  private venta(cobro: MercadoPagoCobro) {
    return cobro.venta as unknown as SaleInput;
  }

  private leer(id: string) {
    return this.prisma.mercadoPagoCobro.findUniqueOrThrow({ where: { id } });
  }

  private async estadoDevolucion(id: string) {
    await this.devoluciones.procesarSinFallar(id);
    return this.presentarDevolucion(
      await this.prisma.mercadoPagoDevolucion.findUniqueOrThrow({
        where: { id },
      }),
    );
  }

  /** Cambia el estado sólo si nadie lo cambió antes. */
  private async pasar(
    cobro: MercadoPagoCobro,
    estado: EstadoCobro,
    datos: Prisma.MercadoPagoCobroUpdateManyMutationInput = {},
  ) {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.mercadoPagoCobro.updateMany({
        where: { id: cobro.id, estado: cobro.estado, saleId: null },
        data: { ...datos, estado },
      });
      if (count && estado !== "PENDIENTE")
        await this.audit.recordInTransaction(tx, {
          organizationId: cobro.organizationId,
          branchId: cobro.branchId,
          actorId: cobro.actorId,
          entityType: "MERCADO_PAGO",
          entityId: cobro.id,
          action: `COBRO_${estado}`,
          after: {
            orderId: cobro.orderId ?? null,
            amountMinor: cobro.amountMinor.toString(),
            clientOperationId: cobro.clientOperationId,
          },
        });
    });
    return this.leer(cobro.id);
  }

  private async pedirQr(cobro: MercadoPagoCobro, farmacia?: string) {
    if (cobro.expiresAt <= new Date())
      // Nunca se llegó a mostrar el QR, así que nadie lo pudo pagar.
      return this.pasar(cobro, "VENCIDO");
    const nombre =
      farmacia ??
      (await this.conexion.disponibilidad(cobro.organizationId, cobro.branchId))
        .farmacia;
    let orden: OrdenMp;
    try {
      orden = await this.conexion.conCuenta(cobro.organizationId, (token) =>
        this.cliente.crearOrdenQr(token, {
          id: cobro.id,
          amountMinor: cobro.amountMinor,
          posExternalId: cobro.posExternalId,
          descripcion: `Compra en ${nombre}`,
        }),
      );
    } catch (causa) {
      // Sin respuesta queda CREANDO: la próxima consulta repite el mismo pedido.
      if (causa instanceof MercadoPagoError && causa.incierto)
        return this.leer(cobro.id);
      await this.pasar(cobro, "RECHAZADO", {
        detalle: causa instanceof Error ? causa.message.slice(0, 300) : null,
      });
      throw errorParaUsuario(causa);
    }
    const guardado = await this.pasar(cobro, "PENDIENTE", {
      orderId: orden.id,
      paymentId: orden.transactions?.payments?.[0]?.id,
      qrData: orden.type_response?.qr_data,
    });
    // La cancelaron mientras se pedía. Su QR nunca se mostró; se cierra igual y,
    // si esto falla, vence sola a los minutos.
    if (guardado.estado === "CANCELADO")
      await this.conexion
        .conCuenta(cobro.organizationId, (token) =>
          this.cliente.cancelarOrden(token, orden.id, `${cobro.id}-cancelar`),
        )
        .catch(() => undefined);
    return guardado;
  }

  /** Trae el estado real de Mercado Pago. Sin respuesta, deja el que había. */
  private async actualizar(cobro: MercadoPagoCobro): Promise<MercadoPagoCobro> {
    if (cobro.saleId) return cobro;
    if (cobro.estado === "CREANDO") return this.pedirQr(cobro);
    if (!cobro.orderId || !["PENDIENTE", "PAGADO"].includes(cobro.estado))
      return cobro;
    const orderId = cobro.orderId;
    let orden: OrdenMp;
    try {
      orden = await this.conexion.conCuenta(cobro.organizationId, (token) =>
        this.cliente.orden(token, orderId),
      );
    } catch (causa) {
      if (causa instanceof MercadoPagoError && causa.incierto) return cobro;
      throw errorParaUsuario(causa);
    }
    return this.aplicar(cobro, orden);
  }

  private async aplicar(cobro: MercadoPagoCobro, orden: OrdenMp) {
    const estado = estadoDeOrden(orden);
    if (estado === cobro.estado) return cobro;
    const pago = orden.transactions?.payments?.[0];
    if (estado !== "PAGADO")
      return this.pasar(cobro, estado, {
        detalle: orden.status_detail?.slice(0, 300),
      });
    if (
      orden.external_reference !== cobro.id ||
      importeDeMp(orden.total_paid_amount ?? orden.total_amount) !==
        cobro.amountMinor
    )
      throw new ConflictException(
        "El pago que informa Mercado Pago no coincide con este cobro. Revisalo en tu cuenta de Mercado Pago.",
      );
    return this.pasar(cobro, "PAGADO", {
      pagadoAt: new Date(),
      paymentId: pago?.id ?? cobro.paymentId,
      medio: pago?.payment_method?.type?.slice(0, 40),
    });
  }

  /** Cancela el QR. Si en ese instante se pagó, gana el pago. */
  private async cerrar(cobro: MercadoPagoCobro): Promise<MercadoPagoCobro> {
    if (cobro.estado === "CREANDO") {
      const cancelado = await this.pasar(cobro, "CANCELADO");
      return cancelado.estado === "PENDIENTE"
        ? this.cerrar(cancelado)
        : cancelado;
    }
    if (cobro.estado !== "PENDIENTE" || !cobro.orderId) return cobro;
    const orderId = cobro.orderId;
    let orden: OrdenMp;
    try {
      orden = await this.conexion.conCuenta(cobro.organizationId, (token) =>
        this.cliente.cancelarOrden(token, orderId, `${cobro.id}-cancelar`),
      );
    } catch (causa) {
      // 409: ya no está abierta (se pagó, venció o ya estaba cancelada).
      if (causa instanceof MercadoPagoError && causa.status === 409)
        return this.actualizar(cobro);
      throw errorParaUsuario(causa);
    }
    return this.aplicar(cobro, orden);
  }

  private presentar(cobro: MercadoPagoCobro) {
    return {
      id: cobro.id,
      estado: cobro.estado as EstadoCobro,
      amountMinor: cobro.amountMinor.toString(),
      totalMinor: this.venta(cobro)
        .payments.reduce((suma, p) => suma + BigInt(p.amountMinor), 0n)
        .toString(),
      clientOperationId: cobro.clientOperationId,
      qrData: cobro.estado === "PENDIENTE" ? cobro.qrData : null,
      detalle: cobro.detalle,
      saleId: cobro.saleId,
      venceAt: cobro.expiresAt.toISOString(),
      pagadoAt: cobro.pagadoAt?.toISOString() ?? null,
    };
  }

  private presentarDevolucion(devolucion: MercadoPagoDevolucion) {
    return {
      id: devolucion.id,
      estado: devolucion.estado,
      amountMinor: devolucion.amountMinor.toString(),
      saleId: devolucion.saleId,
      motivo: devolucion.motivo,
      detalle: devolucion.detalle,
      createdAt: devolucion.createdAt.toISOString(),
    };
  }
}
