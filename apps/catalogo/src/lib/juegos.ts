import type { JuegoPublico } from "./api";

// Juegos del catálogo (SISTEMA-132): cuentas de la pantalla. El premio lo
// sortea la API; acá sólo se calcula cómo mostrarlo.

/** Colores de los gajos si el premio no tiene uno propio. */
const COLORES = [
  "#0f766e",
  "#f59e0b",
  "#e11d48",
  "#2563eb",
  "#7c3aed",
  "#16a34a",
  "#db2777",
  "#0891b2",
];

export type Gajo = {
  id: string;
  nombre: string;
  /** Lo que se lee en el gajo: "15 %", "300 pts". */
  etiqueta: string;
  color: string;
  /** En grados, desde arriba y en sentido horario. */
  desde: number;
  hasta: number;
};

/**
 * Gajos de la ruleta, del tamaño de su probabilidad: lo que se ve es lo que
 * de verdad puede salir. Un premio muy chico igual ocupa 4° para verse.
 */
export function gajosDeRuleta(premios: JuegoPublico["premios"]): Gajo[] {
  const minimo = 4;
  const total = premios.reduce((s, p) => s + p.probabilidadBps, 0) || 1;
  const crudos = premios.map((p) =>
    Math.max(minimo, (p.probabilidadBps / total) * 360),
  );
  const escala = 360 / crudos.reduce((s, n) => s + n, 0);
  let desde = 0;
  return premios.map((p, i) => {
    const ancho = crudos[i]! * escala;
    const gajo = {
      id: p.id,
      nombre: p.nombre,
      etiqueta: etiquetaCorta(p),
      color: p.color ?? COLORES[i % COLORES.length]!,
      desde,
      hasta: desde + ancho,
    };
    desde += ancho;
    return gajo;
  });
}

/**
 * Cuánto girar la ruleta (en grados, acumulado sobre `actual`) para que el
 * puntero de arriba quede en el medio del gajo del premio, con `vueltas`
 * completas para que se vea el giro.
 */
export function giroHacia(
  gajos: Gajo[],
  premioId: string | null,
  actual: number,
  vueltas = 5,
) {
  const gajo = gajos.find((g) => g.id === premioId);
  const centro = gajo ? (gajo.desde + gajo.hasta) / 2 : 0;
  // El gajo está en `centro`: hay que girar la rueda -centro para traerlo arriba.
  const destino = (360 - centro) % 360;
  const desdeActual = (((destino - (actual % 360)) % 360) + 360) % 360;
  return actual + vueltas * 360 + desdeActual;
}

/** "1 ticket", "3 tickets". */
export const textoTickets = (n: number) =>
  n === 1 ? "1 ticket" : `${n.toLocaleString("es-AR")} tickets`;

/** "500 puntos". */
export const textoPuntos = (n: number) =>
  n === 1 ? "1 punto" : `${n.toLocaleString("es-AR")} puntos`;

/** Si todavía puede jugar hoy (null = sin límite). */
export const jugadasQueQuedan = (juego: JuegoPublico) =>
  juego.limiteDiario === null
    ? null
    : Math.max(0, juego.limiteDiario - juego.jugadasHoy);

/** Probabilidad en texto: 1250 → "12,5 %". */
export const textoProbabilidad = (bps: number) =>
  `${(bps / 100).toLocaleString("es-AR", { maximumFractionDigits: 2 })} %`;

/**
 * Etiqueta corta del premio para la ruleta y las cajas: "15 %", "$ 2.000",
 * "300 pts", "Envío gratis". Sale del tipo y de los números del nombre.
 */
export function etiquetaCorta(premio: {
  nombre: string;
  tipo: JuegoPublico["premios"][number]["tipo"];
}) {
  const numero = premio.nombre.match(/\d[\d.,]*/)?.[0];
  switch (premio.tipo) {
    case "DESCUENTO_PORCENTAJE":
      return numero ? `${numero} %` : "Descuento";
    case "DESCUENTO_MONTO":
      return numero ? `$ ${numero}` : "Descuento";
    case "PUNTOS":
      return numero ? `${numero} pts` : "Puntos";
    case "TICKETS":
      return numero === "1" || !numero ? "+1 ticket" : `+${numero} tickets`;
    case "ENVIO_GRATIS":
      return "Envío gratis";
    case "REGALO":
      return premio.nombre.length <= 12 ? premio.nombre : "Regalo";
    case "NADA":
      return "Otra vez";
  }
}
