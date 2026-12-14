import { describe, expect, it } from "vitest";

import { equipoDeLaFarmacia } from "./platform-equipo";

const sucursal = (id: string, name: string, code = id.toUpperCase()) => ({
  id,
  name,
  code,
  active: true,
});
const usuario = (
  id: string,
  rol: string,
  branchIds: string[],
): Parameters<typeof equipoDeLaFarmacia>[0]["users"][number] => ({
  id,
  email: `${id}@farmacia.com`,
  active: true,
  displayName: null,
  mustChangePassword: false,
  branchIds,
  roles: [{ code: rol, name: rol }],
});

describe("dueño, sucursales y usuarios (SISTEMA-152)", () => {
  const equipo = equipoDeLaFarmacia({
    branches: [
      sucursal("norte", "Norte"),
      sucursal("central", "Casa Central", "PRINCIPAL"),
    ],
    users: [
      usuario("duena", "OWNER", ["central", "norte"]),
      usuario("caja1", "CAJERO", ["central"]),
      usuario("caja2", "CAJERO", ["norte"]),
      usuario("deposito", "ENCARGADO", ["central", "norte"]),
      usuario("suelto", "EMPLEADO", []),
      usuario("contador", "CONTADOR_LECTURA", []),
    ],
  });

  it("el dueño va arriba una sola vez", () => {
    expect(equipo.duenos.map(({ id }) => id)).toEqual(["duena"]);
  });

  it("cada sucursal con sus usuarios, la principal primero", () => {
    expect(
      equipo.sucursales.map(({ sucursal, usuarios }) => [
        sucursal.name,
        usuarios.map(({ usuario }) => usuario.id),
      ]),
    ).toEqual([
      ["Casa Central", ["caja1", "deposito"]],
      ["Norte", ["caja2", "deposito"]],
    ]);
  });

  it("quien pasa mercadería entre sucursales aparece en cada una", () => {
    const enCentral = equipo.sucursales[0]!.usuarios.find(
      ({ usuario: u }) => u.id === "deposito",
    );
    expect(enCentral?.tambienEn).toEqual(["Norte"]);
  });

  it("separa a quien no tiene ninguna sucursal", () => {
    expect(equipo.sinSucursal.map(({ id }) => id)).toEqual(["suelto"]);
  });

  it("el contador va aparte: es un acceso externo, no un usuario de sucursal", () => {
    expect(equipo.contadores.map(({ id }) => id)).toEqual(["contador"]);
    expect(equipo.sinSucursal.map(({ id }) => id)).toEqual(["suelto"]);
  });
});
