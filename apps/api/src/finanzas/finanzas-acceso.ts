import { ForbiddenException } from "@nestjs/common";
import type { PrismaService } from "../prisma/prisma.service";

/** Permisos de Finanzas (SISTEMA-151). */
export type PermisoFinanzas =
  "TREASURY_READ" | "TREASURY_MANAGE" | "ACCOUNTING_READ" | "ACCOUNTING_MANAGE";

export type AccesoFinanzas = {
  actorId: string;
  codes: Set<string>;
  nombre: string;
  /** Sucursales activas asignadas: para operar una caja hay que tener la suya. */
  sucursales: Set<string>;
};

/** Miembro activo de la farmacia, con sus permisos, nombre y sucursales. */
export async function accesoFinanzas(
  prisma: PrismaService,
  actorId: string,
  organizationId: string,
): Promise<AccesoFinanzas> {
  const member = await prisma.userOrganization.findUnique({
    where: { userId_organizationId: { userId: actorId, organizationId } },
    include: {
      roles: {
        include: {
          role: { include: { permissions: { include: { permission: true } } } },
        },
      },
      user: { select: { active: true, email: true } },
    },
  });
  if (!member?.active || !member.user.active)
    throw new ForbiddenException("No tenés acceso a esta organización.");
  const sucursales = await prisma.userBranch.findMany({
    where: {
      userId: actorId,
      branch: { organizationId, active: true, deletedAt: null },
    },
    select: { branchId: true },
  });
  return {
    actorId,
    codes: new Set(
      member.roles.flatMap(({ role }) =>
        role.permissions.map(({ permission }) => permission.code),
      ),
    ),
    nombre: (member.displayName?.trim() || member.user.email).slice(0, 160),
    sucursales: new Set(sucursales.map(({ branchId }) => branchId)),
  };
}

const MENSAJES: Record<PermisoFinanzas, string> = {
  TREASURY_READ: "No tenés permiso para ver Tesorería.",
  TREASURY_MANAGE: "No tenés permiso para operar Tesorería.",
  ACCOUNTING_READ: "No tenés permiso para ver Contabilidad.",
  ACCOUNTING_MANAGE: "No tenés permiso para operar Contabilidad.",
};

/** Exige alguno de los permisos. */
export function exigir(
  acceso: AccesoFinanzas,
  ...permisos: PermisoFinanzas[]
): void {
  if (!permisos.some((permiso) => acceso.codes.has(permiso)))
    throw new ForbiddenException(MENSAJES[permisos[0] ?? "TREASURY_READ"]);
}
