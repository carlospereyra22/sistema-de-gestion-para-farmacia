import { describe, expect, it } from "vitest";
import {
  estadoDeResultados,
  inicioDeEjercicio,
  saldoConLado,
  situacionPatrimonial,
  type FilaContable,
} from "./finanzas";

const fila = (
  codigo: string,
  tipo: string,
  importes: Partial<
    Pick<
      FilaContable,
      "debeMinor" | "haberMinor" | "saldoDeudorMinor" | "saldoAcreedorMinor"
    >
  >,
  imputable = true,
): FilaContable => ({
  id: codigo,
  codigo,
  nombre: `Cuenta ${codigo}`,
  tipo,
  nivel: codigo.split(".").length,
  imputable,
  debeMinor: "0",
  haberMinor: "0",
  saldoDeudorMinor: "0",
  saldoAcreedorMinor: "0",
  ...importes,
});

// Venta de $ 1.000 en efectivo que costó $ 600; capital inicial $ 5.000.
const filas = [
  fila(
    "1",
    "ACTIVO",
    { debeMinor: "100000", haberMinor: "60000", saldoDeudorMinor: "540000" },
    false,
  ),
  fila("1.1", "ACTIVO", { debeMinor: "100000", saldoDeudorMinor: "600000" }),
  fila("1.2", "ACTIVO", { haberMinor: "60000", saldoAcreedorMinor: "60000" }),
  fila("3", "PATRIMONIO", { saldoAcreedorMinor: "500000" }, false),
  fila("3.1", "PATRIMONIO", { saldoAcreedorMinor: "500000" }),
  fila(
    "4",
    "INGRESO",
    { haberMinor: "100000", saldoAcreedorMinor: "100000" },
    false,
  ),
  fila("4.1", "INGRESO", {
    haberMinor: "100000",
    saldoAcreedorMinor: "100000",
  }),
  fila("5", "GASTO", { debeMinor: "60000", saldoDeudorMinor: "60000" }, false),
  fila("5.1", "GASTO", { debeMinor: "60000", saldoDeudorMinor: "60000" }),
];

describe("estados contables", () => {
  it("el estado de resultados resta gastos a ingresos del período", () => {
    const estado = estadoDeResultados(filas);
    expect(estado.ingresos.total).toBe(100000n);
    expect(estado.gastos.total).toBe(60000n);
    expect(estado.resultado).toBe(40000n);
    // Las agrupadoras se muestran pero no suman dos veces.
    expect(estado.ingresos.renglones.map((r) => r.codigo)).toEqual([
      "4",
      "4.1",
    ]);
  });

  it("la situación patrimonial cuadra con el resultado sin refundir", () => {
    const estado = situacionPatrimonial(filas, 40000n);
    expect(estado.activo.total).toBe(540000n);
    expect(estado.pasivo.total).toBe(0n);
    expect(estado.patrimonioTotal).toBe(540000n);
    expect(estado.cuadra).toBe(true);
    expect(situacionPatrimonial(filas, 0n).cuadra).toBe(false);
  });
});

it("ubica el inicio del ejercicio según su mes de cierre", () => {
  expect(inicioDeEjercicio("2026-12-14", 12)).toBe("2026-01-01");
  expect(inicioDeEjercicio("2026-12-14", 6)).toBe("2026-07-01");
  expect(inicioDeEjercicio("2026-03-10", 6)).toBe("2025-07-01");
});

it("muestra el saldo con su lado", () => {
  expect(saldoConLado("150000")).toBe("$ 1.500,00 D");
  expect(saldoConLado("-2500")).toBe("$ 25,00 A");
  expect(saldoConLado("0")).toBe("");
});

it("resta las cuentas regularizadoras: amortización acumulada y retiros del titular", () => {
  const estado = situacionPatrimonial(
    [
      fila("1.2.01.01", "ACTIVO", { saldoDeudorMinor: "100000" }),
      fila("1.2.01.90", "ACTIVO", { saldoAcreedorMinor: "30000" }),
      fila("3.1.01", "PATRIMONIO", { saldoAcreedorMinor: "100000" }),
      fila("3.1.02", "PATRIMONIO", { saldoDeudorMinor: "20000" }),
    ],
    -10000n,
  );
  expect(estado.activo.total).toBe(70000n);
  expect(
    estado.activo.renglones.find((renglon) => renglon.codigo === "1.2.01.90")
      ?.importe,
  ).toBe(-30000n);
  expect(estado.patrimonio.total).toBe(80000n);
  expect(estado.cuadra).toBe(true);
});
