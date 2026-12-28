import { Injectable, Logger } from "@nestjs/common";
import {
  importeParaMp,
  itemsDeOrden,
  medioDePagoDeOrden,
  pagadorDeOrden,
  type ItemParaMp,
  type PagadorParaMp,
  MINUTOS_QR,
  type OrdenMp,
} from "./reglas";

const API = "https://api.mercadopago.com";
const ESPERA_MS = 10_000;
const RESPUESTA_MAXIMA = 1_000_000;

/**
 * Falla de Mercado Pago. `incierto` es la diferencia que importa: no sabemos si
 * la operación se hizo, así que se consulta o se repite con la misma clave y
 * nunca se crea otra.
 */
export class MercadoPagoError extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensaje: string,
    readonly incierto: boolean,
  ) {
    super(mensaje);
  }
}

export type TokensMp = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  user_id: number | string;
  /** Clave pública del vendedor, para el formulario de tarjeta (SISTEMA-179). */
  public_key?: string;
};

/** Un plan de cuotas tal como lo cotiza Mercado Pago. */
export type PlanDeCuotasMp = {
  installments: number;
  installment_rate: number;
  installment_amount?: number;
  total_amount?: number;
  /** Ej. "CFT_249,00%|TEA_184,00%". */
  labels?: string[];
};

export type CuotasMp = {
  payment_method_id: string;
  payment_type_id?: string;
  issuer?: { id?: string | number; name?: string };
  payer_costs: PlanDeCuotasMp[];
}[];

/** Un pago según la API de pagos (búsqueda por referencia, billetera). */
export type PagoMp = {
  id: number | string;
  status: string;
  status_detail?: string;
  external_reference?: string;
  currency_id?: string;
  transaction_amount?: number;
  installments?: number;
  payment_method_id?: string;
  payment_type_id?: string;
  issuer_id?: string;
  collector_id?: number | string;
  order?: { id?: string | number; type?: string };
  transaction_details?: {
    total_paid_amount?: number;
    net_received_amount?: number;
    installment_amount?: number;
  };
  refunds?: { id: number | string; amount?: number; status?: string }[];
  /** Liquidación (SISTEMA-179): costos, retenciones y cuándo se libera. */
  date_approved?: string | null;
  transaction_amount_refunded?: number;
  money_release_date?: string | null;
  money_release_status?: string | null;
  fee_details?: { type?: string; amount?: number; fee_payer?: string }[];
  charges_details?: {
    type?: string;
    name?: string;
    amounts?: { original?: number; refunded?: number };
    accounts?: { from?: string; to?: string };
  }[];
};

/** Lo que manda el formulario de tarjeta (sin número ni código: sólo el token). */
export type TarjetaParaMp = {
  token: string;
  metodo: string;
  tipo: string;
  cuotas: number;
};

export type UbicacionMp = {
  calle: string;
  numero: string;
  ciudad: string;
  provincia: string;
  latitud: number;
  longitud: number;
  referencia?: string;
};

/** Únicas llamadas a Mercado Pago. Los tests lo reemplazan por uno simulado. */
@Injectable()
export class MercadoPagoCliente {
  private readonly registro = new Logger("MercadoPago");

  private async pedir<T>(
    metodo: "GET" | "POST" | "PUT",
    ruta: string,
    opciones: {
      token?: string;
      clave?: string;
      cuerpo?: unknown;
      /**
       * Una orden online rechazada vuelve con 402 y la orden en el cuerpo
       * (comprobado el 20/12/2026): es una respuesta, no un error.
       */
      ordenEnError?: boolean;
    } = {},
  ): Promise<T> {
    let respuesta: Response;
    let texto: string;
    try {
      respuesta = await fetch(API + ruta, {
        method: metodo,
        redirect: "error",
        signal: AbortSignal.timeout(ESPERA_MS),
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          ...(opciones.token
            ? { Authorization: `Bearer ${opciones.token}` }
            : {}),
          ...(opciones.clave ? { "X-Idempotency-Key": opciones.clave } : {}),
        },
        ...(opciones.cuerpo === undefined
          ? {}
          : { body: JSON.stringify(opciones.cuerpo) }),
      });
      texto = await respuesta.text();
    } catch {
      throw new MercadoPagoError(
        0,
        "sin_respuesta",
        "Mercado Pago no respondió.",
        true,
      );
    }
    let datos: Record<string, unknown> = {};
    try {
      if (texto.length <= RESPUESTA_MAXIMA)
        datos = JSON.parse(texto) as Record<string, unknown>;
    } catch {
      if (respuesta.ok)
        throw new MercadoPagoError(
          respuesta.status,
          "respuesta_invalida",
          "Mercado Pago respondió algo que no se pudo leer.",
          true,
        );
    }
    if (respuesta.ok) return datos as T;
    if (
      opciones.ordenEnError &&
      typeof datos.id === "string" &&
      typeof datos.status === "string"
    )
      return datos as T;
    const error = (
      datos.errors as
        { code?: string; message?: string; details?: unknown }[] | undefined
    )?.[0];
    const causa = (datos.causes as { description?: string }[] | undefined)?.[0];
    // Qué propiedad o dato rechazó (SISTEMA-182): sin esto sólo quedaba
    // «Properties not supported» y no se sabía cuál. La respuesta no trae
    // datos de la tarjeta.
    const detalles = Array.isArray(error?.details)
      ? error.details.map((d) =>
          typeof d === "string" ? d : JSON.stringify(d),
        )
      : [];
    if (respuesta.status < 500)
      this.registro.warn(
        `Mercado Pago ${respuesta.status} en ${ruta.split("?")[0]}: ${error?.code ?? String(datos.error ?? "error")} ${[error?.message ?? causa?.description ?? datos.message, ...detalles].filter(Boolean).join(" | ")}`.slice(
          0,
          1000,
        ),
      );
    throw new MercadoPagoError(
      respuesta.status,
      error?.code ?? String(datos.error ?? "error"),
      [
        error?.message ??
          causa?.description ??
          String(datos.message ?? "Mercado Pago rechazó el pedido."),
        ...detalles,
      ]
        .join(": ")
        .slice(0, 300),
      respuesta.status >= 500 ||
        respuesta.status === 408 ||
        respuesta.status === 429,
    );
  }

  /** Cambia el código de autorización (o el refresh token) por credenciales. */
  tokens(
    datos:
      | {
          grant_type: "authorization_code";
          code: string;
          redirect_uri: string;
          code_verifier: string;
        }
      | { grant_type: "refresh_token"; refresh_token: string },
    app: { id: string; secreto: string },
  ): Promise<TokensMp> {
    return this.pedir("POST", "/oauth/token", {
      cuerpo: { client_id: app.id, client_secret: app.secreto, ...datos },
    });
  }

  cuenta(token: string): Promise<{
    id: number | string;
    nickname?: string;
    tags?: string[];
  }> {
    return this.pedir("GET", "/users/me", { token });
  }

  async crearLocal(
    token: string,
    mpUserId: string,
    local: { nombre: string; externalId: string; ubicacion: UbicacionMp },
  ): Promise<string> {
    const { ubicacion } = local;
    const creado = await this.pedir<{ id: string | number }>(
      "POST",
      `/users/${encodeURIComponent(mpUserId)}/stores`,
      {
        token,
        cuerpo: {
          name: local.nombre,
          external_id: local.externalId,
          location: {
            street_name: ubicacion.calle,
            street_number: ubicacion.numero,
            city_name: ubicacion.ciudad,
            state_name: ubicacion.provincia,
            latitude: ubicacion.latitud,
            longitude: ubicacion.longitud,
            reference: ubicacion.referencia ?? "",
          },
        },
      },
    );
    return String(creado.id);
  }

  async crearCaja(
    token: string,
    caja: { nombre: string; storeId: string; externalId: string },
  ): Promise<string> {
    const creada = await this.pedir<{ id: string | number }>(
      "POST",
      "/v2/pos",
      {
        token,
        clave: caja.externalId,
        cuerpo: {
          name: caja.nombre.slice(0, 45),
          store_id: caja.storeId,
          external_id: caja.externalId,
          config: { qr: { operating_mode: "pdv" } },
        },
      },
    );
    return String(creada.id);
  }

  crearOrdenQr(
    token: string,
    orden: {
      id: string;
      amountMinor: bigint;
      posExternalId: string;
      descripcion: string;
    },
  ): Promise<OrdenMp> {
    const amount = importeParaMp(orden.amountMinor);
    return this.pedir("POST", "/v1/orders", {
      token,
      clave: orden.id,
      cuerpo: {
        type: "qr",
        total_amount: amount,
        description: orden.descripcion.slice(0, 150),
        external_reference: orden.id,
        expiration_time: `PT${MINUTOS_QR}M`,
        config: {
          qr: { external_pos_id: orden.posExternalId, mode: "dynamic" },
        },
        transactions: { payments: [{ amount }] },
      },
    });
  }

  orden(token: string, orderId: string): Promise<OrdenMp> {
    return this.pedir("GET", `/v1/orders/${encodeURIComponent(orderId)}`, {
      token,
    });
  }

  cancelarOrden(
    token: string,
    orderId: string,
    clave: string,
  ): Promise<OrdenMp> {
    return this.pedir(
      "POST",
      `/v1/orders/${encodeURIComponent(orderId)}/cancel`,
      { token, clave },
    );
  }

  /**
   * Orden online con el token de la tarjeta (SISTEMA-179). Se manda el precio
   * de contado y la cantidad de cuotas: el interés, si lo hay, lo suma Mercado
   * Pago (comprobado: `total_paid_amount` trae lo que pagó el cliente). Con
   * `validar`, el banco puede pedir la validación 3DS.
   */
  crearOrdenOnline(
    token: string,
    orden: {
      id: string;
      amountMinor: bigint;
      descripcion: string;
      email: string;
      tarjeta: TarjetaParaMp;
      validar: boolean;
      /** Nombre y documento del pagador (SISTEMA-182). */
      pagador?: PagadorParaMp;
      /** Lo que se compra; se manda sólo si suma lo que se cobra. */
      items?: ItemParaMp[];
    },
  ): Promise<OrdenMp> {
    const amount = importeParaMp(orden.amountMinor);
    return this.pedir("POST", "/v1/orders", {
      token,
      clave: orden.id,
      ordenEnError: true,
      cuerpo: {
        type: "online",
        processing_mode: "automatic",
        total_amount: amount,
        description: orden.descripcion.slice(0, 150),
        external_reference: orden.id,
        payer: pagadorDeOrden(orden.email, orden.pagador),
        ...(itemsDeOrden(orden.items, orden.amountMinor)
          ? { items: itemsDeOrden(orden.items, orden.amountMinor) }
          : {}),
        ...(orden.validar
          ? {
              config: {
                online: {
                  transaction_security: {
                    validation: "on_fraud_risk",
                    liability_shift: "required",
                  },
                },
              },
            }
          : {}),
        transactions: {
          payments: [
            {
              amount,
              payment_method: medioDePagoDeOrden(orden.tarjeta),
            },
          ],
        },
      },
    });
  }

  /** Planes de cuotas vigentes de la cuenta para una marca y un importe. */
  cuotas(
    token: string,
    consulta: { metodo: string; amountMinor: bigint },
  ): Promise<CuotasMp> {
    const parametros = new URLSearchParams({
      payment_method_id: consulta.metodo,
      amount: importeParaMp(consulta.amountMinor),
    });
    return this.pedir("GET", `/v1/payment_methods/installments?${parametros}`, {
      token,
    });
  }

  /**
   * Pago con la billetera de Mercado Pago (Checkout Pro). El cliente vuelve al
   * pedido; el pago se confirma por consulta o aviso, nunca por la vuelta.
   */
  async crearPreferencia(
    token: string,
    preferencia: {
      id: string;
      amountMinor: bigint;
      titulo: string;
      vuelta: string;
      avisos?: string;
      venceAt: Date;
    },
  ): Promise<{ id: string; init_point: string }> {
    const creada = await this.pedir<{ id: string; init_point: string }>(
      "POST",
      "/checkout/preferences",
      {
        token,
        clave: preferencia.id,
        cuerpo: {
          items: [
            {
              id: "pedido",
              title: preferencia.titulo.slice(0, 120),
              quantity: 1,
              currency_id: "ARS",
              unit_price: Number(importeParaMp(preferencia.amountMinor)),
            },
          ],
          external_reference: preferencia.id,
          purpose: "wallet_purchase",
          back_urls: {
            success: preferencia.vuelta,
            failure: preferencia.vuelta,
            pending: preferencia.vuelta,
          },
          ...(preferencia.vuelta.startsWith("https://")
            ? { auto_return: "approved" }
            : {}),
          ...(preferencia.avisos
            ? { notification_url: preferencia.avisos }
            : {}),
          // Sin pagos en efectivo: tardan días y el pedido espera 30 minutos.
          payment_methods: { excluded_payment_types: [{ id: "ticket" }] },
          expires: true,
          expiration_date_to: preferencia.venceAt.toISOString(),
        },
      },
    );
    return { id: String(creada.id), init_point: creada.init_point };
  }

  /** Pagos de una referencia externa (también los de las órdenes online). */
  async pagosDe(token: string, referencia: string): Promise<PagoMp[]> {
    const parametros = new URLSearchParams({
      external_reference: referencia,
      sort: "date_created",
      criteria: "desc",
    });
    const respuesta = await this.pedir<{ results?: PagoMp[] }>(
      "GET",
      `/v1/payments/search?${parametros}`,
      { token },
    );
    return respuesta.results ?? [];
  }

  /** Devolución de un pago de la billetera (API de pagos). */
  devolverPago(
    token: string,
    devolucion: { id: string; paymentId: string; amountMinor: bigint },
  ): Promise<{ id: number | string; status?: string }> {
    return this.pedir(
      "POST",
      `/v1/payments/${encodeURIComponent(devolucion.paymentId)}/refunds`,
      {
        token,
        clave: devolucion.id,
        cuerpo: { amount: Number(importeParaMp(devolucion.amountMinor)) },
      },
    );
  }

  devolver(
    token: string,
    devolucion: {
      id: string;
      orderId: string;
      paymentId: string;
      amountMinor: bigint;
    },
  ): Promise<OrdenMp> {
    return this.pedir(
      "POST",
      `/v1/orders/${encodeURIComponent(devolucion.orderId)}/refund`,
      {
        token,
        clave: devolucion.id,
        cuerpo: {
          transactions: [
            {
              id: devolucion.paymentId,
              amount: importeParaMp(devolucion.amountMinor),
            },
          ],
        },
      },
    );
  }
}
