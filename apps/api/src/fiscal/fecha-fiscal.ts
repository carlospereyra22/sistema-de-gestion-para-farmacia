/** La hora en Argentina, sin quedarse corta: 22:08. */
export const horaArgentina = (date: Date) =>
  new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(Math.ceil(date.getTime() / 60_000) * 60_000);

/** El día de hoy en Argentina, en el formato de ARCA: 20261227. */
export function argentinaDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return ["year", "month", "day"]
    .map((key) => parts.find((p) => p.type === key)!.value)
    .join("");
}
