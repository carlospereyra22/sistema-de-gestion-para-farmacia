import { aCsv } from "./finanzas";

/** Contactos del catálogo online (SISTEMA-189): textos y archivo para bajar. */

export const fechaDeContacto = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date(iso));

/**
 * Los mails, para Excel. Los escribe cualquiera desde la página pública: lo que
 * la planilla tomaría como fórmula (= + - @) va como texto.
 */
export const mailsEnCsv = (mails: readonly { mail: string; fecha: string }[]) =>
  aCsv([
    ["Mail", "Fecha"],
    ...mails.map(({ mail, fecha }) => [
      /^[=+\-@]/.test(mail) ? `'${mail}` : mail,
      fechaDeContacto(fecha),
    ]),
  ]);
