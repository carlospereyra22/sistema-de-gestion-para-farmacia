import { PaymentMethod } from "@prisma/client";

/**
 * Medios con que se registra una venta o un cobro de cuenta corriente. MODO es
 * sólo una forma de pago de los pedidos de la tienda online: al entregar, la
 * venta queda como tarjeta, que es como llega esa plata (SISTEMA-225).
 */
export type MetodoDeVenta = Exclude<PaymentMethod, "MODO">;

export const METODOS_DE_VENTA = Object.values(PaymentMethod).filter(
  (medio): medio is MetodoDeVenta => medio !== "MODO",
);
