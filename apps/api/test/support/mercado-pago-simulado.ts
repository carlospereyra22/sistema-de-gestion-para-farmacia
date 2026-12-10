import { randomUUID } from "node:crypto";
import {
  MercadoPagoCliente,
  MercadoPagoError,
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

  pagar(orderId: string) {
    const orden = this.ordenes.get(orderId)!;
    orden.status = "processed";
    orden.status_detail = "accredited";
    orden.total_paid_amount = orden.total_amount;
  }
}
