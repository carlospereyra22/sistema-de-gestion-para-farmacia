import { useState } from "react";
import type {
  SaleFiscalCapabilities,
  SaleFiscalOptions,
} from "@gestion/contracts";
import { CambioLaLetraError } from "./api";
import {
  defaultSaleFiscalOptions,
  facturaQueSale,
  opcionesParaEnviar,
  opcionesPropuestas,
  type ClienteAFacturar,
} from "./sale-fiscal-options";

/**
 * A quién se factura una venta y qué factura sale: al cobrar, al mandarla
 * después a ARCA y al reintentar una rechazada (SISTEMA-207).
 */
export function useFacturaDeLaVenta(
  capabilities: SaleFiscalCapabilities | null | undefined,
  cliente: ClienteAFacturar | undefined,
  /** Lo que se propone mientras no se elija; por defecto, según el cliente. */
  propuesta?: SaleFiscalOptions,
) {
  const [elegida, setElegida] = useState<{
    clienteId?: string;
    opciones: SaleFiscalOptions;
  }>();
  // La que corresponde según el servidor, si avisó que era otra.
  const [avisada, setAvisada] = useState<{ clave: string; tipo: number }>();

  // Lo elegido es de ese cliente: si cambia, se vuelve a proponer. Los datos
  // escritos de un consumidor final se conservan.
  const vale =
    elegida &&
    (elegida.clienteId === cliente?.id ||
      Boolean(
        elegida.opciones.consumerName || elegida.opciones.consumerDocument,
      ));
  const opciones = vale
    ? elegida.opciones
    : (propuesta ?? opcionesPropuestas(capabilities, cliente));
  const clave =
    opciones.recipient === "CUSTOMER" ? `cliente:${cliente?.id}` : "final";
  const tipo: number | undefined =
    avisada?.clave === clave
      ? avisada.tipo
      : facturaQueSale(capabilities, opciones, cliente);

  return {
    opciones,
    tipo,
    paraEnviar: () => opcionesParaEnviar(opciones, tipo),
    elegir: (nuevas: SaleFiscalOptions) =>
      setElegida({ clienteId: cliente?.id, opciones: nuevas }),
    /** Venta nueva: se vuelve a proponer. */
    reiniciar: () => {
      setElegida(undefined);
      setAvisada(undefined);
    },
    /** Si falló porque corresponde otra letra, desde ahora se muestra ésa. */
    alFallar: (causa: unknown) => {
      if (causa instanceof CambioLaLetraError)
        setAvisada({ clave, tipo: causa.voucherType });
    },
  };
}

/** Con cliente, al reintentar se propone facturarle a su nombre. */
export const propuestaAlReintentar = (
  cliente: ClienteAFacturar | undefined,
): SaleFiscalOptions =>
  cliente ? { recipient: "CUSTOMER" } : defaultSaleFiscalOptions;
