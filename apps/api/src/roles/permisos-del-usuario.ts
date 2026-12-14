import { ForbiddenException } from "@nestjs/common";
import type { Prisma, PrismaClient } from "@prisma/client";

type Lector = Pick<PrismaClient | Prisma.TransactionClient, "userOrganization">;

/**
 * Permisos del usuario en la farmacia (SISTEMA-152). Lo usan los servicios que,
 * además del permiso para entrar, piden uno detallado según lo que se hace
 * (descontar, cambiar un precio, anular). Sin membresía activa, ninguno.
 */
export async function permisosDelUsuario(
  prisma: Lector,
  actorId: string,
  organizationId: string,
): Promise<Set<string>> {
  const membership = await prisma.userOrganization.findUnique({
    where: { userId_organizationId: { userId: actorId, organizationId } },
    select: {
      active: true,
      roles: {
        select: {
          role: {
            select: {
              permissions: {
                select: { permission: { select: { code: true } } },
              },
            },
          },
        },
      },
    },
  });
  if (!membership?.active) return new Set();
  return new Set(
    membership.roles.flatMap(({ role }) =>
      role.permissions.map(({ permission }) => permission.code),
    ),
  );
}

/** Frena con el mensaje de lo que falta; `que` completa "No tenés permiso para …". */
export function exigirPermiso(
  permisos: ReadonlySet<string>,
  code: string,
  que: string,
) {
  if (!permisos.has(code))
    throw new ForbiddenException(`No tenés permiso para ${que}.`);
}
