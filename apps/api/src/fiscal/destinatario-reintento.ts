import type { SaleFiscalOptions } from "@gestion/contracts";
import type { Prisma } from "@prisma/client";

import { obj, str } from "./arca-soap";
import { fiscalRecipient } from "./fiscal-recipient";
import { saleFiscalRecipient } from "./sale-fiscal-options";

/**
 * Destinatario de una factura que se vuelve a emitir (SISTEMA-129).
 *
 * - Con `opciones` (se eligió a quién facturar, como al vender): el cliente
 *   de la venta con sus datos de hoy, o consumidor final con nombre y DNI/CUIT.
 * - Sin opciones: si salió a nombre del cliente de la venta, se toman sus
 *   datos fiscales de hoy (corregir el CUIT y reintentar alcanza; por ejemplo
 *   el rechazo 10069 de ARCA, "DocNro igual al del emisor"). Si salió a
 *   consumidor final con datos cargados a mano, no cambia.
 *
 * Null cuando no hay nada que actualizar. Lanza si los datos no son válidos,
 * con el mismo mensaje que al vender.
 */
export async function destinatarioParaReintento(
  tx: Prisma.TransactionClient,
  organizationId: string,
  customerId: string | null,
  snapshot: Prisma.JsonValue | null,
  opciones?: SaleFiscalOptions,
) {
  const cliente = customerId
    ? await tx.customer.findFirst({
        where: { id: customerId, organizationId },
        select: {
          name: true,
          billingName: true,
          billingVatCondition: true,
          billingTaxId: true,
          document: true,
          billingAddress: true,
          billingCity: true,
          billingProvince: true,
        },
      })
    : null;
  const anterior = obj(obj(snapshot).recipient);
  let actual: ReturnType<typeof fiscalRecipient>;
  if (opciones) actual = saleFiscalRecipient(cliente, opciones);
  else {
    if (!cliente) return null;
    // Salió a nombre del cliente: el mismo nombre que su ficha.
    if (str(anterior.name) !== (cliente.billingName || cliente.name))
      return null;
    actual = fiscalRecipient(cliente);
  }
  return {
    recipient: actual,
    snapshot: {
      ...obj(snapshot),
      recipient: { ...anterior, ...actual },
    } as Prisma.InputJsonObject,
  };
}
