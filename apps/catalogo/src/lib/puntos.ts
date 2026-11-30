import type { MisPuntos, MovimientoDePuntos } from "./api";
import { pesos } from "./carrito";

/** Textos de los puntos del cliente en el catálogo (SISTEMA-129). */

export const textoPuntos = (puntos: number) =>
  `${puntos.toLocaleString("es-AR")} ${Math.abs(puntos) === 1 ? "punto" : "puntos"}`;

/** Cómo se suman: "Sumás 1 punto cada $ 1.000" / "El 10 % de lo que pagás vuelve en puntos". */
export function comoSeSuman(puntos: Pick<MisPuntos, "forma">): string {
  if (puntos.forma.tipo === "PER_AMOUNT")
    return `Sumás 1 punto cada ${pesos(puntos.forma.cadaMinor ?? "0")} que pagás.`;
  const porcentaje = (puntos.forma.porcentajeBps ?? 0) / 100;
  return `El ${porcentaje.toLocaleString("es-AR")} % de lo que pagás vuelve en puntos.`;
}

/** Lo que valen los puntos como descuento. */
export function valenEnPesos(puntos: number, valorPuntoMinor: string): string {
  return pesos(BigInt(Math.max(0, puntos)) * BigInt(valorPuntoMinor));
}

const TITULO: Record<MovimientoDePuntos["type"], string> = {
  EARN: "Sumaste",
  REDEEM: "Usaste",
  REVERSAL: "Devolución",
  EXPIRE: "Vencieron",
  ADJUSTMENT: "Ajuste de la farmacia",
};

export function tituloMovimiento(movimiento: MovimientoDePuntos): string {
  const base = TITULO[movimiento.type];
  if (movimiento.pedidoNumero)
    return `${base} · Pedido #${movimiento.pedidoNumero}`;
  if (movimiento.type === "EARN" || movimiento.type === "REDEEM")
    return `${base} · ${movimiento.channel === "CATALOG" ? "Catálogo" : "En la farmacia"}`;
  return base;
}
