// Reglas de los juegos del catálogo online (SISTEMA-132): el sorteo por pesos,
// los tickets que suma una compra, el código de canje y la validación de lo que
// carga la farmacia. Sin base de datos. Ver docs/JUEGOS.md.

export const TIPOS_DE_JUEGO = [
  "RULETA",
  "RASPADITA",
  "CAJAS",
  "GACHAPON",
  "HUEVO",
] as const;
export type TipoDeJuego = (typeof TIPOS_DE_JUEGO)[number];

export const TIPOS_DE_PREMIO = [
  "DESCUENTO_PORCENTAJE",
  "DESCUENTO_MONTO",
  "ENVIO_GRATIS",
  "REGALO",
  "PUNTOS",
  "TICKETS",
  "NADA",
] as const;
export type TipoDePremio = (typeof TIPOS_DE_PREMIO)[number];

/** Premios que llevan un número: %, $, puntos o tickets. */
export const PREMIO_CON_VALOR: readonly TipoDePremio[] = [
  "DESCUENTO_PORCENTAJE",
  "DESCUENTO_MONTO",
  "PUNTOS",
  "TICKETS",
];

export const MAX_PREMIOS = 12;
export const MIN_PREMIOS = 2;

export type PremioParaSortear = {
  peso: number;
  cupo: number | null;
  entregados: number;
  activo: boolean;
};

/** Un premio entra al sorteo si está activo, tiene peso y le queda cupo. */
export const sorteable = (p: PremioParaSortear) =>
  p.activo && p.peso > 0 && (p.cupo === null || p.entregados < p.cupo);

/**
 * Elige un premio por pesos. `azar(n)` devuelve un entero en [0, n): en la API
 * es `crypto.randomInt`. Los premios sin cupo quedan afuera. Devuelve el índice
 * en la lista original, o null si no queda ninguno.
 */
export function sortear(
  premios: readonly PremioParaSortear[],
  azar: (total: number) => number,
): number | null {
  const total = premios.reduce((s, p) => s + (sorteable(p) ? p.peso : 0), 0);
  if (total <= 0) return null;
  let n = azar(total);
  for (let i = 0; i < premios.length; i++) {
    const p = premios[i]!;
    if (!sorteable(p)) continue;
    n -= p.peso;
    if (n < 0) return i;
  }
  return null;
}

/** Probabilidad de cada premio en centésimos de % (sobre los que se sortean). */
export function probabilidades(premios: readonly PremioParaSortear[]) {
  const total = premios.reduce((s, p) => s + (sorteable(p) ? p.peso : 0), 0);
  return premios.map((p) =>
    total > 0 && sorteable(p) ? Math.round((p.peso * 10000) / total) : 0,
  );
}

/** Tickets que suma una compra: uno cada `cadaMinor` cobrados, sin arrastre. */
export function ticketsPorMonto(baseMinor: bigint, cadaMinor: bigint | null) {
  if (!cadaMinor || cadaMinor <= 0n || baseMinor <= 0n) return 0;
  return Number(baseMinor / cadaMinor);
}

const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Código de canje "XXXX-XXXX" sin letras que se confunden (0/O, 1/I).
 * `azar(n)` como en `sortear`.
 */
export function codigoDeCanje(azar: (total: number) => number) {
  let codigo = "";
  for (let i = 0; i < 8; i++) codigo += LETRAS[azar(LETRAS.length)];
  return `${codigo.slice(0, 4)}-${codigo.slice(4)}`;
}

/** Lo que escribe el cajero: sin espacios, en mayúsculas y con el guion. */
export function normalizarCodigo(texto: string) {
  const limpio = texto.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return limpio.length === 8
    ? `${limpio.slice(0, 4)}-${limpio.slice(4)}`
    : null;
}

/** Premios que se canjean como descuento en una venta (SISTEMA-132). */
export const PREMIOS_DE_DESCUENTO: readonly TipoDePremio[] = [
  "DESCUENTO_PORCENTAJE",
  "DESCUENTO_MONTO",
];

/**
 * Descuento que da un premio sobre el total de la venta (en centavos, ya con
 * ofertas y descuento general). El % se guarda en centésimos (1000 = 10 %) y
 * redondea para abajo; el monto fijo nunca supera el total.
 */
export function descuentoDelPremio(
  tipo: TipoDePremio,
  valor: bigint | null,
  totalMinor: bigint,
) {
  if (totalMinor <= 0n || valor === null || valor <= 0n) return 0n;
  if (tipo === "DESCUENTO_PORCENTAJE")
    return (totalMinor * (valor > 10000n ? 10000n : valor)) / 10000n;
  if (tipo === "DESCUENTO_MONTO")
    return valor < totalMinor ? valor : totalMinor;
  return 0n;
}

/** Cómo queda una jugada según el premio. */
export function estadoDelPremio(tipo: TipoDePremio) {
  if (tipo === "NADA") return "SIN_PREMIO" as const;
  if (tipo === "PUNTOS" || tipo === "TICKETS") return "ACREDITADO" as const;
  return "PENDIENTE" as const;
}

export type PremioEntrada = {
  id?: string;
  nombre: string;
  tipo: TipoDePremio;
  valor?: string | null;
  peso: number;
  cupo?: number | null;
  color?: string | null;
  /** Qué se lleva el cliente o las condiciones (opcional). */
  descripcion?: string;
};

export type JuegoEntrada = {
  tipo: TipoDeJuego;
  nombre: string;
  descripcion?: string;
  activo: boolean;
  costoTickets?: number | null;
  costoPuntos?: number | null;
  limiteDiario?: number | null;
  venceDias?: number;
  premios: PremioEntrada[];
};

export class JuegoInvalido extends Error {}

const entero = (v: unknown, min: number, max: number) =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

/**
 * Valida y normaliza un juego. Tiene que poder jugarse con algo (tickets o
 * puntos), tener de 2 a 12 premios con algún peso, y cada premio con número
 * llevarlo (un % entre 0,01 y 100).
 */
export function validarJuego(entrada: JuegoEntrada) {
  const nombre = entrada.nombre.trim().replace(/\s+/g, " ");
  if (nombre.length < 3 || nombre.length > 80)
    throw new JuegoInvalido("El nombre tiene que tener entre 3 y 80 letras.");
  const costoTickets = entrada.costoTickets ?? null;
  const costoPuntos = entrada.costoPuntos ?? null;
  if (costoTickets === null && costoPuntos === null)
    throw new JuegoInvalido(
      "Elegí con qué se juega: tickets, puntos o los dos.",
    );
  if (costoTickets !== null && !entero(costoTickets, 1, 100))
    throw new JuegoInvalido("Los tickets por jugada van de 1 a 100.");
  if (costoPuntos !== null && !entero(costoPuntos, 1, 10_000_000))
    throw new JuegoInvalido("Revisá los puntos por jugada.");
  const limiteDiario = entrada.limiteDiario ?? null;
  if (limiteDiario !== null && !entero(limiteDiario, 1, 100))
    throw new JuegoInvalido("El límite por día va de 1 a 100 jugadas.");
  const venceDias = entrada.venceDias ?? 30;
  if (!entero(venceDias, 1, 365))
    throw new JuegoInvalido("Los días para canjear van de 1 a 365.");
  if (
    entrada.premios.length < MIN_PREMIOS ||
    entrada.premios.length > MAX_PREMIOS
  )
    throw new JuegoInvalido(
      `Cargá entre ${MIN_PREMIOS} y ${MAX_PREMIOS} premios.`,
    );
  const premios = entrada.premios.map((p, orden) => {
    const nombrePremio = p.nombre.trim().replace(/\s+/g, " ");
    if (nombrePremio.length < 2 || nombrePremio.length > 60)
      throw new JuegoInvalido(
        `Premio ${orden + 1}: el nombre va de 2 a 60 letras.`,
      );
    if (!entero(p.peso, 0, 100_000))
      throw new JuegoInvalido(
        `Premio "${nombrePremio}": el peso es un entero de 0 a 100.000.`,
      );
    const cupo = p.cupo ?? null;
    if (cupo !== null && !entero(cupo, 0, 1_000_000))
      throw new JuegoInvalido(`Premio "${nombrePremio}": revisá el cupo.`);
    let valor: bigint | null = null;
    if (PREMIO_CON_VALOR.includes(p.tipo)) {
      if (!p.valor || !/^\d{1,12}$/.test(p.valor))
        throw new JuegoInvalido(`Premio "${nombrePremio}": falta cuánto vale.`);
      valor = BigInt(p.valor);
      if (valor <= 0n)
        throw new JuegoInvalido(`Premio "${nombrePremio}": falta cuánto vale.`);
      if (p.tipo === "DESCUENTO_PORCENTAJE" && valor > 10000n)
        throw new JuegoInvalido(
          `Premio "${nombrePremio}": el descuento llega hasta 100 %.`,
        );
    }
    const color = p.color && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : null;
    return {
      id: p.id,
      nombre: nombrePremio,
      tipo: p.tipo,
      valor,
      peso: p.peso,
      cupo,
      color: color?.toLowerCase() ?? null,
      descripcion: (p.descripcion ?? "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 200),
      orden,
    };
  });
  if (!premios.some((p) => p.peso > 0))
    throw new JuegoInvalido("Al menos un premio tiene que tener peso.");
  return {
    tipo: entrada.tipo,
    nombre,
    descripcion: (entrada.descripcion ?? "").trim().slice(0, 300),
    activo: entrada.activo,
    costoTickets,
    costoPuntos,
    limiteDiario,
    venceDias,
    premios,
  };
}

const pesosAR = (centavos: bigint) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: centavos % 100n === 0n ? 0 : 2,
  }).format(Number(centavos) / 100);

/** Cómo se lee el premio ("10 % de descuento", "500 puntos"). */
export function textoDelPremio(tipo: TipoDePremio, valor: bigint | null) {
  switch (tipo) {
    case "DESCUENTO_PORCENTAJE":
      return `${(Number(valor ?? 0n) / 100).toLocaleString("es-AR")} % de descuento`;
    case "DESCUENTO_MONTO":
      return `${pesosAR(valor ?? 0n)} de descuento`;
    case "ENVIO_GRATIS":
      return "Envío gratis";
    case "REGALO":
      return "Premio";
    case "PUNTOS":
      return `${Number(valor ?? 0n).toLocaleString("es-AR")} puntos`;
    case "TICKETS":
      return Number(valor) === 1 ? "1 ticket" : `${valor} tickets`;
    case "NADA":
      return "Seguí participando";
  }
}
