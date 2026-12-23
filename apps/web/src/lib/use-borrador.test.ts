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

it("un renglón recién agregado y vacío sigue ahí si el servidor contesta lo mismo", () => {
  const cuentas = (leido: string[]) => leido;
  // Como en Cobros: los renglones vacíos no se guardan ni cuentan como cambio.
  const firma = (lista: string[]) => JSON.stringify(lista.filter(Boolean));
  const antes = { leido: ["285"], borrador: ["285", ""] };
  expect(borradorAlRecibir(antes, ["285"], cuentas, firma)).toEqual([
    "285",
    "",
  ]);
  expect(borradorAlRecibir(antes, ["285", "110"], cuentas, firma)).toEqual([
    "285",
    "110",
  ]);
});
