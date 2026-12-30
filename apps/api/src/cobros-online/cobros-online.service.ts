import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma, type CatalogPayment } from "@prisma/client";

import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  beneficiosDeLaCompra,
  type Compra,
  type Convenio,
  type TipoDeBeneficio,
  type Canal,
} from "./beneficios";
import { anotarDevolucionOnline } from "./cobro-en-pedido";
import { ProveedorMercadoPago } from "./proveedor-mercado-pago";
import { ProveedorModo } from "./proveedor-modo";
import { MercadoPagoLiquidacionesService } from "../mercado-pago/liquidaciones.service";
import {
  ProveedorError,
  type EstadoDelProveedor,
  type IntentoParaProveedor,
  type ItemDelCobro,
  type PagadorDelCobro,
  type Proveedor,
  type ProveedorDeCobros,
  type Respuesta,
  type TarjetaTokenizada,
} from "./proveedor";
import {
  esFormaOnline,
  HORAS_DE_PAGO_TARDIO,
  INTENTO_ABIERTO,
  INTENTO_VIVO,
  MINUTOS_DEL_INTENTO,
  MINUTOS_ENTRE_REPASOS,
  motivoParaElCliente,
  NOMBRE_DE_PROCESADOR,
  SEGUNDOS_PARA_ABRIR,
  sinInteres,
  TIPO_DE_INTENTO,
  venceElPago,
  type EstadoIntento,
  type EstadoPagoPedido,
  type FormaEnPagina,
  type FormaOnline,
} from "./reglas";

type Tx = Prisma.TransactionClient;

const esperaDeDevolucionMs = (intentos: number) =>
  Math.min(2 ** Math.max(intentos - 1, 0), 60) * 60_000;

/** Un intento abierto que nadie resolvió en un día: lo mira una persona. */
const HORAS_PARA_REVISAR = 24;

const nombreDe = (proveedor: string) =>
  NOMBRE_DE_PROCESADOR[proveedor] ?? "El procesador de pagos";

/** Lo que lee el cliente si el pedido no lleva esa forma de pago. */
const NO_SE_PAGA_ASI: Record<FormaOnline, string> = {
  CARD: "Este pedido no se paga con tarjeta.",
  MERCADO_PAGO: "Este pedido no se paga con Mercado Pago.",
  MODO: "Este pedido no se paga con MODO.",
};

/**
 * Lo que se cobra, calculado en el servidor por el catálogo: el total del
 * pedido menos los puntos y el descuento inmediato confirmado de un convenio.
 */
export type ImporteACobrar = {
  amountMinor: bigint;
  pointsDiscountMinor: bigint;
  benefitDiscountMinor: bigint;
  benefit: Prisma.InputJsonValue | null;
};

/**
 * Control que pide el catálogo antes de abrir un cobro, en la misma
 * transacción (por ejemplo, que haya stock libre). Lanza si no se puede.
 */
export type AlAbrirCobro = (
  tx: Prisma.TransactionClient,
  pedido: { id: string; branchId: string },
) => Promise<void>;

/** Pedido del catálogo, lo que hace falta para cobrarlo. */
type PedidoParaCobrar = {
  id: string;
  organizationId: string;
  branchId: string;
  number: number;
  status: string;
  paymentMethod: string | null;
  paymentStatus: string | null;
  totalMinor: bigint;
  createdAt: Date;
  decidedAt: Date | null;
};

/**
 * Cobros online de los pedidos del catálogo (SISTEMA-179): tarjeta dentro del
 * catálogo, o en la página del proveedor (la billetera de Mercado Pago y, desde
 * SISTEMA-225, MODO). Reglas que no se rompen:
 *
 * - El intento se guarda antes de llamar al proveedor y su id es la clave de
 *   idempotencia: si la respuesta se pierde se consulta o se repite, nunca se
 *   abre otro cobro (índice único de un intento vivo por pedido).
 * - Ninguna llamada al proveedor se hace con una transacción abierta.
 * - Pagado sólo con lo que informa el proveedor (consulta o aviso firmado),
 *   verificando referencia, importe, moneda y cuenta; nunca por la vuelta del
 *   navegador.
 * - La plata de un pedido rechazado, cancelado o vencido vuelve sola, por el
 *   mismo proveedor y la misma cuenta.
 */
@Injectable()
export class CobrosOnlineService {
  private readonly logger = new Logger("CobrosOnline");
  private readonly proveedores: Record<
    Proveedor,
    ProveedorDeCobros | undefined
  >;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    mercadoPago: ProveedorMercadoPago,
    modo: ProveedorModo,
    private readonly liquidaciones: MercadoPagoLiquidacionesService,
  ) {
    // Payway se suma acá cuando estén sus claves de prueba (SISTEMA-225).
    this.proveedores = {
      MERCADO_PAGO: mercadoPago,
      PAYWAY: undefined,
      MODO: modo,
    };
  }

  private proveedor(nombre: string): ProveedorDeCobros {
    const proveedor = this.proveedores[nombre as Proveedor];
    if (!proveedor)
      throw new ServiceUnavailableException(
        "Ese procesador de pagos todavía no está disponible.",
      );
    return proveedor;
  }

  /** Estado de cada proveedor conectable, para la gestión. */
  async estados(organizationId: string): Promise<EstadoDelProveedor[]> {
    return Promise.all(
      Object.values(this.proveedores)
        .filter((p): p is ProveedorDeCobros => Boolean(p))
        .map((p) => p.estado(organizationId)),
    );
  }

  /** Lo que necesita el formulario de tarjeta del catálogo (o null si no se ofrece). */
  async formularioDeTarjeta(organizationId: string, proveedor: string) {
    const config =
      await this.proveedores[proveedor as Proveedor]?.configPublica?.(
        organizationId,
      );
    return config ?? null;
  }

  // ───────────────────────── Pagar desde el catálogo ─────────────────────────

  /** Pedido del cliente que puede pagarse ahora, con la fila bloqueada. */
  private async pedidoParaPagar(
    tx: Tx,
    organizationId: string,
    orderId: string,
    portalUserId: string,
    forma: FormaOnline,
  ): Promise<PedidoParaCobrar> {
    await tx.$queryRaw`SELECT id FROM "CatalogOrder" WHERE id = ${orderId}::uuid FOR UPDATE`;
    const pedido = await tx.catalogOrder.findFirst({
      where: { id: orderId, organizationId, portalUserId },
    });
    if (!pedido) throw new NotFoundException("No encontramos ese pedido.");
    if (pedido.paymentMethod !== forma)
      throw new BadRequestException(NO_SE_PAGA_ASI[forma]);
    if (pedido.status === "CANCELLED" || pedido.status === "REJECTED")
      throw new ConflictException(
        "El pedido está cancelado: ya no se puede pagar.",
      );
    if (pedido.paymentStatus === "ESPERANDO_CONFIRMACION")
      throw new ConflictException(
        "El local tiene que confirmar el pedido antes de que lo pagues. Te avisamos en Mis pedidos.",
      );
    if (pedido.paymentStatus === "VENCIDO")
      throw new ConflictException(
        "Venció el tiempo para pagar este pedido. Hacé uno nuevo.",
      );
    if (
      pedido.paymentStatus !== "ESPERANDO_PAGO" &&
      pedido.paymentStatus !== "PAGADO"
    )
      throw new ConflictException("Este pedido ya no se puede pagar online.");
    return pedido;
  }

  /**
   * Busca el intento vivo del pedido. Si hay uno abierto, primero se le pregunta
   * al proveedor: sólo si terminó sin pagar se puede abrir otro.
   */
  private async intentoVivo(orderId: string): Promise<CatalogPayment | null> {
    const vivo = await this.prisma.catalogPayment.findFirst({
      where: { orderId, status: { in: INTENTO_VIVO } },
    });
    if (!vivo || !INTENTO_ABIERTO.includes(vivo.status as EstadoIntento))
      return vivo;
    const actual = await this.preguntarYCerrar(vivo, new Date()).catch(
      () => vivo,
    );
    return INTENTO_VIVO.includes(actual.status as EstadoIntento)
      ? actual
      : null;
  }

  /**
   * Se empezó a abrir una página de pago y quedó a medias (por ejemplo, se
   * reinició el servidor). El cliente nunca recibió la dirección, así que nadie
   * la puede pagar: se cierra y se abre otra.
   */
  private async cerrarSiQuedoAMedias(vivo: CatalogPayment) {
    if (
      vivo.status !== "CREANDO" ||
      vivo.kind === "TARJETA" ||
      Date.now() - vivo.createdAt.getTime() < SEGUNDOS_PARA_ABRIR * 1000
    )
      return vivo;
    await this.aplicar(vivo, {
      estado: "CANCELADO",
      detalle: `No se pudo abrir el pago con ${nombreDe(vivo.provider)}.`,
      coincide: false,
    });
    return null;
  }

  /**
   * Si el pedido tiene un pago abierto o ya cobrado (SISTEMA-182): antes de
   * cambiar la forma de pago se le pregunta al proveedor cómo terminó.
   */
  async hayCobroEnCurso(orderId: string): Promise<boolean> {
    return (await this.intentoVivo(orderId)) !== null;
  }

  private async abrirIntento(
    organizationId: string,
    orderId: string,
    portalUserId: string,
    forma: FormaOnline,
    proveedorElegido: string,
    importe: ImporteACobrar,
    alAbrir?: AlAbrirCobro,
  ): Promise<{ intento: CatalogPayment; nuevo: boolean }> {
    if (importe.amountMinor <= 0n)
      throw new BadRequestException(
        "Con los descuentos, este pedido no tiene nada para cobrar online. Consultá con el local.",
      );
    const encontrado = await this.intentoVivo(orderId);
    const vivo = encontrado && (await this.cerrarSiQuedoAMedias(encontrado));
    if (vivo) {
      if (vivo.status === "PAGADO" || vivo.status === "REVISAR")
        return { intento: vivo, nuevo: false };
      // Una tarjeta que todavía no tuvo respuesta reusa el mismo intento (y la
      // misma clave): si el proveedor la había recibido, devuelve esa orden.
      // Sólo con el mismo importe: si no, se espera a saber qué pasó.
      if (
        vivo.status === "CREANDO" &&
        vivo.kind === "TARJETA" &&
        forma === "CARD"
      ) {
        if (vivo.amountMinor !== importe.amountMinor)
          throw new ConflictException(
            "Todavía estamos confirmando un pago anterior de este pedido. Esperá un momento y actualizá.",
          );
        return { intento: vivo, nuevo: true };
      }
      return { intento: vivo, nuevo: false };
    }
    const proveedor = this.proveedor(proveedorElegido);
    const estado = await proveedor.estado(organizationId);
    const sabeCobrarAsi =
      forma === "CARD"
        ? estado.capacidades.tarjeta
        : estado.capacidades.paginaPropia;
    if (
      !sabeCobrarAsi ||
      !estado.conectada ||
      !estado.verificada ||
      !estado.habilitada ||
      !estado.cuenta
    )
      throw new ConflictException(
        "El local no puede cobrar online en este momento. Elegí otra forma de pago o consultale.",
      );
    try {
      return await this.prisma.$transaction(async (tx) => {
        const pedido = await this.pedidoParaPagar(
          tx,
          organizationId,
          orderId,
          portalUserId,
          forma,
        );
        if (pedido.paymentStatus === "PAGADO")
          throw new ConflictException("Este pedido ya está pagado.");
        // Lo que pide el catálogo antes de cobrar (stock libre), en esta
        // misma transacción: el intento que se crea abajo ya aparta el stock.
        if (alAbrir) await alAbrir(tx, pedido);
        const ahora = new Date();
        // Lo que se cobra nunca supera el total del pedido.
        if (importe.amountMinor > pedido.totalMinor)
          throw new ConflictException(
            "El importe a cobrar no coincide con el pedido.",
          );
        const vence = venceElPago(pedido);
        if (vence <= ahora)
          throw new ConflictException(
            "Venció el tiempo para pagar este pedido. Hacé uno nuevo.",
          );
        const intento = await tx.catalogPayment.create({
          data: {
            organizationId,
            branchId: pedido.branchId,
            orderId: pedido.id,
            provider: proveedor.nombre,
            providerAccount: estado.cuenta!,
            kind: TIPO_DE_INTENTO[forma],
            amountMinor: importe.amountMinor,
            pointsDiscountMinor: importe.pointsDiscountMinor,
            benefitDiscountMinor: importe.benefitDiscountMinor,
            ...(importe.benefit ? { benefit: importe.benefit } : {}),
            expiresAt: new Date(
              Math.min(
                vence.getTime(),
                ahora.getTime() + MINUTOS_DEL_INTENTO * 60_000,
              ),
            ),
          },
        });
        return { intento, nuevo: true };
      });
    } catch (causa) {
      // Dos pestañas a la vez: el índice único deja uno solo.
      if (
        causa instanceof Prisma.PrismaClientKnownRequestError &&
        causa.code === "P2002"
      )
        throw new ConflictException(
          "Ya hay un pago en curso para este pedido. Esperá un momento y actualizá.",
        );
      throw causa;
    }
  }

  /**
   * Pagar con tarjeta: el formulario seguro del proveedor ya convirtió la
   * tarjeta en un token (el número y el código nunca llegan acá).
   */
  async pagarConTarjeta(
    organizationId: string,
    orderId: string,
    portalUserId: string,
    datos: {
      proveedor: string;
      tarjeta: TarjetaTokenizada;
      email: string;
      descripcion: string;
      pagador?: PagadorDelCobro;
      items?: ItemDelCobro[];
      importe: ImporteACobrar;
      alAbrir?: AlAbrirCobro;
    },
  ) {
    const { intento, nuevo } = await this.abrirIntento(
      organizationId,
      orderId,
      portalUserId,
      "CARD",
      datos.proveedor,
      datos.importe,
      datos.alAbrir,
    );
    if (!nuevo) return this.presentarPorPedido(organizationId, orderId);
    let respuesta: Respuesta;
    try {
      respuesta = await this.proveedor(intento.provider).cobrarTarjeta!(
        this.paraProveedor(intento),
        {
          tarjeta: datos.tarjeta,
          email: datos.email,
          descripcion: datos.descripcion,
          pagador: datos.pagador,
          items: datos.items,
        },
      );
    } catch (causa) {
      const error = causa instanceof ProveedorError ? causa : null;
      // Sin respuesta: queda CREANDO y se consulta. No se abre otro cobro.
      if (!error || error.incierto) {
        this.logger.warn(`Sin respuesta al cobrar el intento ${intento.id}.`);
        return this.presentarPorPedido(organizationId, orderId);
      }
      // El cliente lo lee: en sus palabras, nunca el texto técnico del
      // proveedor (SISTEMA-182). El técnico queda en el registro.
      this.logger.warn(
        `Cobro con tarjeta rechazado (${intento.id}): ${error.message}`,
      );
      await this.aplicar(intento, {
        estado: "RECHAZADO",
        detalle: motivoParaElCliente(error.message),
        coincide: false,
      });
      return this.presentarPorPedido(organizationId, orderId);
    }
    await this.aplicar(intento, respuesta);
    return this.presentarPorPedido(organizationId, orderId);
  }

  /**
   * Pagar en la página del proveedor (la billetera de Mercado Pago o MODO):
   * devuelve la dirección adonde tiene que ir el cliente.
   */
  async pagarEnPagina(
    organizationId: string,
    orderId: string,
    portalUserId: string,
    datos: {
      forma: FormaEnPagina;
      titulo: string;
      vuelta: string;
      importe: ImporteACobrar;
      alAbrir?: AlAbrirCobro;
    },
  ) {
    const { intento, nuevo } = await this.abrirIntento(
      organizationId,
      orderId,
      portalUserId,
      datos.forma,
      // Cada una de estas formas la cobra el proveedor que le da el nombre.
      datos.forma,
      datos.importe,
      datos.alAbrir,
    );
    if (nuevo) {
      const nombre = nombreDe(intento.provider);
      try {
        const respuesta = await this.proveedor(intento.provider)
          .iniciarEnPagina!(
          { ...this.paraProveedor(intento), expiresAt: intento.expiresAt },
          { titulo: datos.titulo, vuelta: datos.vuelta },
        );
        await this.prisma.catalogPayment.updateMany({
          where: { id: intento.id, status: { in: ["CREANDO", "PENDIENTE"] } },
          data: {
            status: "PENDIENTE",
            checkoutUrl: respuesta.checkoutUrl ?? null,
            ...(respuesta.externalOrderId
              ? { externalOrderId: respuesta.externalOrderId }
              : {}),
            ...(respuesta.venceAt ? { expiresAt: respuesta.venceAt } : {}),
          },
        });
      } catch (causa) {
        // Haya respondido o no, el cliente nunca recibió la página: nadie la
        // puede pagar. Se cierra y el próximo intento abre otra.
        const error = causa instanceof ProveedorError ? causa : null;
        const sinRespuesta = !error || error.incierto;
        this.logger.warn(
          `No se abrió la página de pago (${intento.id}): ${error?.message ?? "error interno"}`,
        );
        await this.aplicar(intento, {
          estado: sinRespuesta ? "CANCELADO" : "RECHAZADO",
          detalle: `No pudimos abrir el pago con ${nombre}. Probá de nuevo o elegí otra forma de pago.`,
          coincide: false,
        });
        if (sinRespuesta)
          throw new ServiceUnavailableException(
            `${nombre} no está respondiendo. Esperá un momento y volvé a intentarlo.`,
          );
      }
    }
    return this.presentarPorPedido(organizationId, orderId);
  }

  /** Estado del pago para Mis pedidos: si hay algo abierto, se consulta. */
  async estadoDelPago(
    organizationId: string,
    orderId: string,
    portalUserId: string,
  ) {
    const pedido = await this.prisma.catalogOrder.findFirst({
      where: { id: orderId, organizationId, portalUserId },
      select: { id: true },
    });
    if (!pedido) throw new NotFoundException("No encontramos ese pedido.");
    await this.intentoVivo(orderId);
    return this.presentarPorPedido(organizationId, orderId);
  }

  /** Lo que ve el cliente del cobro de su pedido. */
  async presentarPorPedido(organizationId: string, orderId: string) {
    const pedido = await this.prisma.catalogOrder.findFirstOrThrow({
      where: { id: orderId, organizationId },
      select: {
        id: true,
        paymentStatus: true,
        totalMinor: true,
        createdAt: true,
        decidedAt: true,
        payments: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    const intento = pedido.payments[0];
    return {
      orderId: pedido.id,
      paymentStatus: pedido.paymentStatus as EstadoPagoPedido | null,
      totalMinor: pedido.totalMinor.toString(),
      venceAt:
        pedido.paymentStatus === "ESPERANDO_PAGO"
          ? venceElPago(pedido).toISOString()
          : null,
      intento: intento ? presentarIntento(intento) : null,
    };
  }

  // ───────────────────────── Estado real y transiciones ─────────────────────────

  private paraProveedor(intento: CatalogPayment): IntentoParaProveedor {
    return {
      id: intento.id,
      organizationId: intento.organizationId,
      providerAccount: intento.providerAccount,
      kind: intento.kind,
      amountMinor: intento.amountMinor,
      externalOrderId: intento.externalOrderId,
      externalPaymentId: intento.externalPaymentId,
    };
  }

  /**
   * Trae el estado real del proveedor. Sin respuesta deja el que había, y
   * `contesto` lo dice: no saber no es lo mismo que no haberse pagado.
   */
  private async preguntar(
    intento: CatalogPayment,
  ): Promise<{ intento: CatalogPayment; contesto: boolean }> {
    let respuesta: Respuesta | null;
    try {
      respuesta = await this.proveedor(intento.provider).consultar(
        this.paraProveedor(intento),
      );
    } catch (causa) {
      const incierto = !(causa instanceof ProveedorError) || causa.incierto;
      if (!incierto)
        this.logger.warn(
          `No se pudo consultar el intento ${intento.id}: ${causa.message}`,
        );
      return { intento, contesto: !incierto };
    }
    return {
      intento: respuesta ? await this.aplicar(intento, respuesta) : intento,
      contesto: true,
    };
  }

  /** Lo mismo, sólo para un intento que todavía puede cambiar. */
  async actualizar(intento: CatalogPayment): Promise<CatalogPayment> {
    return ["CREANDO", "PENDIENTE", "VALIDANDO", "PAGADO"].includes(
      intento.status,
    )
      ? (await this.preguntar(intento)).intento
      : intento;
  }

  /**
   * Pregunta por un intento abierto y, si pasó su hora sin pagarse, lo cierra.
   * Si el proveedor no contestó no se cierra: puede estar pagado.
   */
  private async preguntarYCerrar(
    abierto: CatalogPayment,
    ahora: Date,
  ): Promise<CatalogPayment> {
    const { intento, contesto } = await this.preguntar(abierto);
    if (
      !INTENTO_ABIERTO.includes(intento.status as EstadoIntento) ||
      intento.expiresAt > ahora
    )
      return intento;
    // CREANDO vencido: el proveedor no tiene nada (si lo tuviera, la consulta
    // lo habría traído). Una página de pago que nadie pagó, igual.
    if (
      contesto &&
      (intento.status === "CREANDO" ||
        (intento.kind !== "TARJETA" &&
          intento.status === "PENDIENTE" &&
          !intento.externalPaymentId))
    )
      return this.aplicar(intento, { estado: "VENCIDO", coincide: false });
    const viejo =
      ahora.getTime() - intento.createdAt.getTime() >
      HORAS_PARA_REVISAR * 3_600_000;
    return viejo
      ? this.aplicar(intento, {
          estado: "REVISAR",
          detalle:
            "El proveedor no terminó este pago en un día. Revisalo en la cuenta.",
          coincide: false,
        })
      : intento;
  }

  /**
   * Aplica lo que dijo el proveedor, en una transacción: el intento, el estado
   * de pago del pedido y, si el pedido ya no sigue (rechazado, cancelado o
   * vencido) y se pagó, la devolución automática.
   */
  async aplicar(
    intento: CatalogPayment,
    respuesta: Respuesta,
  ): Promise<CatalogPayment> {
    const devolucion = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "CatalogPayment" WHERE id = ${intento.id}::uuid FOR UPDATE`;
      const actual = await tx.catalogPayment.findUniqueOrThrow({
        where: { id: intento.id },
      });
      const datos: Prisma.CatalogPaymentUpdateInput = {
        ...(respuesta.externalOrderId && !actual.externalOrderId
          ? { externalOrderId: respuesta.externalOrderId }
          : {}),
        ...(respuesta.externalPaymentId
          ? { externalPaymentId: respuesta.externalPaymentId }
          : {}),
        ...(respuesta.installments
          ? { installments: respuesta.installments }
          : {}),
        ...(respuesta.cardBrand ? { cardBrand: respuesta.cardBrand } : {}),
        ...(respuesta.cardType ? { cardType: respuesta.cardType } : {}),
        ...(respuesta.issuerName ? { issuerName: respuesta.issuerName } : {}),
        ...(respuesta.checkoutUrl
          ? { checkoutUrl: respuesta.checkoutUrl }
          : {}),
        ...(respuesta.detalle !== undefined
          ? { detail: respuesta.detalle?.slice(0, 300) ?? null }
          : {}),
      };
      const antes = actual.status as EstadoIntento;
      let estado = respuesta.estado ?? antes;
      // Pagado, pero no es lo que se pidió: lo mira una persona.
      if (estado === "PAGADO" && !respuesta.coincide) {
        estado = "REVISAR";
        datos.detail =
          "El pago que informa el proveedor no coincide con este pedido. Revisalo en la cuenta.";
      }
      estado = transicion(antes, estado);
      // Se pagó un intento que ya habíamos cerrado (por ejemplo, la billetera
      // acreditó tarde) y el pedido tiene otro cobro vivo: la plata vuelve.
      if (estado === "PAGADO" && !INTENTO_VIVO.includes(antes)) {
        const otro = await tx.catalogPayment.count({
          where: {
            orderId: actual.orderId,
            id: { not: actual.id },
            status: { in: INTENTO_VIVO },
          },
        });
        if (otro) {
          await tx.catalogPayment.update({
            where: { id: actual.id },
            data: {
              ...datos,
              paidAt: new Date(),
              paidTotalMinor: respuesta.paidTotalMinor ?? actual.amountMinor,
              detail:
                "Se acreditó tarde, con otro pago del pedido en curso: se devuelve.",
            },
          });
          return anotarDevolucionOnline(tx, {
            organizationId: actual.organizationId,
            actorId: null,
            paymentId: actual.id,
            aunqueEsteCerrado: true,
            motivo: "Pago acreditado tarde, con otro pago del mismo pedido.",
          });
        }
      }
      const cambia = estado !== antes;
      if (estado === "PAGADO" && cambia) {
        datos.paidAt = new Date();
        datos.paidTotalMinor = respuesta.paidTotalMinor ?? actual.amountMinor;
        datos.interestFree =
          sinInteres(
            actual.amountMinor,
            respuesta.paidTotalMinor ?? actual.amountMinor,
          ) ?? null;
        datos.challengeUrl = null;
      }
      if (estado === "VALIDANDO")
        datos.challengeUrl = respuesta.challengeUrl ?? actual.challengeUrl;
      else if (estado !== "PAGADO") datos.challengeUrl = null;
      // Un rechazo de la billetera no cambia el estado, pero su motivo sí se guarda.
      const guardado = await tx.catalogPayment.update({
        where: { id: actual.id },
        data: { ...datos, status: estado },
      });
      if (!cambia) return null;
      await this.audit.recordInTransaction(tx, {
        organizationId: actual.organizationId,
        branchId: actual.branchId,
        entityType: "CatalogPayment",
        entityId: actual.id,
        action: `COBRO_ONLINE_${estado}`,
        before: { status: actual.status },
        after: {
          orderId: actual.orderId,
          provider: actual.provider,
          amountMinor: actual.amountMinor.toString(),
          paidTotalMinor: guardado.paidTotalMinor?.toString() ?? null,
          installments: guardado.installments,
        },
      });
      return this.alCambiarElCobro(
        tx,
        guardado,
        actual.status as EstadoIntento,
      );
    });
    if (devolucion) await this.procesarDevolucionSinFallar(devolucion);
    return this.prisma.catalogPayment.findUniqueOrThrow({
      where: { id: intento.id },
    });
  }

  /** El pedido acompaña al cobro. Devuelve el id de una devolución anotada, si la hubo. */
  private async alCambiarElCobro(
    tx: Tx,
    intento: CatalogPayment,
    antes: EstadoIntento,
  ): Promise<string | null> {
    await tx.$queryRaw`SELECT id FROM "CatalogOrder" WHERE id = ${intento.orderId}::uuid FOR UPDATE`;
    const pedido = await tx.catalogOrder.findUniqueOrThrow({
      where: { id: intento.orderId },
    });
    const pasar = (paymentStatus: EstadoPagoPedido) =>
      tx.catalogOrder.update({
        where: { id: pedido.id },
        data: { paymentStatus },
      });
    switch (intento.status as EstadoIntento) {
      case "PAGADO": {
        const sigue =
          pedido.status !== "CANCELLED" &&
          pedido.status !== "REJECTED" &&
          pedido.paymentStatus !== "VENCIDO" &&
          pedido.paymentStatus !== "DEVUELTO";
        if (sigue) {
          await pasar("PAGADO");
          return null;
        }
        // Se pagó cuando el pedido ya no seguía (lo cancelaron o venció mientras
        // el banco validaba): la plata vuelve sola.
        await pasar("DEVUELTO");
        return anotarDevolucionOnline(tx, {
          organizationId: intento.organizationId,
          actorId: null,
          paymentId: intento.id,
          motivo: `Pedido ${pedido.number} ${pedido.status === "CANCELLED" ? "cancelado" : pedido.status === "REJECTED" ? "rechazado" : "vencido"} antes de acreditarse el pago.`,
        });
      }
      case "REVISAR":
        await pasar("REVISAR");
        return null;
      case "DEVUELTO":
        if (antes === "PAGADO") await pasar("DEVUELTO");
        return null;
      default:
        return null;
    }
  }

  // ───────────────────────── Cobro que requiere revisión ─────────────────────────

  /**
   * Lo que sabemos del cobro en revisión de un pedido (SISTEMA-182) y lo que
   * dice hoy el proveedor, para que la persona lo compare con su cuenta antes
   * de resolverlo. Si el proveedor no contesta, `ahora` es null.
   */
  async consultarRevision(organizationId: string, orderId: string) {
    const intento = await this.prisma.catalogPayment.findFirst({
      where: { organizationId, orderId, status: "REVISAR" },
      orderBy: { createdAt: "desc" },
    });
    if (!intento)
      throw new ConflictException(
        "Este pedido no tiene un cobro para revisar.",
      );
    let ahora: {
      estado: EstadoIntento | null;
      pagadoMinor: string | null;
      coincide: boolean;
    } | null = null;
    try {
      const respuesta = await this.proveedor(intento.provider).consultar(
        this.paraProveedor(intento),
      );
      if (respuesta)
        ahora = {
          estado: respuesta.estado,
          pagadoMinor: respuesta.paidTotalMinor?.toString() ?? null,
          coincide: respuesta.coincide,
        };
    } catch {
      // Sin respuesta se resuelve igual con lo que vio la persona en su cuenta.
    }
    return {
      proveedor: intento.provider,
      cuenta: intento.providerAccount,
      amountMinor: intento.amountMinor.toString(),
      pagadoMinor: intento.paidTotalMinor?.toString() ?? null,
      detalle: intento.detail,
      operacion: intento.externalPaymentId ?? intento.externalOrderId,
      ahora,
    };
  }

  /**
   * Una persona revisó en la cuenta del proveedor un cobro que quedó «para
   * revisar» y dice cómo terminó (SISTEMA-182). Sin esto el pedido quedaba
   * trabado para siempre y la cuenta no se podía cambiar.
   * - COBRADO: pasa a pagado por el mismo camino que un pago normal; si el
   *   pedido ya no sigue (cancelado, rechazado, vencido), la plata vuelve sola.
   * - NO_COBRADO: el cobro se cierra. Un pedido que sigue vuelve a esperar el
   *   pago del cliente (si no paga a tiempo, el worker lo cancela).
   * Devuelve el id de la devolución anotada, si hubo; la pide quien llama, con
   * la transacción cerrada.
   */
  async resolverRevision(
    tx: Tx,
    datos: {
      organizationId: string;
      orderId: string;
      actorId: string;
      resultado: "COBRADO" | "NO_COBRADO";
    },
  ): Promise<string | null> {
    const intento = await tx.catalogPayment.findFirst({
      where: {
        organizationId: datos.organizationId,
        orderId: datos.orderId,
        status: "REVISAR",
      },
      orderBy: { createdAt: "desc" },
    });
    if (!intento)
      throw new ConflictException(
        "Este pedido ya no tiene un cobro para revisar. Actualizá la pantalla.",
      );
    await tx.$queryRaw`SELECT id FROM "CatalogPayment" WHERE id = ${intento.id}::uuid FOR UPDATE`;
    const cobrado = datos.resultado === "COBRADO";
    const guardado = await tx.catalogPayment.update({
      where: { id: intento.id },
      data: cobrado
        ? {
            status: "PAGADO",
            paidAt: intento.paidAt ?? new Date(),
            paidTotalMinor: intento.paidTotalMinor ?? intento.amountMinor,
            detail: "Revisado en la cuenta: se cobró.",
          }
        : {
            status: "CANCELADO",
            detail: "Revisado en la cuenta: no se cobró.",
          },
    });
    await this.audit.recordInTransaction(tx, {
      organizationId: intento.organizationId,
      branchId: intento.branchId,
      actorId: datos.actorId,
      entityType: "CatalogPayment",
      entityId: intento.id,
      action: "COBRO_ONLINE_REVISADO",
      before: { status: "REVISAR", detail: intento.detail },
      after: {
        orderId: intento.orderId,
        resultado: datos.resultado,
        status: guardado.status,
        amountMinor: intento.amountMinor.toString(),
        paidTotalMinor: guardado.paidTotalMinor?.toString() ?? null,
      },
    });
    if (cobrado) return this.alCambiarElCobro(tx, guardado, "REVISAR");
    await tx.$queryRaw`SELECT id FROM "CatalogOrder" WHERE id = ${intento.orderId}::uuid FOR UPDATE`;
    const pedido = await tx.catalogOrder.findUniqueOrThrow({
      where: { id: intento.orderId },
    });
    const sigue = pedido.status === "RECEIVED" || pedido.status === "CONFIRMED";
    await tx.catalogOrder.update({
      where: { id: pedido.id },
      data: { paymentStatus: sigue ? "ESPERANDO_PAGO" : "VENCIDO" },
    });
    return null;
  }

  // ───────────────────────── Pedido: confirmar, rechazar, vencer ─────────────────────────

  /**
   * El pedido se rechazó o se canceló (en la transacción de ese cambio). Si
   * estaba pagado, la plata vuelve entera. Si hay un pago abierto, cuando se
   * acredite se devuelve solo (ver alCambiarElCobro).
   */
  async alCerrarPedido(
    tx: Tx,
    pedido: {
      id: string;
      organizationId: string;
      number: number;
      paymentMethod: string | null;
      paymentStatus: string | null;
    },
    actorId: string | null,
    motivo: string,
  ): Promise<string | null> {
    if (!esFormaOnline(pedido.paymentMethod)) return null;
    if (pedido.paymentStatus !== "PAGADO" && pedido.paymentStatus !== "REVISAR")
      return null;
    const pagado = await tx.catalogPayment.findFirst({
      where: {
        orderId: pedido.id,
        status: { in: ["PAGADO", "REVISAR"] },
        saleId: null,
      },
      select: { id: true },
    });
    if (!pagado) return null;
    const id = await anotarDevolucionOnline(tx, {
      organizationId: pedido.organizationId,
      actorId,
      paymentId: pagado.id,
      motivo: `Pedido ${pedido.number}: ${motivo}`.slice(0, 300),
    });
    await tx.catalogOrder.update({
      where: { id: pedido.id },
      data: { paymentStatus: "DEVUELTO" },
    });
    return id;
  }

  /**
   * Vence los pedidos que no se pagaron a tiempo: se cancelan (los puntos y
   * las ofertas con tope dejan de estar apartados). Con un pago abierto se
   * espera a que el proveedor lo cierre. Corre en el worker.
   */
  async vencerPedidos(ahora = new Date()): Promise<number> {
    const candidatos = await this.prisma.catalogOrder.findMany({
      where: {
        paymentStatus: "ESPERANDO_PAGO",
        status: { in: ["RECEIVED", "CONFIRMED"] },
        createdAt: { lt: new Date(ahora.getTime() - 30 * 60_000) },
      },
      select: { id: true, createdAt: true, decidedAt: true },
      take: 100,
    });
    let vencidos = 0;
    for (const candidato of candidatos) {
      if (venceElPago(candidato) > ahora) continue;
      const hecho = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "CatalogOrder" WHERE id = ${candidato.id}::uuid FOR UPDATE`;
        const pedido = await tx.catalogOrder.findUniqueOrThrow({
          where: { id: candidato.id },
        });
        if (
          pedido.paymentStatus !== "ESPERANDO_PAGO" ||
          !["RECEIVED", "CONFIRMED"].includes(pedido.status)
        )
          return false;
        const abierto = await tx.catalogPayment.count({
          where: {
            orderId: pedido.id,
            status: { in: [...INTENTO_ABIERTO, "PAGADO", "REVISAR"] },
          },
        });
        if (abierto) return false;
        await tx.catalogOrder.update({
          where: { id: pedido.id },
          data: { status: "CANCELLED", paymentStatus: "VENCIDO" },
        });
        await tx.auditLog.create({
          data: {
            organizationId: pedido.organizationId,
            branchId: pedido.branchId,
            actorId: null,
            entityType: "CatalogOrder",
            entityId: pedido.id,
            action: "CATALOG_ORDER_CANCELLED",
            before: {
              status: pedido.status,
              paymentStatus: pedido.paymentStatus,
            },
            after: {
              status: "CANCELLED",
              paymentStatus: "VENCIDO",
              motivo: "No se pagó a tiempo.",
            },
          },
        });
        return true;
      });
      if (hecho) vencidos += 1;
    }
    return vencidos;
  }

  /**
   * Intentos abiertos que nadie mira: se consulta su estado. Un intento que
   * pasó su hora y el proveedor no tiene por pagado queda VENCIDO; uno que
   * sigue abierto después de un día pasa a revisión. Corre en el worker.
   */
  async conciliar(ahora = new Date()): Promise<number> {
    const abiertos = await this.prisma.catalogPayment.findMany({
      where: {
        status: { in: INTENTO_ABIERTO },
        updatedAt: { lt: new Date(ahora.getTime() - 60_000) },
      },
      orderBy: { updatedAt: "asc" },
      take: 50,
    });
    for (const intento of abiertos) {
      // Pasa al final de la fila aunque falle: uno trabado no tapa al resto.
      await this.prisma.catalogPayment.updateMany({
        where: { id: intento.id, status: intento.status },
        data: { updatedAt: ahora },
      });
      await this.preguntarYCerrar(intento, ahora).catch(() => intento);
    }
    return abiertos.length;
  }

  /**
   * Pagos que entraron tarde (SISTEMA-225): en la página del proveedor el
   * cliente puede terminar justo cuando se cierra. Los vencidos se vuelven a
   * mirar un rato: si aparece pagado, el pedido lo toma o la plata vuelve sola.
   * Corre en el worker.
   */
  async repasarVencidos(ahora = new Date()): Promise<number> {
    const antesDe = (ms: number) => new Date(ahora.getTime() - ms);
    const vencidos = await this.prisma.catalogPayment.findMany({
      where: {
        status: "VENCIDO",
        kind: { not: "TARJETA" },
        expiresAt: { gt: antesDe(HORAS_DE_PAGO_TARDIO * 3_600_000) },
        updatedAt: { lt: antesDe(MINUTOS_ENTRE_REPASOS * 60_000) },
      },
      orderBy: { updatedAt: "asc" },
      take: 50,
    });
    for (const intento of vencidos) {
      await this.prisma.catalogPayment.updateMany({
        where: { id: intento.id, status: intento.status },
        data: { updatedAt: ahora },
      });
      await this.preguntar(intento).catch(() => null);
    }
    return vencidos.length;
  }

  /**
   * Aviso firmado del proveedor: sólo dice qué consultar. También mira un
   * intento ya cerrado: si al final se pagó, no se puede perder.
   */
  async avisar(referencia: { externalOrderId?: string; intentoId?: string }) {
    const intento = await this.prisma.catalogPayment.findFirst({
      where: referencia.externalOrderId
        ? { externalOrderId: referencia.externalOrderId }
        : { id: referencia.intentoId },
    });
    if (
      intento &&
      intento.status !== "DEVUELTO" &&
      intento.status !== "REVISAR"
    )
      await this.preguntar(intento);
    return Boolean(intento);
  }

  /**
   * Aviso de un pago (billetera): se busca el intento que ya lo conoce o, si
   * todavía no, los intentos de billetera abiertos de esa cuenta. Siempre se
   * consulta al proveedor: el aviso sólo dice dónde mirar.
   */
  async avisarPago(aviso: { paymentId: string; cuenta?: string }) {
    const conocido = await this.prisma.catalogPayment.findFirst({
      where: { externalPaymentId: aviso.paymentId },
    });
    const intentos = conocido
      ? [conocido]
      : aviso.cuenta
        ? await this.prisma.catalogPayment.findMany({
            where: {
              providerAccount: aviso.cuenta,
              kind: "BILLETERA",
              status: { in: ["CREANDO", "PENDIENTE"] },
            },
            take: 20,
          })
        : [];
    for (const intento of intentos) await this.actualizar(intento);
    return intentos.length;
  }

  // ───────────────────────── Devoluciones ─────────────────────────

  async procesarDevolucionSinFallar(id: string) {
    try {
      return await this.procesarDevolucion(id);
    } catch (causa) {
      this.logger.error(
        `No se pudo procesar la devolución online ${id}. La reintenta el worker.`,
        causa instanceof Error ? causa.stack : undefined,
      );
      return null;
    }
  }

  async procesarDevolucion(id: string) {
    const ahora = new Date();
    const actual = await this.prisma.catalogPaymentRefund.findUnique({
      where: { id },
      include: { payment: { include: { refunds: true } } },
    });
    if (!actual || actual.status !== "PENDIENTE") return actual;
    // Reserva el intento: con dos copias de la API y el worker, va uno solo.
    const intentos = actual.attempts + 1;
    const { count } = await this.prisma.catalogPaymentRefund.updateMany({
      where: {
        id,
        status: "PENDIENTE",
        attempts: actual.attempts,
        nextAttemptAt: { lte: ahora },
      },
      data: {
        attempts: intentos,
        nextAttemptAt: new Date(
          ahora.getTime() + esperaDeDevolucionMs(intentos),
        ),
      },
    });
    if (!count) return actual;
    const resultado = await this.proveedor(actual.payment.provider).devolver(
      this.paraProveedor(actual.payment),
      {
        id: actual.id,
        amountMinor: actual.amountMinor,
        intentos: actual.attempts,
        conocidas: actual.payment.refunds.flatMap((r) =>
          r.refundId ? [r.refundId] : [],
        ),
        hechas: actual.payment.refunds
          .filter((r) => r.status === "HECHA")
          .map((r) => r.amountMinor),
      },
    );
    // Mercado Pago devuelve también su comisión: se vuelve a mirar la
    // liquidación del cobro.
    if (
      resultado.estado === "HECHA" &&
      actual.payment.provider === "MERCADO_PAGO"
    )
      await this.liquidaciones.mirarDeNuevo("CATALOGO", actual.paymentId);
    return this.prisma.$transaction(async (tx) => {
      const devolucion = await tx.catalogPaymentRefund.update({
        where: { id },
        data: {
          status: resultado.estado,
          detail: resultado.detalle,
          ...(resultado.estado === "HECHA" && resultado.refundId
            ? { refundId: resultado.refundId }
            : {}),
        },
      });
      if (resultado.estado === "HECHA") {
        // Todo devuelto: el cobro queda DEVUELTO (si no era ya una venta).
        const cobro = await tx.catalogPayment.findUniqueOrThrow({
          where: { id: actual.paymentId },
          include: { refunds: true },
        });
        const hechas = cobro.refunds
          .filter((r) => r.status === "HECHA")
          .reduce((s, r) => s + r.amountMinor, 0n);
        if (hechas >= cobro.amountMinor && cobro.status !== "DEVUELTO")
          await tx.catalogPayment.update({
            where: { id: cobro.id },
            data: { status: "DEVUELTO" },
          });
      }
      if (resultado.estado !== "PENDIENTE")
        await this.audit.recordInTransaction(tx, {
          organizationId: actual.organizationId,
          branchId: actual.payment.branchId,
          actorId: actual.actorId ?? undefined,
          entityType: "CatalogPayment",
          entityId: actual.paymentId,
          action:
            resultado.estado === "HECHA"
              ? "DEVOLUCION_ONLINE_HECHA"
              : "DEVOLUCION_ONLINE_RECHAZADA",
          after: {
            devolucionId: id,
            amountMinor: actual.amountMinor.toString(),
            detalle: resultado.detalle,
          },
        });
      return devolucion;
    });
  }

  async procesarDevolucionesPendientes(ahora = new Date()): Promise<number> {
    const pendientes = await this.prisma.catalogPaymentRefund.findMany({
      where: { status: "PENDIENTE", nextAttemptAt: { lte: ahora } },
      select: { id: true },
      orderBy: { nextAttemptAt: "asc" },
      take: 50,
    });
    for (const { id } of pendientes) await this.procesarDevolucionSinFallar(id);
    return pendientes.length;
  }

  // ───────────────────────── Convenios ─────────────────────────

  /** Convenios activos de la farmacia, listos para evaluar. */
  async conveniosActivos(organizationId: string): Promise<Convenio[]> {
    const filas = await this.prisma.paymentBenefit.findMany({
      where: { organizationId, status: "ACTIVO" },
      orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
    });
    return filas.map(aConvenio);
  }

  /** Beneficios que aplican o podrían aplicar a una compra (nunca cambia el total). */
  async beneficios(organizationId: string, compra: Compra) {
    const { aplican, otros } = beneficiosDeLaCompra(
      await this.conveniosActivos(organizationId),
      compra,
    );
    const texto = (b: (typeof aplican)[number]) => ({
      ...b,
      importeMinor: b.importeMinor.toString(),
      topeMinor: b.topeMinor?.toString() ?? null,
    });
    return {
      aplican: aplican.map(texto),
      otros: otros.map(texto),
      // Lo que se cobra no cambia por un beneficio informado: el reintegro lo
      // acredita el banco y el descuento inmediato se confirma antes del cobro.
      aviso: aplican.some((b) => b.tipo === "REINTEGRO")
        ? "El reintegro lo acredita el banco después de la compra: no baja lo que pagás ahora."
        : null,
    };
  }

  // ───────────────────────── Cuotas ─────────────────────────

  /** «Verificar configuración»: lo que el proveedor tiene activo hoy. */
  async verificarCuotas(organizationId: string, proveedor: string) {
    const elegido = this.proveedor(proveedor);
    if (!elegido.verificarCuotas)
      throw new ConflictException(
        `${nombreDe(proveedor)} no informa las cuotas de la cuenta.`,
      );
    try {
      return await elegido.verificarCuotas(organizationId);
    } catch (causa) {
      if (causa instanceof ProveedorError)
        throw causa.incierto
          ? new ServiceUnavailableException(
              "El procesador no está respondiendo. Probá de nuevo en un momento.",
            )
          : new ConflictException(causa.message);
      throw causa;
    }
  }
}

/** Fila de la base → convenio para evaluar. */
export function aConvenio(fila: {
  id: string;
  entity: string;
  type: string;
  channel: string;
  provider: string | null;
  cardBrand: string | null;
  issuerName: string | null;
  cardType: string | null;
  percentBps: number | null;
  capMinor: bigint | null;
  minPurchaseMinor: bigint | null;
  installments: number | null;
  weekdays: number[];
  validFrom: Date;
  validTo: Date | null;
  branchIds: string[];
  excludedCategoryIds: string[];
  excludedProductIds: string[];
  activation: string | null;
  stackable: boolean;
  priority: number;
  terms: string | null;
  source: string;
  status: string;
  confirmedAt: Date | null;
}): Convenio {
  return {
    ...fila,
    type: fila.type as TipoDeBeneficio,
    channel: fila.channel as Canal,
    validFrom: fila.validFrom.toISOString().slice(0, 10),
    validTo: fila.validTo?.toISOString().slice(0, 10) ?? null,
  };
}

/**
 * A qué estado se puede pasar. De pagado sólo se sale por devolución o
 * contracargo; un intento cerrado sólo se reabre si el proveedor dice que al
 * final se pagó.
 */
export function transicion(
  antes: EstadoIntento,
  informado: EstadoIntento,
): EstadoIntento {
  if (antes === informado) return antes;
  if (antes === "PAGADO")
    return informado === "DEVUELTO" || informado === "REVISAR"
      ? informado
      : antes;
  if (INTENTO_ABIERTO.includes(antes)) return informado;
  if (antes === "DEVUELTO" || antes === "REVISAR") return antes;
  return informado === "PAGADO" || informado === "REVISAR" ? informado : antes;
}

/** Lo que se muestra de un intento (nunca datos de la tarjeta). */
export function presentarIntento(intento: CatalogPayment) {
  return {
    id: intento.id,
    estado: intento.status as EstadoIntento,
    tipo: intento.kind,
    proveedor: intento.provider,
    amountMinor: intento.amountMinor.toString(),
    pagadoMinor: intento.paidTotalMinor?.toString() ?? null,
    cuotas: intento.installments,
    sinInteres: intento.interestFree,
    marca: intento.cardBrand,
    tipoDeTarjeta: intento.cardType,
    detalle: intento.detail,
    validarEn: intento.status === "VALIDANDO" ? intento.challengeUrl : null,
    pagarEn: intento.status === "PENDIENTE" ? intento.checkoutUrl : null,
    pagadoAt: intento.paidAt?.toISOString() ?? null,
  };
}
