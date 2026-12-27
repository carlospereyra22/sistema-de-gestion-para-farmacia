// Decide qué comprobantes intenta la cola fiscal en cada vuelta. Es puro para
// poder probarlo con un reloj falso; el envío real lo hace ColaFiscalService.

/**
 * Minutos de espera según los intentos seguidos sin resultado. Los primeros son
 * iguales para resolver pronto un corte corto o un número dudoso, que ARCA
 * recién confirma a los 10 minutos; después se espacian.
 */
const ESPERAS_MIN = [5, 5, 5, 10, 15];
/** La venta recién hecha intenta enviar su factura sola: la cola no se adelanta. */
export const GRACIA_VENTA_NUEVA_MS = 60_000;
/** Un envío en curso (PENDING) se respeta este tiempo, igual que al conciliar. */
export const ENVIO_EN_CURSO_MS = 2 * 60_000;
/** Fallos seguidos en una misma serie que hacen pensar en ARCA caída. */
export const FALLOS_SEGUIDOS_PARA_FRENAR = 3;

/** Cuánto esperar después de otro intento sin resultado. */
export const esperaTrasIntento = (intentosPrevios: number) =>
  ESPERAS_MIN[Math.min(intentosPrevios, ESPERAS_MIN.length - 1)]! * 60_000;

/** REVIEW: ARCA tiene ese número con otros datos y lo resuelve una persona. */
export type EstadoPendiente = "QUEUED" | "PENDING" | "UNCERTAIN" | "REVIEW";

export type Pendiente = {
  id: string;
  /** Comparten numeración: uno sin confirmar traba a los demás. */
  serie: string;
  estado: EstadoPendiente;
  creado: Date;
  actualizado: Date;
  /** La cola no lo toca antes de esta hora. */
  proximoIntento: Date | null;
};

const leToca = (p: Pendiente, ahora: number) =>
  !p.proximoIntento || p.proximoIntento.getTime() <= ahora;

/**
 * ¿Este comprobante deja a su serie esperando esta vuelta? Está en revisión,
 * alguien lo está enviando ahora mismo o se consultó hace poco.
 */
export const trabaLaSerie = (p: Pendiente, ahora: number) =>
  p.estado === "REVIEW" ||
  (p.estado === "PENDING" &&
    ahora - p.actualizado.getTime() < ENVIO_EN_CURSO_MS) ||
  (p.estado !== "QUEUED" && !leToca(p, ahora));

/**
 * Devuelve, por serie, los comprobantes a intentar en orden: primero los que
 * esperan confirmación, que traban la serie, y después los que están en cola,
 * del más viejo al más nuevo.
 */
export function planificarCola(
  pendientes: Pendiente[],
  ahora: number,
): Pendiente[][] {
  const series = new Map<string, Pendiente[]>();
  for (const pendiente of pendientes) {
    const serie = series.get(pendiente.serie) ?? [];
    serie.push(pendiente);
    series.set(pendiente.serie, serie);
  }
  const porAntiguedad = (a: Pendiente, b: Pendiente) =>
    a.creado.getTime() - b.creado.getTime() || a.id.localeCompare(b.id);
  const plan: Pendiente[][] = [];
  for (const serie of series.values()) {
    if (serie.some((p) => trabaLaSerie(p, ahora))) continue;
    const orden = [
      ...serie.filter((p) => p.estado !== "QUEUED").sort(porAntiguedad),
      ...serie
        .filter(
          (p) =>
            p.estado === "QUEUED" &&
            ahora - p.creado.getTime() >= GRACIA_VENTA_NUEVA_MS &&
            leToca(p, ahora),
        )
        .sort(porAntiguedad),
    ];
    if (orden.length) plan.push(orden);
  }
  return plan;
}

/** Qué hacer con el resto de la serie según cómo terminó un comprobante. */
export function seguirConLaSerie(
  estadoFinal: string,
  fallosSeguidos: number,
): boolean {
  // Si quedó sin confirmar, traba la serie: no se puede enviar otro.
  if (["PENDING", "UNCERTAIN", "REVIEW"].includes(estadoFinal)) return false;
  return fallosSeguidos < FALLOS_SEGUIDOS_PARA_FRENAR;
}
