import { useCallback, useEffect, useRef, useState } from "react";

import {
  EVENTO_MERCADO_PAGO_CAMBIO,
  mercadoPagoApi,
  type DisponibilidadMp,
} from "./lib/mercado-pago-api";

const APAGADO: DisponibilidadMp = {
  visible: false,
  motivo: null,
  pendientes: 0,
};
const CADA_MS = 60_000;

/**
 * Si la sucursal cobra con Mercado Pago y cuánto quedó sin resolver
 * (SISTEMA-136). Se vuelve a preguntar al entrar a Ventas y apenas cambia la
 * configuración: conectar la cuenta no obliga a recargar la página.
 */
export function useMercadoPago({
  token,
  organizationId,
  branchId,
  activo,
  enVentas,
}: {
  token?: string | null;
  organizationId?: string | null;
  branchId: string;
  /** Con permiso de Ventas y con conexión. */
  activo: boolean;
  /** Se está en Ventas: pudo cambiarse desde otra PC o desde la plataforma. */
  enVentas: boolean;
}) {
  const alcance = `${organizationId}:${branchId}`;
  const [estado, setEstado] = useState<{
    alcance: string;
    datos: DisponibilidadMp;
  }>();
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const vigente = useRef(alcance);
  vigente.current = alcance;

  const recargar = useCallback(async () => {
    const actual = tokenRef.current;
    if (!actual || !organizationId || !branchId) return;
    try {
      const datos = await mercadoPagoApi.disponibilidad(
        actual,
        organizationId,
        branchId,
      );
      if (vigente.current === alcance) setEstado({ alcance, datos });
    } catch {
      // Se conserva lo último: la API valida igual al cobrar.
    }
  }, [organizationId, branchId, alcance]);

  useEffect(() => {
    if (activo) void recargar();
  }, [activo, enVentas, recargar]);
  useEffect(() => {
    if (!activo) return;
    const alCambiar = () => void recargar();
    window.addEventListener(EVENTO_MERCADO_PAGO_CAMBIO, alCambiar);
    return () =>
      window.removeEventListener(EVENTO_MERCADO_PAGO_CAMBIO, alCambiar);
  }, [activo, recargar]);

  const datos = estado?.alcance === alcance ? estado.datos : APAGADO;
  const seguir = activo && (datos.visible || datos.pendientes > 0);
  useEffect(() => {
    if (!seguir) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void recargar();
    }, CADA_MS);
    return () => window.clearInterval(timer);
  }, [seguir, recargar]);

  return { ...datos, recargar };
}
