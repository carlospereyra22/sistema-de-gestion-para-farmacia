import { expect, it } from "vitest";

import { leerPlazos } from "./plazos-de-proveedor";

const fila = (dias: string) => ({
  tipo: "PRODUCTO" as const,
  id: "p",
  nombre: "Leche",
  dias,
});

it("lee los días escritos y avisa cuál falta (SISTEMA-204)", () => {
  expect(leerPlazos([fila("0")])).toEqual({
    plazos: [{ ...fila("0"), dias: 0 }],
  });
  for (const mal of ["", " ", "3651"])
    expect(leerPlazos([fila(mal)])).toEqual({
      error: "Escribí los días de «Leche» (de 0 a 3650).",
    });
});
