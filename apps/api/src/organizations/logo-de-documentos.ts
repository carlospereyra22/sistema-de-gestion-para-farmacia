import { readTicketHeader } from "./ticket-header";

/**
 * El logo de los documentos A4, los comprobantes del catálogo y las etiquetas:
 * el propio del Comprobante A4 y, si no tiene, el mismo de los tickets y la
 * cabecera (SISTEMA-208, pedido del usuario: no cargar dos veces el mismo).
 */
export function logoDeDocumentos(organizacion: {
  documentLogo: Uint8Array | null;
  ticketHeader: unknown;
}): string | null {
  return organizacion.documentLogo
    ? `data:image/jpeg;base64,${Buffer.from(organizacion.documentLogo).toString("base64")}`
    : (readTicketHeader({ name: "", ticketHeader: organizacion.ticketHeader })
        .logoImage ?? null);
}
