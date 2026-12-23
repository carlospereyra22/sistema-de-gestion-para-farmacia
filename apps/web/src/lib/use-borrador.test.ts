import { expect, it } from "vitest";

import { borradorAlRecibir } from "./use-borrador";

const paraEditar = (leido: { cbu: string | null }) => ({
  cbu: leido.cbu ?? "",
});

it("sin cambios, el formulario toma lo que llega del servidor", () => {
  expect(
    borradorAlRecibir(
      { leido: undefined, borrador: undefined },
      { cbu: "1" },
      paraEditar,
    ),
  ).toEqual({ cbu: "1" });
  expect(
    borradorAlRecibir(
      { leido: { cbu: "1" }, borrador: { cbu: "1" } },
      { cbu: "2" },
      paraEditar,
    ),
  ).toEqual({ cbu: "2" });
});

it("lo escrito sin guardar no lo pisa lo que llega después (SISTEMA-194)", () => {
  expect(
    borradorAlRecibir(
      { leido: { cbu: null }, borrador: { cbu: "285" } },
      { cbu: null },
      paraEditar,
    ),
  ).toEqual({ cbu: "285" });
});
