import type { Prisma } from "@prisma/client";

/**
 * Permisos ajustados por persona (SISTEMA-152, pedido del usuario): un cajero
 * de confianza puede tener más permisos que los demás cajeros y seguir siendo
 * Cajero. Se guarda la diferencia con su rol (lo agregado y lo quitado) en un
 * rol `personal`; sus permisos se recalculan cuando cambia el rol base.
 */
export function permisosEfectivos(
  base: readonly string[],
  agregados: readonly string[],
  quitados: readonly string[],
): string[] {
  const fuera = new Set(quitados);
  return [...new Set([...base, ...agregados])]
    .filter((codigo) => !fuera.has(codigo))
    .sort();
}

/** La diferencia entre lo que trae el rol y lo que se eligió para la persona. */
export function ajustesDesde(
  base: readonly string[],
  elegidos: readonly string[],
): { agregados: string[]; quitados: string[] } {
  const enBase = new Set(base);
  const enElegidos = new Set(elegidos);
  return {
    agregados: [...enElegidos].filter((codigo) => !enBase.has(codigo)).sort(),
    quitados: [...enBase].filter((codigo) => !enElegidos.has(codigo)).sort(),
  };
}

/** Deja el rol con exactamente esos permisos. */
export async function fijarPermisos(
  tx: Prisma.TransactionClient,
  roleId: string,
  codigos: readonly string[],
) {
  const permisos = await tx.permission.findMany({
    where: { code: { in: [...codigos] } },
    select: { id: true },
  });
  await tx.rolePermission.deleteMany({ where: { roleId } });
  await tx.rolePermission.createMany({
    data: permisos.map(({ id }) => ({ roleId, permissionId: id })),
  });
}

/** Cambió el rol base: cada persona ajustada recibe el cambio, menos lo suyo. */
export async function recalcularPersonales(
  tx: Prisma.TransactionClient,
  baseRoleId: string,
) {
  const [base, personales] = await Promise.all([
    tx.rolePermission.findMany({
      where: { roleId: baseRoleId },
      select: { permission: { select: { code: true } } },
    }),
    tx.role.findMany({
      where: { basadoEnId: baseRoleId, personal: true },
      select: { id: true, agregados: true, quitados: true },
    }),
  ]);
  const codigosBase = base.map(({ permission }) => permission.code);
  for (const personal of personales)
    await fijarPermisos(
      tx,
      personal.id,
      permisosEfectivos(codigosBase, personal.agregados, personal.quitados),
    );
}
