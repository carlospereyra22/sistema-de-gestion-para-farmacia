import { useCallback, useEffect, useState } from "react";
import type {
  FacturacionDelPedido,
  FacturaDelPedido,
} from "@gestion/contracts";
import { getFacturacionDelPedido } from "./api";
import type { Comprobante } from "./mercado-pago";
import { useFacturaDeLaVenta } from "./use-factura-de-la-venta";

/**
 * Con qué comprobante sale la venta de un pedido al entregarlo (SISTEMA-207),
 * igual que al cobrar en Ventas. Si la empresa no factura, sigue saliendo con
 * comprobante interno y no se pregunta nada.
 */
export function useComprobanteDelPedido({
  token,
  organizationId,
  modulo,
  pedidoId,
  propuesto = "INTERNAL",
}: {
  token?: string;
  organizationId?: string;
  modulo: "catalogo-online" | "preventa";
  /** Null: entregarlo no registra una venta, o todavía no se entrega. */
  pedidoId: string | null;
  propuesto?: Comprobante;
}) {
  const [datos, setDatos] = useState<FacturacionDelPedido>();
  const [elegido, setElegido] = useState<Comprobante>();
  const [lectura, setLectura] = useState(0);
  useEffect(() => {
    if (!pedidoId || !token || !organizationId) return;
    let activo = true;
    getFacturacionDelPedido(token, organizationId, modulo, pedidoId)
      .then((leido) => {
        if (activo) setDatos(leido);
      })
      // Sin respuesta se entrega con comprobante interno: se factura después.
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [token, organizationId, modulo, pedidoId, lectura]);
  const factura = useFacturaDeLaVenta(datos?.capabilities, datos?.cliente);
  const puedeFacturar =
    Boolean(pedidoId) && Boolean(datos?.capabilities.voucherTypes.length);
  // Arranca en lo que eligió la sucursal, como al cobrar en Ventas.
  const tipo =
    elegido ?? (datos?.capabilities.facturaPorDefecto ? "INVOICE" : propuesto);
  return {
    /** Undefined si no hay nada que elegir. */
    datos: puedeFacturar ? datos : undefined,
    factura,
    tipo,
    elegir: setElegido,
    releer: useCallback(() => setLectura((antes) => antes + 1), []),
    paraEnviar: (): FacturaDelPedido | undefined =>
      puedeFacturar && datos && tipo === "INVOICE"
        ? {
            environment: datos.capabilities.environment,
            options: factura.paraEnviar(),
          }
        : undefined,
  };
}
export type ComprobanteElegido = ReturnType<typeof useComprobanteDelPedido>;

/** El aviso al terminar de entregar: con factura dice dónde verla. */
export const avisoDeEntrega = (factura?: FacturaDelPedido) =>
  factura
    ? "Pedido entregado. La factura queda en el historial de ventas."
    : "Pedido entregado.";
