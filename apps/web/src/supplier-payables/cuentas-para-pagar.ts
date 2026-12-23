import { useEffect } from "react";
import { obtenerCuentasParaPagar, type CuentaParaPagar } from "../finanzas/api";
import { useConectividad } from "../lib/conectividad";
import { useRecordado } from "../lib/recordado";
import type { PayableScope } from "./api";

/**
 * Las cuentas de donde puede salir un pago. La pantalla las pide al entrar y la
 * ventana las encuentra: si no, crecía cuando llegaban (SISTEMA-194).
 */
export function useCuentasParaPagar(
  { token, organizationId }: Pick<PayableScope, "token" | "organizationId">,
  activo: boolean,
): CuentaParaPagar[] | undefined {
  const { enLinea } = useConectividad();
  const [cuentas, setCuentas] =
    useRecordado<CuentaParaPagar[]>("cuentas-para-pagar");
  useEffect(() => {
    if (!activo || !enLinea) return;
    let vigente = true;
    obtenerCuentasParaPagar({ token, organizationId })
      .then((lista) => vigente && setCuentas(lista))
      .catch(() => vigente && setCuentas(undefined));
    return () => {
      vigente = false;
    };
  }, [activo, enLinea, token, organizationId, setCuentas]);
  return enLinea ? cuentas : undefined;
}
