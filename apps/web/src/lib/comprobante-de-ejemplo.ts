import type { ThermalTicket } from "@gestion/contracts";
import type { TicketHeaderSettings } from "./api";

/**
 * Comprobante inventado para las vistas previas de Configuración → Tickets: el
 * ticket y la hoja A4 muestran la misma venta, con los datos del comercio que se
 * están editando (SISTEMA-191).
 */

const unir = (partes: readonly string[], separador: string) =>
  partes.filter(Boolean).join(separador);

/** Los datos del encabezado, armados igual que en un ticket de verdad. */
export function comercioDelEncabezado(
  datos: TicketHeaderSettings,
): ThermalTicket["store"] {
  return {
    name: datos.name.trim() || "Nombre del comercio",
    address: unir(
      [
        datos.address.trim(),
        unir([datos.city.trim(), datos.province.trim()], ", "),
      ],
      " · ",
    ),
    contact: unir(
      [
        datos.taxId.trim() ? `CUIT ${datos.taxId.trim()}` : "",
        datos.phone.trim() ? `Tel. ${datos.phone.trim()}` : "",
      ],
      " · ",
    ),
    ...(datos.logoRaster ? { logoRaster: datos.logoRaster } : {}),
  };
}

const RENGLONES = [
  { name: "Producto de ejemplo x 20 unidades", quantity: 2, precio: 450000n },
  { name: "Crema hidratante 200 ml", quantity: 1, precio: 690000n },
  { name: "Alcohol en gel 250 ml", quantity: 3, precio: 210000n },
] as const;
const DESCUENTO = 120000n;

export function comprobanteDeEjemplo(
  store: ThermalTicket["store"],
  fecha: string,
): ThermalTicket {
  const items = RENGLONES.map(({ name, quantity, precio }) => ({
    name,
    quantity,
    unitPriceMinor: precio.toString(),
    amountMinor: (precio * BigInt(quantity)).toString(),
  }));
  const subtotal = items.reduce(
    (suma, item) => suma + BigInt(item.amountMinor),
    0n,
  );
  const total = (subtotal - DESCUENTO).toString();
  return {
    kind: "sale",
    id: "muestra",
    number: "MUESTRA",
    date: fecha,
    store,
    branch: "Casa Central",
    cashier: "Vendedor",
    customer: "Consumidor final",
    items,
    subtotalMinor: subtotal.toString(),
    discountMinor: DESCUENTO.toString(),
    totalMinor: total,
    payments: [{ method: "CASH", amountMinor: total }],
  };
}
