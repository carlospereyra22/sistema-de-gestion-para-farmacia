/** Textos de la ficha del cliente (SISTEMA-163). La cuenta la hace la API. */

/** "hoy", "ayer", "hace 12 días", "hace 3 meses". */
export function haceCuanto(dias: number | null): string {
  if (dias === null) return "Sin compras";
  if (dias === 0) return "hoy";
  if (dias === 1) return "ayer";
  if (dias < 60) return `hace ${dias} días`;
  const meses = Math.round(dias / 30);
  if (meses < 24) return `hace ${meses} meses`;
  return `hace ${Math.round(dias / 365)} años`;
}

/**
 * Cómo viene contra los 12 meses anteriores: "+25 %", "−10 %", o null si
 * antes no compró (no hay con qué comparar).
 */
export function variacion(actualMinor: string, anteriorMinor: string) {
  const actual = Number(actualMinor);
  const anterior = Number(anteriorMinor);
  if (!anterior) return null;
  const porcentaje = Math.round(((actual - anterior) / anterior) * 100);
  return {
    porcentaje,
    texto: `${porcentaje > 0 ? "+" : porcentaje < 0 ? "−" : ""}${Math.abs(porcentaje)} %`,
  };
}

const MESES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];
/** "2026-12" -> "dic". */
export function mesCorto(mes: string): string {
  return MESES[Number(mes.slice(5, 7)) - 1] ?? mes;
}

/** "2026-12-07" -> "07/12/2026". */
export function fechaCorta(fecha: string | null): string {
  if (!fecha) return "—";
  const [anio, mes, dia] = fecha.slice(0, 10).split("-");
  return `${dia}/${mes}/${anio}`;
}

/** Precio de cada unidad de un renglón: el total dividido por la cantidad. */
export function precioUnitario(totalMinor: string, cantidad: number): string {
  if (cantidad <= 0) return totalMinor;
  return (BigInt(totalMinor) / BigInt(cantidad)).toString();
}

const COMPROBANTES: Record<string, string> = {
  INTERNAL: "Comprobante interno",
  INVOICE: "Factura",
};
export function comprobanteDeVenta(tipo: string): string {
  return COMPROBANTES[tipo] ?? tipo;
}

/** "martes 2 de diciembre de 2026, 18:29" en hora de Argentina. */
export function fechaLarga(iso: string): string {
  const fecha = new Date(iso);
  const dia = fecha.toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Argentina/Buenos_Aires",
  });
  const hora = fecha.toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "America/Argentina/Buenos_Aires",
  });
  return `${dia}, ${hora}`;
}

export type EstadoSeguimiento = "AL_DIA" | "PRONTO" | "ATRASADO" | "TERMINADO";

/** Cómo viene un seguimiento, en palabras y con su tono (SISTEMA-163). */
export function textoDelSeguimiento(s: {
  estado: EstadoSeguimiento;
  proxima: string | null;
  dias: number | null;
}): { texto: string; tono: "rojo" | "ambar" | "verde" | "gris" } {
  if (s.estado === "TERMINADO" || s.dias === null)
    return { texto: "Tratamiento terminado", tono: "gris" };
  if (s.dias < 0)
    return {
      texto: `Se le pasó ${-s.dias === 1 ? "1 día" : `${-s.dias} días`}`,
      tono: "rojo",
    };
  if (s.dias === 0) return { texto: "Le toca hoy", tono: "ambar" };
  if (s.dias === 1) return { texto: "Le toca mañana", tono: "ambar" };
  if (s.estado === "PRONTO")
    return { texto: `Le toca en ${s.dias} días`, tono: "ambar" };
  return { texto: `Le toca el ${fechaCorta(s.proxima)}`, tono: "verde" };
}

/** El stock contra lo que lleva cada vez: para tenerlo cuando venga. */
export function textoDelStock(
  stock: number | null,
  porVez: number,
): { texto: string; tono: "rojo" | "ambar" | "verde" } | null {
  if (stock === null) return null;
  if (stock <= 0) return { texto: "Sin stock", tono: "rojo" };
  const unidades = `${stock} ${stock === 1 ? "unidad" : "unidades"}`;
  if (stock < porVez)
    return { texto: `Sólo ${unidades}: no alcanza`, tono: "ambar" };
  return { texto: `Hay ${unidades}`, tono: "verde" };
}
