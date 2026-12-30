import { Injectable, Logger } from "@nestjs/common";

import type { EntornoDeCobros } from "./entorno";
import { FallaDeCobros, pedirJson } from "./http";

const API: Record<EntornoDeCobros, string> = {
  PRUEBA: "https://developers.decidir.com",
  PRODUCCION: "https://ventasonline.payway.com.ar",
};

/**
 * Llamadas a Payway Ventas Online. Por ahora sólo comprueba las claves
 * (SISTEMA-225): el cobro se suma cuando estén las de prueba.
 */
@Injectable()
export class PaywayCliente {
  private readonly registro = new Logger("Payway");

  /** Qué clave no reconoce Payway, sin cobrar nada; null si están bien. */
  async claveRechazada(
    entorno: EntornoDeCobros,
    claves: { publica: string; privada: string },
  ): Promise<"privada" | "publica" | null> {
    const contesta = async (
      metodo: "GET" | "POST",
      ruta: string,
      apikey: string,
      cuerpo?: unknown,
    ) => {
      try {
        await pedirJson({
          proveedor: "Payway",
          metodo,
          url: API[entorno] + ruta,
          encabezados: { apikey },
          cuerpo,
        });
        return true;
      } catch (causa) {
        if (!(causa instanceof FallaDeCobros) || causa.incierto) throw causa;
        // Comprobado en su ambiente de prueba (28/12/2026): una clave que no
        // existe da 401. Cualquier otro rechazo es por el pedido, no por la clave.
        if (causa.status !== 401 && causa.status !== 403) return true;
        this.registro.warn(`Payway ${causa.status} en ${ruta.split("?")[0]}.`);
        return false;
      }
    };
    if (
      !(await contesta(
        "GET",
        "/api/v2/payments?offset=0&pageSize=1",
        claves.privada,
      ))
    )
      return "privada";
    // Un pedido vacío: si la clave vale lo rechaza por incompleto, no por la clave.
    return (await contesta("POST", "/api/v2/tokens", claves.publica, {}))
      ? null
      : "publica";
  }
}
