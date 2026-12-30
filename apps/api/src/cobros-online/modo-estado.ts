import type { Prisma } from "@prisma/client";

import type { PrismaService } from "../prisma/prisma.service";
import { entornoDeCobros } from "./entorno";

/** Cómo está la cuenta de MODO de la empresa para cobrar en la tienda. */
export type EstadoDeModo = {
  /** La plataforma la habilitó para la empresa. */
  habilitado: boolean;
  /** La cuenta conectada, o null. */
  cuenta: string | null;
  /** MODO aceptó las claves y son del entorno de este servidor. */
  anda: boolean;
  /** La empresa la prendió para la tienda. */
  enCatalogo: boolean;
  /** Qué falta para cobrar, en palabras de la empresa; null si ya se puede. */
  motivo: string | null;
};

/** Lo usan las formas de pago de la tienda y el cobro (SISTEMA-225). */
export async function estadoDeModo(
  db: Prisma.TransactionClient | PrismaService,
  organizationId: string,
): Promise<EstadoDeModo> {
  const [empresa, conexion] = await Promise.all([
    db.organization.findUnique({
      where: { id: organizationId },
      select: { modoEnabled: true },
    }),
    db.cobroConexion.findUnique({
      where: { organizationId_provider: { organizationId, provider: "MODO" } },
      select: {
        estado: true,
        entorno: true,
        cuenta: true,
        catalogEnabled: true,
      },
    }),
  ]);
  const cuenta =
    conexion && conexion.estado !== "DESCONECTADA" ? conexion.cuenta : null;
  const anda =
    conexion?.estado === "ACTIVA" && conexion.entorno === entornoDeCobros();
  const enCatalogo = Boolean(conexion?.catalogEnabled);
  return {
    habilitado: Boolean(empresa?.modoEnabled),
    cuenta,
    anda,
    enCatalogo,
    motivo: !empresa?.modoEnabled
      ? "MODO no está habilitado para la empresa."
      : !cuenta
        ? "Conectá la cuenta de MODO en Organización → Medios de cobro."
        : !anda
          ? "Volvé a conectar la cuenta de MODO en Organización → Medios de cobro."
          : !enCatalogo
            ? "Habilitá la cuenta para la tienda en Organización → Medios de cobro."
            : null,
  };
}
