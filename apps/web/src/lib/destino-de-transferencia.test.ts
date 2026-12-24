import type { EmpresaDestino } from "@gestion/contracts";
import { describe, expect, it } from "vitest";

import { destinoElegido } from "./destino-de-transferencia";

const empresa = (id: string, ...sucursales: string[]): EmpresaDestino => ({
  id,
  name: `Empresa ${id}`,
  llevaMedicamentos: true,
  mismoCuit: null,
  motivo: null,
  sucursales: sucursales.map((s) => ({ id: s, name: `Sucursal ${s}` })),
});
const propias = [
  { id: "norte", name: "Norte" },
  { id: "sur", name: "Sur" },
];

describe("a dónde va una transferencia", () => {
  it("por defecto, a la empresa en la que se trabaja y sin sucursal puesta", () => {
    const destino = destinoElegido({
      empresaId: "",
      sucursalId: "",
      propias,
      empresas: [empresa("a", "a1")],
    });
    expect(destino.otra).toBeUndefined();
    expect(destino.sucursales).toEqual(propias);
    expect(destino.sucursal).toBeUndefined();
  });

  it("si la otra empresa tiene una sola sucursal, ya queda elegida", () => {
    const destino = destinoElegido({
      empresaId: "a",
      sucursalId: "norte",
      propias,
      empresas: [empresa("a", "a1"), empresa("b", "b1", "b2")],
    });
    expect(destino.otra?.id).toBe("a");
    expect(destino.sucursal?.id).toBe("a1");
  });

  it("con varias sucursales hay que elegir, y la de otra empresa no sirve", () => {
    const empresas = [empresa("b", "b1", "b2")];
    const elegir = (sucursalId: string) =>
      destinoElegido({ empresaId: "b", sucursalId, propias, empresas }).sucursal
        ?.id;
    expect(elegir("norte")).toBeUndefined();
    expect(elegir("b2")).toBe("b2");
  });

  it("con una sola sucursal acá va directo a la única otra empresa", () => {
    const sola = { empresaId: "", sucursalId: "", propias: [] };
    expect(
      destinoElegido({ ...sola, empresas: [empresa("a", "a1")] }),
    ).toMatchObject({ otra: { id: "a" }, sucursal: { id: "a1" } });
    // Con dos empresas la elige la persona.
    expect(
      destinoElegido({
        ...sola,
        empresas: [empresa("a", "a1"), empresa("b", "b1")],
      }).otra,
    ).toBeUndefined();
  });

  it("una empresa que dejó de ser del dueño ya no queda elegida", () => {
    expect(
      destinoElegido({
        empresaId: "vieja",
        sucursalId: "sur",
        propias,
        empresas: [empresa("a", "a1")],
      }),
    ).toMatchObject({ otra: undefined, sucursal: { id: "sur" } });
  });
});
