import type { Prisma } from "@prisma/client";

import { estadoDeModo } from "../cobros-online/modo-estado";
import type { PrismaService } from "../prisma/prisma.service";
import {
  formasDisponibles,
  type CuentasDeCobro,
  type DatosDeTransferencia,
  type EstadoMercadoPago,
} from "./catalogo-formas-pago";

type Db = Prisma.TransactionClient | PrismaService;

/** Los interruptores de CatalogSettings que usan las reglas de pago (SISTEMA-179). */
export const COLUMNAS_DE_PAGO = {
  cashEnabled: true,
  // En qué entregas vale el efectivo (SISTEMA-182).
  cashDeliveryEnabled: true,
  cashPickupEnabled: true,
  transferEnabled: true,
  cardEnabled: true,
  mercadoPagoEnabled: true,
  modoEnabled: true,
} as const;

export type InterruptoresDePago = {
  cashEnabled: boolean;
  cashDeliveryEnabled: boolean;
  cashPickupEnabled: boolean;
  transferEnabled: boolean;
  cardEnabled: boolean;
  mercadoPagoEnabled: boolean;
  modoEnabled: boolean;
};

/** Las cuentas para transferir de la farmacia, en el orden que eligió. */
export async function cuentasDeTransferencia(
  db: Db,
  organizationId: string,
): Promise<DatosDeTransferencia[]> {
  const cuentas = await db.catalogTransferAccount.findMany({
    where: { organizationId },
    orderBy: { position: "asc" },
  });
  return cuentas.map((cuenta) => ({
    cbu: cuenta.cbu,
    alias: cuenta.alias,
    titular: cuenta.holder,
    cuit: cuenta.cuit,
    banco: cuenta.bank,
    nota: cuenta.note,
  }));
}

/**
 * Cómo está la cuenta de Mercado Pago de la farmacia, para ofrecer tarjeta y
 * billetera en el catálogo.
 */
export async function estadoMercadoPago(
  db: Db,
  organizationId: string,
): Promise<EstadoMercadoPago> {
  const [organizacion, conexion] = await Promise.all([
    db.organization.findUnique({
      where: { id: organizationId },
      select: { mercadoPagoEnabled: true },
    }),
    db.mercadoPagoConexion.findUnique({
      where: { organizationId },
      select: { estado: true, publicKey: true, catalogEnabled: true },
    }),
  ]);
  return {
    habilitado: organizacion?.mercadoPagoEnabled ?? false,
    conectada: conexion?.estado === "ACTIVA",
    conClavePublica: Boolean(conexion?.publicKey),
    enCatalogo: Boolean(conexion?.catalogEnabled),
  };
}

/** Las cuentas con las que la empresa puede cobrar online. */
export async function cuentasDeCobro(
  db: Db,
  organizationId: string,
): Promise<CuentasDeCobro> {
  const [mercadoPago, modo] = await Promise.all([
    estadoMercadoPago(db, organizationId),
    estadoDeModo(db, organizationId),
  ]);
  return { mercadoPago, modo };
}

/** Las formas de pago que hoy se pueden usar en el catálogo de la farmacia. */
export async function formasDelCatalogo(
  db: Db,
  organizationId: string,
  interruptores: InterruptoresDePago,
) {
  const [cuentas, deCobro] = await Promise.all([
    interruptores.transferEnabled
      ? db.catalogTransferAccount.count({ where: { organizationId } })
      : Promise.resolve(0),
    cuentasDeCobro(db, organizationId),
  ]);
  return formasDisponibles(
    { ...interruptores, cuentasDeTransferencia: cuentas },
    deCobro,
  );
}
