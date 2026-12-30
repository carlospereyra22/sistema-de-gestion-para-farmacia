import { Injectable, Logger } from "@nestjs/common";

import { importeParaMp } from "../mercado-pago/reglas";
import type { EntornoDeCobros } from "./entorno";
import { FallaDeCobros, pedirJson } from "./http";
import type { ClaveDeModo, PagoModo } from "./modo-reglas";

const API: Record<EntornoDeCobros, string> = {
  PRUEBA: "https://merchants.preprod.playdigital.com.ar",
  PRODUCCION: "https://merchants.playdigital.com.ar",
};
/** Página donde paga el cliente: MODO no deja mostrar su QR en otro sitio. */
const PAGINA: Record<EntornoDeCobros, string> = {
  PRUEBA: "https://site.preprod.modo.com.ar/checkout",
  PRODUCCION: "https://site.modo.com.ar/checkout",
};

/** Una cuota sin interés (débito, crédito en un pago o dinero en cuenta). */
const UN_PAGO = "1CSI";

/** Con qué cuenta se llama: el permiso y el nombre que MODO exige en cada pedido. */
export type AccesoModo = {
  entorno: EntornoDeCobros;
  comercio: string;
  token: string;
};

/** Únicas llamadas a MODO. Los tests lo reemplazan por uno simulado. */
@Injectable()
export class ModoCliente {
  private readonly registro = new Logger("Modo");

  private async pedir<T>(
    acceso: Omit<AccesoModo, "token"> & { token?: string },
    metodo: "GET" | "POST",
    ruta: string,
    cuerpo?: unknown,
  ): Promise<T> {
    try {
      return await pedirJson<T>({
        proveedor: "MODO",
        metodo,
        url: API[acceso.entorno] + ruta,
        encabezados: {
          "User-Agent": acceso.comercio,
          ...(acceso.token ? { Authorization: `Bearer ${acceso.token}` } : {}),
        },
        cuerpo,
      });
    } catch (causa) {
      // Consultar un pago que todavía no terminó da error siempre: no se anota.
      const normal =
        metodo === "GET" && (causa as FallaDeCobros).status !== 401;
      if (causa instanceof FallaDeCobros && !causa.incierto && !normal)
        this.registro.warn(
          `MODO ${causa.status} en ${ruta.replace(/[0-9a-f-]{36}/i, "…")}: ${causa.codigo} ${causa.message}`,
        );
      throw causa;
    }
  }

  /** Permiso para operar: dura 7 días y MODO acepta 10 pedidos cada 10 minutos. */
  acceso(
    destino: Omit<AccesoModo, "token">,
    clave: { usuario: string; clave: string },
  ): Promise<{ access_token: string; expires_in?: number }> {
    return this.pedir(destino, "POST", "/v2/stores/companies/token", {
      username: clave.usuario,
      password: clave.clave,
    });
  }

  /**
   * Abre un pago. No se mandan los productos ni datos del cliente: MODO no los
   * pide, y lo que alguien compra en una farmacia no hace falta contarlo.
   */
  crearPago(
    acceso: AccesoModo,
    pago: {
      id: string;
      amountMinor: bigint;
      descripcion: string;
      procesador: string;
      avisos?: string;
    },
  ): Promise<{ id: string; expiration_date?: string }> {
    return this.pedir(acceso, "POST", "/v2/payment-requests/", {
      description: pago.descripcion.slice(0, 100),
      amount: Number(importeParaMp(pago.amountMinor)),
      currency: "ARS",
      cc_code: UN_PAGO,
      processor_code: pago.procesador,
      external_intention_id: pago.id,
      message: pago.id,
      ...(pago.avisos ? { webhook_notification: pago.avisos } : {}),
    });
  }

  paginaDePago(entorno: EntornoDeCobros, id: string, vuelta: string): string {
    const url = new URL(PAGINA[entorno]);
    url.searchParams.set("id", id);
    url.searchParams.set("callbackSuccess", vuelta);
    url.searchParams.set("callback", vuelta);
    return url.toString();
  }

  /**
   * Un pago terminado. Null si todavía no terminó: MODO sólo contesta por los
   * aprobados, los rechazados y los devueltos.
   */
  async pago(acceso: AccesoModo, id: string): Promise<PagoModo | null> {
    try {
      return await this.pedir<PagoModo>(
        acceso,
        "GET",
        `/v2/payment-requests/${encodeURIComponent(id)}/data`,
      );
    } catch (causa) {
      if (
        causa instanceof FallaDeCobros &&
        [400, 404, 422].includes(causa.status)
      )
        return null;
      throw causa;
    }
  }

  /** Devuelve plata. Sin importe, todo: así vuelve también el interés. */
  devolver(
    acceso: AccesoModo,
    id: string,
    amountMinor?: bigint,
  ): Promise<{ status?: string; reference_transaction_token?: string }> {
    return this.pedir(
      acceso,
      "POST",
      `/v2/payment-requests/${encodeURIComponent(id)}/refund`,
      amountMinor === undefined
        ? undefined
        : { amount: Number(importeParaMp(amountMinor)) },
    );
  }

  /** Claves públicas con las que MODO firma sus avisos. */
  async claves(entorno: EntornoDeCobros): Promise<ClaveDeModo[]> {
    const { keys } = await this.pedir<{ keys?: ClaveDeModo[] }>(
      { entorno, comercio: "Farmatec" },
      "GET",
      "/v2/payment-requests/.well-known/jwks.json",
    );
    return Array.isArray(keys) ? keys : [];
  }
}
