/**
 * Formatos de los documentos impresos (SISTEMA-124): plata en centavos sin pasar
 * por float, fechas en hora de Argentina y texto escapado para el HTML.
 */

const ZONA = "America/Argentina/Buenos_Aires";

export const escapar = (valor: string | number | null | undefined) =>
  String(valor ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

/** Texto con saltos de línea, escapado. */
export const conSaltos = (valor: string) =>
  escapar(valor).replace(/\n/g, "<br>");

/** Centavos en texto a "$ 1.234,56" sin pasar por float. */
export function pesos(minor: string | bigint): string {
  const texto = typeof minor === "bigint" ? minor.toString() : minor;
  const negativo = texto.startsWith("-");
  const digitos = (negativo ? texto.slice(1) : texto).padStart(3, "0");
  const enteros = digitos
    .slice(0, -2)
    .replace(/^0+(?=\d)/, "")
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negativo ? "- " : ""}$ ${enteros},${digitos.slice(-2)}`;
}

export const cantidad = (n: number) => new Intl.NumberFormat("es-AR").format(n);

/** "27/11/2026" en hora de Argentina; acepta un instante o una fecha civil. */
export function fecha(valor: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [a, m, d] = valor.split("-");
    return `${d}/${m}/${a}`;
  }
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(valor)) return valor;
  const instante = new Date(valor);
  if (Number.isNaN(instante.getTime())) return valor;
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: ZONA,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(instante);
}

/** "27/11/2026 15:34" en hora de Argentina. */
export function fechaHora(iso: string): string {
  const instante = new Date(iso);
  if (Number.isNaN(instante.getTime())) return iso;
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: ZONA,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(instante);
}

/** "2027-10-31" → "10/27": el vencimiento como en los envases. */
export function vencimientoCorto(valor: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(valor);
  return m ? `${m[2]}/${m[1]!.slice(2)}` : valor;
}
