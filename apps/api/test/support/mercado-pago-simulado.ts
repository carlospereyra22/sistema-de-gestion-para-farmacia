import { randomUUID } from "node:crypto";
import {
  MercadoPagoCliente,
  MercadoPagoError,
  type PagoMp,
} from "../../src/mercado-pago/mercado-pago-cliente";
import { importeParaMp, type OrdenMp } from "../../src/mercado-pago/reglas";

type Falla = "SIN_RESPUESTA_ANTES" | "SIN_RESPUESTA_DESPUES" | "RECHAZO" | 401;

/**
 * Mercado Pago en memoria (SISTEMA-136), con lo que se comprobó contra el real el
 * 10/12/2026: claves de idempotencia, 409 al cancelar algo que no está abierto y
 * 400 al devolver de más.
 */
export class MercadoPagoSimulado extends MercadoPagoCliente {
  readonly ordenes = new Map<string, OrdenMp>();
  private readonly porClave = new Map<string, OrdenMp>();
  /** Falla de la próxima llamada que escribe. */
  falla: Falla | undefined;
  /** Se ejecuta justo antes de la próxima cancelación: el cliente paga a último momento. */
  antesDeCancelar: (() => void) | undefined;
  creadas = 0;
  devueltas = 0;
  renovaciones = 0;
  override tokens = async () => {
    this.renovaciones += 1;
    return {
      access_token: `acceso-${randomUUID()}`,
      refresh_token: `renovacion-${randomUUID()}`,
      expires_in: 180 * 86_400,
      user_id: "100",
    };
  };
  cuentaActual = "100";
  override cuenta = async () => ({
    id: this.cuentaActual,
    nickname: "FARMACIA",
    tags: ["test_user"],
  });
  override crearLocal = async () => `local-${randomUUID()}`.slice(0, 40);
  override crearCaja = async () => "caja-1";

  private llamar(clave: string, hacer: () => OrdenMp): OrdenMp {
    const falla = this.falla;
    this.falla = undefined;
    const corte = () =>
      new MercadoPagoError(0, "sin_respuesta", "No respondió.", true);
    if (falla === "SIN_RESPUESTA_ANTES") throw corte();
    if (falla === "RECHAZO")
      throw new MercadoPagoError(400, "invalido", "Pedido rechazado.", false);
    if (falla === 401)
      throw new MercadoPagoError(401, "unauthorized", "Token vencido.", false);
    const orden = this.porClave.get(clave) ?? hacer();
    this.porClave.set(clave, orden);
    if (falla === "SIN_RESPUESTA_DESPUES") throw corte();
    return structuredClone(orden);
  }

  override crearOrdenQr: MercadoPagoCliente["crearOrdenQr"] = async (
    _token,
    datos,
  ) =>
    this.llamar(datos.id, () => {
      this.creadas += 1;
      const orden: OrdenMp = {
        id: `ORDSIM${randomUUID().replaceAll("-", "").toUpperCase()}`,
        status: "created",
        external_reference: datos.id,
        total_amount: importeParaMp(datos.amountMinor),
        type_response: { qr_data: `QR-${datos.id}` },
        transactions: { payments: [{ id: `PAY-${datos.id}` }], refunds: [] },
      };
      this.ordenes.set(orden.id, orden);
      return orden;
    });

  override orden = async (_token: string, orderId: string) =>
    structuredClone(this.ordenes.get(orderId)!);

  override cancelarOrden: MercadoPagoCliente["cancelarOrden"] = async (
    _token,
    orderId,
    clave,
  ) => {
    this.antesDeCancelar?.();
    this.antesDeCancelar = undefined;
    const orden = this.ordenes.get(orderId)!;
    if (orden.status !== "created")
      throw new MercadoPagoError(409, "cannot_cancel_order", "No.", false);
    return this.llamar(clave, () => {
      orden.status = "canceled";
      return orden;
    });
  };

  override devolver: MercadoPagoCliente["devolver"] = async (_token, datos) => {
    const orden = this.ordenes.get(datos.orderId)!;
    return this.llamar(datos.id, () => {
      this.devueltas += 1;
      orden.transactions!.refunds!.push({
        id: `REF-${this.devueltas}`,
        amount: importeParaMp(datos.amountMinor),
        status: "processed",
      });
      return orden;
    });
  };

  // ─── Catálogo online (SISTEMA-179), como lo devolvió el real el 20/12/2026 ───

  /** Cómo termina la próxima orden online. */
  resultadoOnline: "APROBADA" | "RECHAZADA" | "VALIDAR" = "APROBADA";
  /** Interés que suma el emisor por cuota (fracción del total), para las cuotas con interés. */
  interesPorCuotas: Record<number, number> = {};
  /** Lo que recibió la API en cada orden online (sin el token). */
  readonly pedidosOnline: {
    id: string;
    amount: string;
    cuotas: number;
    metodo: string;
  }[] = [];
  /** Pagos que encuentra la búsqueda por referencia (billetera o respuesta perdida). */
  readonly pagos = new Map<string, PagoMp[]>();
  preferencias = 0;

  override crearOrdenOnline: MercadoPagoCliente["crearOrdenOnline"] = async (
    _token,
    datos,
  ) =>
    this.llamar(datos.id, () => {
      this.creadas += 1;
      const amount = importeParaMp(datos.amountMinor);
      this.pedidosOnline.push({
        id: datos.id,
        amount,
        cuotas: datos.tarjeta.cuotas,
        metodo: datos.tarjeta.metodo,
      });
      const interes = this.interesPorCuotas[datos.tarjeta.cuotas] ?? 0;
      const pagado =
        datos.amountMinor +
        (datos.amountMinor * BigInt(Math.round(interes * 10_000))) / 10_000n;
      const resultado = this.resultadoOnline;
      const orden: OrdenMp = {
        id: `ORDTST${randomUUID().replaceAll("-", "").toUpperCase()}`,
        status:
          resultado === "APROBADA"
            ? "processed"
            : resultado === "VALIDAR"
              ? "action_required"
              : "failed",
        status_detail:
          resultado === "APROBADA"
            ? "accredited"
            : resultado === "VALIDAR"
              ? "pending_challenge"
              : "failed",
        external_reference: datos.id,
        total_amount: amount,
        total_paid_amount:
          resultado === "APROBADA" ? importeParaMp(pagado) : "0.00",
        currency: "ARS",
        transactions: {
          payments: [
            {
              id: `PAY${randomUUID().slice(0, 8)}`,
              amount,
              ...(resultado === "APROBADA"
                ? { paid_amount: importeParaMp(pagado) }
                : {}),
              status_detail:
                resultado === "RECHAZADA"
                  ? "cc_rejected_insufficient_amount"
                  : undefined,
              payment_method: {
                id: datos.tarjeta.metodo,
                type: datos.tarjeta.tipo,
                installments: datos.tarjeta.cuotas,
                ...(resultado === "VALIDAR"
                  ? {
                      transaction_security: {
                        url: "https://www.mercadopago.com.ar/auth/card/validation/x",
                      },
                    }
                  : {}),
              },
            },
          ],
          refunds: [],
        },
      };
      this.ordenes.set(orden.id, orden);
      return orden;
    });

  /** El cliente terminó la validación del banco y el pago se aprobó. */
  validar(orderId: string) {
    const orden = this.ordenes.get(orderId)!;
    orden.status = "processed";
    orden.status_detail = "accredited";
    orden.total_paid_amount = orden.total_amount;
    orden.transactions!.payments![0]!.paid_amount = orden.total_amount;
  }

  override cuotas: MercadoPagoCliente["cuotas"] = async (_token, consulta) =>
    consulta.metodo === "cabal"
      ? Promise.reject(new MercadoPagoError(400, "invalid", "No.", false))
      : [
          {
            payment_method_id: consulta.metodo,
            payment_type_id: "credit_card",
            payer_costs: [
              {
                installments: 1,
                installment_rate: 0,
                labels: ["CFT_0,00%|TEA_0,00%"],
              },
              {
                installments: 3,
                installment_rate: 0,
                labels: ["CFT_0,00%|TEA_0,00%"],
              },
              {
                installments: 6,
                installment_rate: 15,
                labels: ["CFT_169,00%|TEA_130,00%"],
              },
            ],
          },
        ];

  override crearPreferencia: MercadoPagoCliente["crearPreferencia"] = async (
    _token,
    datos,
  ) => {
    this.preferencias += 1;
    return {
      id: `PREF-${datos.id}`,
      init_point: `https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=${datos.id}`,
    };
  };

  override pagosDe: MercadoPagoCliente["pagosDe"] = async (
    _token,
    referencia,
  ) => {
    const deOrdenes = [...this.ordenes.values()]
      .filter(
        (o) => o.external_reference === referencia && o.status === "processed",
      )
      .map((o): PagoMp => ({
        id: o.transactions!.payments![0]!.id,
        status: "approved",
        external_reference: referencia,
        currency_id: "ARS",
        transaction_amount: Number(o.total_amount),
        collector_id: this.cuentaActual,
        payment_method_id: o.transactions!.payments![0]!.payment_method?.id,
        payment_type_id: o.transactions!.payments![0]!.payment_method?.type,
        installments:
          o.transactions!.payments![0]!.payment_method?.installments,
        transaction_details: { total_paid_amount: Number(o.total_paid_amount) },
      }));
    return [...(this.pagos.get(referencia) ?? []), ...deOrdenes];
  };

  override devolverPago: MercadoPagoCliente["devolverPago"] = async (
    _token,
    datos,
  ) => {
    this.devueltas += 1;
    return { id: `REF-PAGO-${datos.id.slice(0, 6)}`, status: "approved" };
  };

  pagar(orderId: string) {
    const orden = this.ordenes.get(orderId)!;
    orden.status = "processed";
    orden.status_detail = "accredited";
    orden.total_paid_amount = orden.total_amount;
  }
}
