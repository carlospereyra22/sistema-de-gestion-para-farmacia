import { numeroDePedido } from "./catalogo-online";

/**
 * Pedidos del catálogo sin ver (SISTEMA-132, igual que DRO-12 de la
 * droguería): el menú muestra un numerito con los pedidos que llegaron desde
 * la última vez que el usuario abrió la lista. Abrirla los marca como vistos;
 * mientras está abierta, los que llegaron después de la visita anterior se
 * ven con la marca "Nuevo". Al salir se vuelve a marcar, así lo que llegó con
 * la lista abierta no suma.
 */

/** La lista se abrió, se cerró o marcó vistos: el menú se actualiza. */
export const EVENTO_PEDIDOS_VISTOS = "farmacia:pedidos-catalogo-vistos";
/** "Ver" del aviso: Catálogo online abre su pestaña Pedidos. */
export const EVENTO_VER_PEDIDOS = "farmacia:ver-pedidos-catalogo";

type Marcar = () => Promise<{ anterior: string | null }>;

let abiertas = 0;
let visita: Promise<string | null> | null = null;
let cierre: ReturnType<typeof setTimeout> | undefined;

function avisarVistos() {
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event(EVENTO_PEDIDOS_VISTOS));
}

/**
 * Entrar a la lista. Devuelve desde cuándo los pedidos son "Nuevo". Si React
 * desmonta y vuelve a montar enseguida (modo desarrollo) se sigue en la misma
 * visita, sin marcar dos veces.
 */
export function empezarVisita(marcar: Marcar): Promise<string | null> {
  abiertas += 1;
  if (cierre !== undefined) {
    clearTimeout(cierre);
    cierre = undefined;
  }
  if (!visita) {
    visita = marcar().then(
      (r) => r.anterior,
      () => null,
    );
    void visita.then(avisarVistos);
  }
  avisarVistos();
  return visita;
}

/** Salir de la lista: lo que llegó mientras estaba abierta también queda visto. */
export function terminarVisita(marcar: Marcar, espera = 300) {
  abiertas = Math.max(0, abiertas - 1);
  if (cierre !== undefined) clearTimeout(cierre);
  cierre = setTimeout(() => {
    cierre = undefined;
    if (abiertas > 0) return;
    visita = null;
    void marcar()
      .catch(() => undefined)
      .finally(avisarVistos);
  }, espera);
}

export function listaDePedidosAbierta() {
  return abiertas > 0;
}

/** Texto del numerito: hasta 99, después "99+". Sin pedidos, nada. */
export function textoDelContador(cantidad: number) {
  if (cantidad <= 0) return null;
  return cantidad > 99 ? "99+" : String(cantidad);
}

/**
 * Un pedido es "Nuevo" si llegó después de la visita anterior y no está
 * cancelado. Sin visita anterior (primera vez) no se marca ninguno.
 */
export function esPedidoNuevo(
  pedido: { createdAt: string; status: string },
  desde: string | null,
) {
  if (!desde) return false;
  if (pedido.status === "CANCELLED") return false;
  return new Date(pedido.createdAt).getTime() > new Date(desde).getTime();
}

export type PedidoQueLlego = {
  id: string;
  number: number;
  customerName: string;
  createdAt: string;
};

/**
 * Los que llegaron desde la consulta anterior (por número). En la primera
 * consulta no se avisa nada: el numerito ya cuenta lo pendiente.
 */
export function pedidosQueLlegaron(
  ultimoConocido: number | null,
  ultimos: readonly PedidoQueLlego[],
) {
  if (ultimoConocido === null) return [];
  return ultimos.filter((p) => p.number > ultimoConocido);
}

/** Texto del aviso chico de abajo a la derecha. */
export function textoDeLlegada(nuevos: readonly PedidoQueLlego[]) {
  const [primero] = nuevos;
  if (!primero) return null;
  if (nuevos.length === 1)
    return {
      titulo: "Llegó un pedido del catálogo",
      mensaje: `${numeroDePedido(primero.number)} · ${primero.customerName}`,
    };
  return {
    titulo: `Llegaron ${nuevos.length} pedidos del catálogo`,
    mensaje: nuevos
      .map((p) => `${numeroDePedido(p.number)} · ${p.customerName}`)
      .join("\n"),
  };
}
