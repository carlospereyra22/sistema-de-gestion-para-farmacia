import { describe, expect, it } from "vitest";

import {
  cambiarPermiso,
  NECESITA,
  textoDeLaCascada,
} from "./permisos-en-cascada";
import { rolePermissionCodes } from "./role-permissions";

describe("permisos en cascada (SISTEMA-163)", () => {
  it("dar Crear y editar compras marca ver compras, productos y proveedores", () => {
    const cambio = cambiarPermiso([], "PURCHASE_MANAGE", true);
    expect(cambio.codigos).toEqual(
      expect.arrayContaining([
        "PURCHASE_MANAGE",
        "PURCHASE_READ",
        "CATALOG_READ",
        "PARTY_READ",
      ]),
    );
    expect(cambio.agregados).not.toContain("PURCHASE_MANAGE");
  });

  it("recibir mercadería no obliga a ver los costos de las compras", () => {
    const { codigos } = cambiarPermiso([], "PURCHASE_RECEIVE", true);
    expect(codigos).toContain("INVENTORY_READ");
    expect(codigos).not.toContain("PURCHASE_READ");
  });

  it.each(["FISCAL_MANAGE", "MERCADO_PAGO_MANAGE"])(
    "%s marca ver Organización, que es donde se configura",
    (codigo) => {
      expect(cambiarPermiso([], codigo, true).codigos).toContain(
        "ORGANIZATION_READ",
      );
    },
  );

  it("no repite lo que ya estaba marcado", () => {
    const cambio = cambiarPermiso(["CATALOG_READ"], "INVENTORY_READ", true);
    expect(cambio.agregados).toEqual([]);
  });

  it("sacar Ver productos saca lo que dependía de él, también indirecto", () => {
    const cambio = cambiarPermiso(
      [
        "CATALOG_READ",
        "INVENTORY_READ",
        "INVENTORY_ADJUST",
        "SALE_READ",
        "SALE_MANAGE",
        "SALE_DISCOUNT",
        "USER_READ",
      ],
      "CATALOG_READ",
      false,
    );
    expect(cambio.codigos).toEqual(["SALE_READ", "USER_READ"]);
    expect(cambio.quitados).toEqual(
      expect.arrayContaining([
        "INVENTORY_READ",
        "INVENTORY_ADJUST",
        "SALE_MANAGE",
        "SALE_DISCOUNT",
      ]),
    );
  });

  it("sólo nombra permisos que existen", () => {
    const existentes = new Set([
      ...rolePermissionCodes,
      "TREASURY_MANAGE",
      "ACCOUNTING_READ",
      "ACCOUNTING_MANAGE",
    ]);
    for (const [permiso, necesita] of Object.entries(NECESITA)) {
      expect(existentes.has(permiso)).toBe(true);
      for (const n of necesita) expect(existentes.has(n)).toBe(true);
    }
  });

  it("explica lo que se marcó o sacó solo", () => {
    expect(
      textoDeLaCascada(
        { agregados: ["A", "B"], quitados: [] },
        (c) => `Permiso ${c}`,
      ),
    ).toBe("También se marcaron, porque lo necesita: Permiso A y Permiso B.");
    expect(textoDeLaCascada({ agregados: [], quitados: ["A"] }, (c) => c)).toBe(
      "También se sacó, porque dependía de ese: A.",
    );
    expect(textoDeLaCascada({ agregados: [], quitados: [] }, (c) => c)).toBe(
      "",
    );
  });
});
