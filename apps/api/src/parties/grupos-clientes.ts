import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

/**
 * Grupos de clientes (SISTEMA-127, de DRO-30 de la droguería): "Clientes del
 * barrio", "Obras sociales". Se asignan al cliente y valen para todos sus
 * usuarios del catálogo; los banners de la vitrina se dirigen a uno o varios.
 */

/** Tope de grupos elegidos en un banner. */
export const MAX_GRUPOS = 50;

/** Tope de clientes que se eligen de una vez para un grupo. */
export const MAX_CLIENTES_POR_GRUPO = 2000;

/** Un banner con grupos lo ve sólo un cliente de esos grupos; sin grupos, todos. */
export function leTocaAlGrupo(
  grupos: readonly string[],
  grupo: string | null | undefined,
): boolean {
  return !grupos.length || (Boolean(grupo) && grupos.includes(grupo!));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Normaliza los grupos elegidos: sin repetir, ids válidos y con tope. */
export function gruposElegidos(
  valores: readonly string[] | null | undefined,
): string[] {
  const ids = [
    ...new Set((valores ?? []).map((id) => id.trim().toLowerCase())),
  ];
  if (ids.some((id) => !UUID.test(id)))
    throw new BadRequestException("Elegí los grupos de clientes de la lista.");
  if (ids.length > MAX_GRUPOS)
    throw new BadRequestException(
      `Podés elegir hasta ${MAX_GRUPOS} grupos de clientes.`,
    );
  return ids;
}

/** Nombre de un grupo: sin espacios de más, entre 2 y 80 letras. */
export function nombreDeGrupo(nombre: string): string {
  const limpio = nombre.trim().replace(/\s+/g, " ");
  if (limpio.length < 2)
    throw new BadRequestException("Escribí el nombre del grupo.");
  if (limpio.length > 80)
    throw new BadRequestException("El nombre del grupo lleva hasta 80 letras.");
  return limpio;
}

/** Todos los grupos elegidos tienen que ser de la farmacia y estar activos. */
export async function exigirGrupos(
  cliente: Prisma.TransactionClient,
  organizationId: string,
  ids: readonly string[],
) {
  if (!ids.length) return;
  const existen = await cliente.customerGroup.count({
    where: { id: { in: [...ids] }, organizationId, active: true },
  });
  if (existen !== ids.length)
    throw new BadRequestException(
      ids.length === 1
        ? "Ese grupo de clientes no existe o está dado de baja."
        : "Alguno de los grupos de clientes no existe o está dado de baja.",
    );
}

/** El grupo activo de un cliente (null si no tiene o está de baja). */
export async function grupoDelCliente(
  cliente: Prisma.TransactionClient,
  organizationId: string,
  customerId: string,
): Promise<string | null> {
  const encontrado = await cliente.customer.findFirst({
    where: { id: customerId, organizationId },
    select: { groupId: true, group: { select: { active: true } } },
  });
  return encontrado?.group?.active ? encontrado.groupId : null;
}
