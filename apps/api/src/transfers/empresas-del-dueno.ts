import type { EmpresaDestino, Rubro } from "@gestion/contracts";
import type { Prisma } from "@prisma/client";

import { readFiscalProfile } from "../organizations/fiscal-profile";
import { existeEnElRubro, modulosQueNoTiene } from "../organizations/modulos";
import { readTicketHeader } from "../organizations/ticket-header";
import {
  resolveSubscriptionAccess,
  type SubscriptionDates,
} from "../platform/subscription-access";

// A qué empresas se les puede transferir (SISTEMA-203): a todas las del mismo
// dueño. No hay una lista que cargar ni un rubro escrito acá: sale de quién es
// el dueño de cada una, así una empresa nueva con la misma cuenta aparece sola.

type Lector = Pick<
  Prisma.TransactionClient,
  "organization" | "userOrganization"
>;

/** Sigue siendo dueño: en la empresa y con su usuario activo. */
export const DUENO_ACTIVO = {
  active: true,
  user: { active: true },
  roles: { some: { role: { code: "OWNER" } } },
} as const satisfies Prisma.UserOrganizationWhereInput;

const FECHAS_DEL_ABONO = {
  exempt: true,
  suspendedAt: true,
  cancelledAt: true,
  trialEndsAt: true,
  paidThrough: true,
  extendedUntil: true,
} as const satisfies Prisma.OrganizationSubscriptionSelect;

/** Como la ve el usuario arriba del menú: el nombre comercial, si lo cargó. */
export const nombreDeEmpresa = (empresa: {
  name: string;
  ticketHeader?: unknown;
}) => readTicketHeader(empresa).name;

/** Si las dos facturan con el mismo CUIT; null si a alguna le falta cargarlo. */
export function mismoCuit(una: unknown, otra: unknown): boolean | null {
  const a = readFiscalProfile(una).cuit;
  const b = readFiscalProfile(otra).cuit;
  return a && b ? a === b : null;
}

/**
 * Por qué ahora no se le puede mandar mercadería; null si se puede. Lo que ya
 * está en camino se recibe igual: esto frena sólo lo nuevo.
 */
export function motivoParaNoRecibir(
  empresa: {
    rubro: Rubro;
    modulosApagados: readonly string[];
    subscription: SubscriptionDates | null;
  },
  ahora: Date,
): string | null {
  if (modulosQueNoTiene(empresa).includes("TRANSFERENCIAS"))
    return "Tiene apagado el módulo Transferencias.";
  if (
    empresa.subscription &&
    resolveSubscriptionAccess(empresa.subscription, ahora).access !== "FULL"
  )
    return "No tiene el abono al día.";
  return null;
}

/** Las otras empresas del mismo dueño; con `soloId`, nada más que esa. */
export async function empresasDelDueno(
  db: Lector,
  organizationId: string,
  soloId?: string,
): Promise<EmpresaDestino[]> {
  const duenos = await db.userOrganization.findMany({
    where: { organizationId, ...DUENO_ACTIVO },
    select: { userId: true },
  });
  if (!duenos.length) return [];
  const propia = await db.organization.findUniqueOrThrow({
    where: { id: organizationId },
    select: { fiscalProfile: true },
  });
  const empresas = await db.organization.findMany({
    where: {
      id: { not: organizationId, ...(soloId ? { equals: soloId } : {}) },
      active: true,
      userMemberships: {
        some: {
          ...DUENO_ACTIVO,
          userId: { in: duenos.map(({ userId }) => userId) },
        },
      },
    },
    select: {
      id: true,
      name: true,
      ticketHeader: true,
      rubro: true,
      modulosApagados: true,
      fiscalProfile: true,
      subscription: { select: FECHAS_DEL_ABONO },
      branches: {
        where: { active: true, deletedAt: null },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      },
    },
  });
  const ahora = new Date();
  return empresas
    .map((empresa) => ({
      id: empresa.id,
      name: nombreDeEmpresa(empresa),
      llevaMedicamentos: existeEnElRubro("MEDICAMENTOS", empresa.rubro),
      mismoCuit: mismoCuit(propia.fiscalProfile, empresa.fiscalProfile),
      motivo: motivoParaNoRecibir(empresa, ahora),
      sucursales: empresa.branches,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "es-AR"));
}
