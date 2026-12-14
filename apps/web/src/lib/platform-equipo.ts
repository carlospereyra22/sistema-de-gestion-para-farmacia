import type { PlatformOrganizationDetail } from "./platform-api";

type Usuario = PlatformOrganizationDetail["users"][number];
type Sucursal = PlatformOrganizationDetail["branches"][number];

export type EquipoDeLaFarmacia = {
  /** Los dueños ven todas las sucursales: van arriba, una sola vez. */
  duenos: Usuario[];
  sucursales: {
    sucursal: Sucursal;
    /** Usuarios con acceso a esta sucursal; `tambienEn`, las otras que ve. */
    usuarios: { usuario: Usuario; tambienEn: string[] }[];
  }[];
  /** Usuarios que no tienen ninguna sucursal asignada. */
  sinSucursal: Usuario[];
  /** El contador entra por link: acceso externo, no es de ninguna sucursal. */
  contadores: Usuario[];
};

const CODIGOS_CONTADOR = ["CONTADOR", "CONTADOR_LECTURA"];
const esContador = (usuario: Usuario) =>
  usuario.roles.some(({ code }) => CODIGOS_CONTADOR.includes(code));

const esDueno = (usuario: Usuario) =>
  usuario.roles.some(({ code }) => code === "OWNER");

/**
 * La farmacia como la piensa el dueño (SISTEMA-152, pedido de Carlos): el
 * dueño, y debajo cada sucursal con sus usuarios. Cada usuario ve sólo sus
 * sucursales; quien pasa mercadería entre sucursales aparece en cada una.
 */
export function equipoDeLaFarmacia(
  detalle: Pick<PlatformOrganizationDetail, "users" | "branches">,
): EquipoDeLaFarmacia {
  const nombres = new Map(
    detalle.branches.map((sucursal) => [sucursal.id, sucursal.name]),
  );
  const resto = detalle.users.filter(
    (usuario) => !esDueno(usuario) && !esContador(usuario),
  );
  const ordenadas = [...detalle.branches].sort(
    (a, b) =>
      Number(b.code === "PRINCIPAL") - Number(a.code === "PRINCIPAL") ||
      Number(b.active) - Number(a.active) ||
      a.name.localeCompare(b.name, "es-AR"),
  );
  return {
    duenos: detalle.users.filter(esDueno),
    sucursales: ordenadas.map((sucursal) => ({
      sucursal,
      usuarios: resto
        .filter((usuario) => usuario.branchIds?.includes(sucursal.id))
        .map((usuario) => ({
          usuario,
          tambienEn: (usuario.branchIds ?? [])
            .filter((id) => id !== sucursal.id)
            .flatMap((id) => nombres.get(id) ?? []),
        })),
    })),
    sinSucursal: resto.filter((usuario) => !usuario.branchIds?.length),
    contadores: detalle.users.filter(
      (usuario) => esContador(usuario) && !esDueno(usuario),
    ),
  };
}
