import type { RoleListItem, UserListItem } from "./api";

/**
 * Reglas de la pantalla de Usuarios sobre el rol de dueño. Son sólo una ayuda
 * visual: la API rechaza igual cualquier cambio no permitido (SISTEMA-90).
 */
export function esDueno(item: Pick<UserListItem, "roles" | "active">) {
  return item.active && item.roles.some(({ role }) => role.code === "OWNER");
}

/** ¿Quien usa el sistema es dueño de la farmacia? */
export function soyDueno(users: readonly UserListItem[]): boolean {
  const yo = users.find(({ isCurrentUser }) => isCurrentUser);
  return yo ? esDueno(yo) : false;
}

/**
 * Sólo un dueño puede dar o quitar el rol de dueño y cambiar los roles,
 * sucursales, estado o contraseña de otro dueño.
 */
export function bloqueoDeDueno(
  users: readonly UserListItem[],
  editando: UserListItem | undefined,
): { accesoBloqueado: boolean; rolDuenoBloqueado: boolean } {
  const actorDueno = soyDueno(users);
  return {
    accesoBloqueado: !actorDueno && Boolean(editando && esDueno(editando)),
    rolDuenoBloqueado: !actorDueno,
  };
}

/**
 * Si desde la tarjeta se pueden ajustar los permisos de esta persona: las
 * mismas condiciones que en el formulario (un solo rol que no sea dueño ni
 * contador, no es uno mismo y, si es dueño, sólo otro dueño).
 */
export function sePuedenAjustarPermisos(
  item: UserListItem,
  users: readonly UserListItem[],
  rolesConPermisos: readonly RoleListItem[],
): boolean {
  if (item.isCurrentUser || item.roles.length !== 1) return false;
  if (bloqueoDeDueno(users, item).accesoBloqueado) return false;
  const rol = rolesConPermisos.find(({ id }) => id === item.roles[0]!.role.id);
  return Boolean(
    rol &&
    rol.code !== "OWNER" &&
    !["CONTADOR", "CONTADOR_LECTURA"].includes(rol.code),
  );
}
