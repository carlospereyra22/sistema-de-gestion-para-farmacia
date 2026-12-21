import { useEffect, useState } from "react";

import {
  getCuentasParaPedidos,
  type DatosDeTransferencia,
  type PedidoDeLaFarmacia,
} from "./catalogo-online-api";

/** Lo que hace falta para hablar con la API desde el detalle del pedido. */
export type AccesoAlPago = {
  token: string;
  organizationId: string;
  onActualizado: (pedido: PedidoDeLaFarmacia) => void;
  onError: (mensaje: string) => void;
};

/**
 * Las cuentas para transferir de la farmacia, para elegir en cuál llegó el
 * pago (SISTEMA-179). Sólo se piden si hacen falta.
 */
export function useCuentasDelPago(
  acceso: AccesoAlPago | undefined,
  activo: boolean,
) {
  const [cuentas, setCuentas] = useState<DatosDeTransferencia[]>([]);
  const token = acceso?.token ?? "";
  const organizationId = acceso?.organizationId ?? "";
  useEffect(() => {
    if (!activo || !token || !organizationId) return;
    let vigente = true;
    void getCuentasParaPedidos(token, organizationId)
      .then((leidas) => {
        if (vigente) setCuentas(leidas);
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [token, organizationId, activo]);
  return cuentas;
}

/**
 * Hace falta elegir la cuenta: el cliente no la indicó y la farmacia tiene
 * varias (con una sola, la API la toma sola).
 */
export const faltaElegirCuenta = (
  pedido: PedidoDeLaFarmacia,
  cuentas: readonly DatosDeTransferencia[],
) => !pedido.cuentaTransferida && cuentas.length > 1;
