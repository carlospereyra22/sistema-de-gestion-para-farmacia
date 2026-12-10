import { Injectable } from "@nestjs/common";
import { importeParaMp, MINUTOS_QR, type OrdenMp } from "./reglas";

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
  private async pedir<T>(
    metodo: "GET" | "POST" | "PUT",
    ruta: string,
    opciones: { token?: string; clave?: string; cuerpo?: unknown } = {},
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
    const error = (
      datos.errors as { code?: string; message?: string }[] | undefined
    )?.[0];
    const causa = (datos.causes as { description?: string }[] | undefined)?.[0];
    throw new MercadoPagoError(
      respuesta.status,
      error?.code ?? String(datos.error ?? "error"),
      (
        error?.message ??
        causa?.description ??
        String(datos.message ?? "Mercado Pago rechazó el pedido.")
      ).slice(0, 300),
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
