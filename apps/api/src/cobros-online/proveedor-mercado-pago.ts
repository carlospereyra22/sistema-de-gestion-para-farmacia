import { HttpException, Injectable } from "@nestjs/common";

import { MercadoPagoConexionService } from "../mercado-pago/conexion.service";
import {
  MercadoPagoCliente,
  MercadoPagoError,
  type PagoMp,
} from "../mercado-pago/mercado-pago-cliente";
import { importeDeMp, type OrdenMp } from "../mercado-pago/reglas";
import { PrismaService } from "../prisma/prisma.service";
import {
  ProveedorError,
  type ConfigPublica,
  type EstadoDelProveedor,
  type IntentoParaProveedor,
  type ProveedorDeCobros,
  type Respuesta,
  type ResultadoDevolucion,
} from "./proveedor";
import {
  centavosDeNumero,
  datosDeOrdenOnline,
  datosDePago,
  estadoDeOrdenOnline,
  estadoDePago,
  IMPORTE_DE_REFERENCIA,
  MARCAS_PARA_VERIFICAR,
  motivoDeRechazo,
  ordenCoincide,
  pagoCoincide,
  pagoQueManda,
  resumirCuotas,
  type MarcaVerificada,
} from "./reglas";

/**
 * Mercado Pago como proveedor de cobros del catálogo (SISTEMA-179). Usa la
 * misma cuenta que la farmacia conectó para el QR (OAuth), con su clave
 * pública para el formulario de tarjeta (Card Payment Brick) y Orders API
 * `type: online` para cobrar. La billetera va por Checkout Pro. Todo cobro se
 * hace con la cuenta que quedó anotada en el intento: si la farmacia cambió de
 * cuenta, no se cobra ni se devuelve con otra.
 */
@Injectable()
export class ProveedorMercadoPago implements ProveedorDeCobros {
  readonly nombre = "MERCADO_PAGO" as const;

  constructor(
    private readonly prisma: PrismaService,
    private readonly conexion: MercadoPagoConexionService,
    private readonly cliente: MercadoPagoCliente,
  ) {}

  async estado(organizationId: string): Promise<EstadoDelProveedor> {
    const [organizacion, conexion] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { mercadoPagoEnabled: true },
      }),
      this.prisma.mercadoPagoConexion.findUnique({
        where: { organizationId },
        select: {
          estado: true,
          mpUserId: true,
          publicKey: true,
          catalogEnabled: true,
        },
      }),
    ]);
    const conectada = conexion?.estado === "ACTIVA";
    const motivo = !organizacion?.mercadoPagoEnabled
      ? "Mercado Pago no está habilitado para la empresa."
      : !conexion || conexion.estado === "DESCONECTADA"
        ? "Conectá la cuenta de Mercado Pago en Organización → Medios de cobro."
        : conexion.estado === "REVINCULAR"
          ? "Mercado Pago pide volver a conectar la cuenta."
          : !conexion.publicKey
            ? "Volvé a conectar la cuenta de Mercado Pago para que envíe la clave pública."
            : !conexion.catalogEnabled
              ? "Habilitá la cuenta para la tienda en Organización → Medios de cobro."
              : null;
    return {
      proveedor: this.nombre,
      conectada: Boolean(organizacion?.mercadoPagoEnabled && conectada),
      verificada: Boolean(conectada && conexion?.publicKey),
      habilitada: Boolean(conexion?.catalogEnabled),
      cuenta:
        conexion && conexion.estado !== "DESCONECTADA"
          ? conexion.mpUserId
          : null,
      motivo,
      capacidades: {
        tarjeta: true,
        paginaPropia: true,
        validacionDelBanco: true,
        consultaDeCuotas: true,
        devolucionParcial: true,
      },
    };
  }

  async configPublica(organizationId: string): Promise<ConfigPublica | null> {
    const conexion = await this.prisma.mercadoPagoConexion.findUnique({
      where: { organizationId },
      select: { publicKey: true, estado: true, catalogEnabled: true },
    });
    return conexion?.publicKey &&
      conexion.estado === "ACTIVA" &&
      conexion.catalogEnabled
      ? { proveedor: this.nombre, clavePublica: conexion.publicKey }
      : null;
  }

  /** Con la cuenta del intento; si la conexión es de otra cuenta, no se hace nada. */
  private async conLaCuenta<T>(
    intento: Pick<IntentoParaProveedor, "organizationId" | "providerAccount">,
    hacer: (token: string) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.conexion.conCuenta(
        intento.organizationId,
        (token, mpUserId) => {
          if (mpUserId !== intento.providerAccount)
            throw new ProveedorError(
              "El cobro se hizo con otra cuenta de Mercado Pago. Resolvelo desde esa cuenta.",
              false,
            );
          return hacer(token);
        },
      );
    } catch (causa) {
      throw aErrorDeProveedor(causa);
    }
  }

  private respuestaDeOrden(
    intento: IntentoParaProveedor,
    orden: OrdenMp,
  ): Respuesta {
    const estado = estadoDeOrdenOnline(orden);
    const pago = orden.transactions?.payments?.[0];
    return {
      ...datosDeOrdenOnline(orden),
      estado,
      externalOrderId: orden.id,
      detalle:
        estado === "RECHAZADO"
          ? motivoDeRechazo(pago?.status_detail ?? orden.status_detail)
          : estado === "VALIDANDO"
            ? "El banco pide validar la tarjeta."
            : undefined,
      coincide: ordenCoincide(orden, intento),
    };
  }

  private respuestaDePago(
    intento: IntentoParaProveedor,
    pago: PagoMp,
  ): Respuesta {
    const estado = estadoDePago(pago);
    return {
      ...datosDePago(pago),
      estado,
      detalle:
        pago.status === "rejected"
          ? motivoDeRechazo(pago.status_detail)
          : undefined,
      coincide: pagoCoincide(pago, intento),
    };
  }

  async cobrarTarjeta(
    intento: IntentoParaProveedor,
    datos: Parameters<NonNullable<ProveedorDeCobros["cobrarTarjeta"]>>[1],
  ): Promise<Respuesta> {
    const orden = await this.conLaCuenta(intento, (token) =>
      this.cliente.crearOrdenOnline(token, {
        id: intento.id,
        amountMinor: intento.amountMinor,
        descripcion: datos.descripcion,
        email: datos.email,
        tarjeta: datos.tarjeta,
        validar: true,
        pagador: datos.pagador,
        items: datos.items,
      }),
    );
    return this.respuestaDeOrden(intento, orden);
  }

  /** La billetera: Checkout Pro. */
  async iniciarEnPagina(
    intento: IntentoParaProveedor & { expiresAt: Date },
    datos: { titulo: string; vuelta: string },
  ): Promise<Respuesta> {
    const preferencia = await this.conLaCuenta(intento, (token) =>
      this.cliente.crearPreferencia(token, {
        id: intento.id,
        amountMinor: intento.amountMinor,
        titulo: datos.titulo,
        vuelta: datos.vuelta,
        avisos: process.env.MP_AVISOS_URL?.trim() || undefined,
        venceAt: intento.expiresAt,
      }),
    );
    return {
      estado: "PENDIENTE",
      checkoutUrl: preferencia.init_point,
      coincide: false,
    };
  }

  async consultar(intento: IntentoParaProveedor): Promise<Respuesta | null> {
    const externalOrderId = intento.externalOrderId;
    if (externalOrderId) {
      const orden = await this.conLaCuenta(intento, (token) =>
        this.cliente.orden(token, externalOrderId),
      );
      return this.respuestaDeOrden(intento, orden);
    }
    // Billetera, o una orden cuya respuesta se perdió: por la referencia.
    const pago = pagoQueManda(
      await this.conLaCuenta(intento, (token) =>
        this.cliente.pagosDe(token, intento.id),
      ),
    );
    return pago ? this.respuestaDePago(intento, pago) : null;
  }

  async devolver(
    intento: IntentoParaProveedor,
    devolucion: Parameters<ProveedorDeCobros["devolver"]>[1],
  ): Promise<ResultadoDevolucion> {
    const conocidas = new Set(devolucion.conocidas);
    const { externalOrderId, externalPaymentId } = intento;
    if (!externalPaymentId)
      return {
        estado: "RECHAZADA",
        detalle: "El cobro no tiene un pago para devolver.",
      };
    // Orden online (pago PAY…): se devuelve por la orden; si no, por el pago.
    const porOrden = Boolean(
      externalOrderId && externalPaymentId.startsWith("PAY"),
    );
    try {
      return await this.conLaCuenta(
        intento,
        async (token): Promise<ResultadoDevolucion> => {
          if (porOrden) {
            const propia = (orden: OrdenMp) =>
              orden.transactions?.refunds?.find(
                (r) =>
                  !conocidas.has(r.id) &&
                  importeDeMp(r.amount) === devolucion.amountMinor,
              );
            // Un intento anterior pudo haberse hecho sin que llegara la respuesta.
            if (devolucion.intentos > 0) {
              const previa = propia(
                await this.cliente.orden(token, externalOrderId!),
              );
              if (previa)
                return { estado: "HECHA", refundId: previa.id, detalle: null };
            }
            const orden = await this.cliente.devolver(token, {
              id: devolucion.id,
              orderId: externalOrderId!,
              paymentId: externalPaymentId,
              amountMinor: devolucion.amountMinor,
            });
            return {
              estado: "HECHA",
              refundId: propia(orden)?.id,
              detalle: null,
            };
          }
          if (devolucion.intentos > 0) {
            const pago = (await this.cliente.pagosDe(token, intento.id)).find(
              (p) => String(p.id) === externalPaymentId,
            );
            const previa = pago?.refunds?.find(
              (r) =>
                !conocidas.has(String(r.id)) &&
                centavosDeNumero(r.amount) === devolucion.amountMinor,
            );
            if (previa)
              return {
                estado: "HECHA",
                refundId: String(previa.id),
                detalle: null,
              };
          }
          const hecha = await this.cliente.devolverPago(token, {
            id: devolucion.id,
            paymentId: externalPaymentId,
            amountMinor: devolucion.amountMinor,
          });
          return { estado: "HECHA", refundId: String(hecha.id), detalle: null };
        },
      );
    } catch (causa) {
      const error = aErrorDeProveedor(causa);
      return {
        estado: error.incierto ? "PENDIENTE" : "RECHAZADA",
        detalle: error.message.slice(0, 300),
      };
    }
  }

  async verificarCuotas(organizationId: string): Promise<MarcaVerificada[]> {
    const conexion = await this.prisma.mercadoPagoConexion.findUnique({
      where: { organizationId },
      select: { mpUserId: true },
    });
    if (!conexion)
      throw new ProveedorError(
        "Primero conectá la cuenta de Mercado Pago.",
        false,
      );
    const marcas: MarcaVerificada[] = [];
    for (const marca of MARCAS_PARA_VERIFICAR) {
      try {
        const cuotas = await this.conLaCuenta(
          { organizationId, providerAccount: conexion.mpUserId },
          (token) =>
            this.cliente.cuotas(token, {
              metodo: marca,
              amountMinor: IMPORTE_DE_REFERENCIA,
            }),
        );
        if (cuotas.length) marcas.push(resumirCuotas(marca, cuotas));
      } catch (causa) {
        // Una marca que la cuenta no acepta no corta la verificación.
        if (causa instanceof ProveedorError && causa.incierto) throw causa;
      }
    }
    return marcas;
  }
}

/** Errores de Mercado Pago y de la conexión, como fallas del proveedor. */
export function aErrorDeProveedor(causa: unknown): ProveedorError {
  if (causa instanceof ProveedorError) return causa;
  if (causa instanceof MercadoPagoError)
    return new ProveedorError(
      causa.incierto
        ? "Mercado Pago no está respondiendo."
        : `Mercado Pago no aceptó el pedido: ${causa.message}`,
      // Comprobado: devolver mientras el pago todavía se procesa da 409; se reintenta.
      causa.incierto || causa.codigo === "post_processing_operation_pending",
    );
  if (causa instanceof HttpException)
    return new ProveedorError(causa.message, false);
  return new ProveedorError("Error interno con el proveedor de pagos.", true);
}
