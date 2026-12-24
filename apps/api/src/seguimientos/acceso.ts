import { ForbiddenException } from "@nestjs/common";

import type { PrismaService } from "../prisma/prisma.service";

export type Alcance = {
  codigos: Set<string>;
  sucursales: string[];
  nombre: string;
};

/** Permisos del usuario, las sucursales que ve y su nombre para auditoría. */
export async function alcanceDe(
  prisma: PrismaService,
  actorId: string,
  organizationId: string,
): Promise<Alcance> {
  const miembro = await prisma.userOrganization.findUnique({
    where: { userId_organizationId: { userId: actorId, organizationId } },
    include: {
      roles: {
        include: {
          role: { include: { permissions: { include: { permission: true } } } },
        },
      },
    },
  });
  if (!miembro?.active)
    throw new ForbiddenException("No tenés acceso a esta organización.");
  const codigos = new Set(
    miembro.roles.flatMap(({ role }) =>
      role.permissions.map(({ permission }) => permission.code),
    ),
  );
  const sucursales = (
    await prisma.userBranch.findMany({
      where: { userId: actorId, branch: { organizationId } },
      select: { branchId: true },
    })
  ).map(({ branchId }) => branchId);
  return { codigos, sucursales, nombre: miembro.displayName ?? "Usuario" };
}

const MENSAJES: Record<string, string> = {
  PARTY_READ:
    "No tenés permiso para ver los seguimientos de clientes. Pedíselo al dueño de la empresa.",
  PARTY_MANAGE:
    "No tenés permiso para cambiar los seguimientos de clientes. Pedíselo al dueño de la empresa.",
  ORGANIZATION_MANAGE:
    "No tenés permiso para configurar WhatsApp. Pedíselo al dueño de la empresa.",
};

export function exigir(
  alcance: Alcance,
  permiso: keyof typeof MENSAJES,
  mensaje = MENSAJES[permiso],
) {
  if (!alcance.codigos.has(permiso)) throw new ForbiddenException(mensaje);
}

/** Nombre de la farmacia para el mensaje: el del catálogo, si tiene. */
export async function nombreDeLaFarmacia(
  prisma: PrismaService,
  organizationId: string,
) {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { name: true, catalogSettings: { select: { displayName: true } } },
  });
  return org?.catalogSettings?.displayName?.trim() || org?.name || "la empresa";
}
