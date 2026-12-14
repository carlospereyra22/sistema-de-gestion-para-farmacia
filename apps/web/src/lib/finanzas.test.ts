import { describe, expect, it } from "vitest";
import {
  aCentavos,
  aCsv,
  aTextoDeImporte,
  compararCodigos,
  fechaCorta,
  hoyArgentina,
  importeParaPlanilla,
  mesDe,
  periodoLargo,
  pesos,
  siguienteCodigo,
  totalesDeLineas,
  ultimosPeriodos,
} from "./finanzas";

describe("importes de Finanzas", () => {
  it("muestra centavos como pesos sin pasar por float", () => {
    expect(pesos("123456")).toBe("$ 1.234,56");
    expect(pesos(-5n)).toBe("−$ 0,05");
    expect(pesos("90071992547409931")).toBe("$ 900.719.925.474.099,31");
    expect(pesos(null)).toBe("—");
  });

  it("pasa lo escrito a centavos y vuelve", () => {
    expect(aCentavos("1.234,5")).toBe("123450");
    expect(aCentavos("0,07")).toBe("7");
    expect(aCentavos("12")).toBe("1200");
    expect(aCentavos("")).toBe("");
    expect(aCentavos("1,234")).toBe("");
    expect(aTextoDeImporte("123450")).toBe("1.234,50");
  });

  it("deja los importes de la planilla sin separador de miles", () => {
    expect(importeParaPlanilla("123456")).toBe("1234,56");
    expect(importeParaPlanilla("-5")).toBe("-0,05");
    expect(importeParaPlanilla(null)).toBe("");
  });

  it("suma debe y haber de un asiento en carga", () => {
    expect(
      totalesDeLineas([
        { debe: "1.000", haber: "" },
        { debe: "", haber: "600" },
        { debe: "", haber: "400,5" },
      ]),
    ).toEqual({ debe: 100000n, haber: 100050n, diferencia: -50n });
  });
});

describe("fechas y períodos", () => {
  it("usa el día de Argentina", () => {
    // 02:00 UTC del 15 es todavía el 14 en Argentina.
    expect(hoyArgentina(new Date("2026-12-15T02:00:00Z"))).toBe("2026-12-14");
    expect(fechaCorta("2026-12-14")).toBe("14/12/2026");
  });

  it("arma meses hacia atrás cruzando el año", () => {
    expect(ultimosPeriodos("2026-02-10", 3)).toEqual([
      "2026-02",
      "2026-01",
      "2025-12",
    ]);
    expect(periodoLargo("2026-12")).toBe("Diciembre 2026");
    expect(mesDe("2028-02-10")).toEqual({
      desde: "2028-02-01",
      hasta: "2028-02-29",
    });
  });
});

describe("plan de cuentas", () => {
  const plan = [
    { codigo: "1" },
    { codigo: "5" },
    { codigo: "5.3" },
    { codigo: "5.3.01" },
    { codigo: "5.3.07" },
  ];

  it("propone el próximo código con el ancho de sus hermanas", () => {
    expect(siguienteCodigo("5.3", plan)).toBe("5.3.08");
    expect(siguienteCodigo(null, plan)).toBe("6");
    expect(siguienteCodigo("5.3.01", plan)).toBe("5.3.01.01");
    expect(siguienteCodigo("1", plan)).toBe("1.1");
  });

  it("ordena por número y no por texto", () => {
    expect(["1.10", "1.2", "1", "1.2.01"].sort(compararCodigos)).toEqual([
      "1",
      "1.2",
      "1.2.01",
      "1.10",
    ]);
  });
});

it("arma un CSV que Excel abre en español", () => {
  const csv = aCsv([
    ["Cuenta", "Importe"],
    ['Caja "principal"; mostrador', "1234,56"],
  ]);
  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(csv).toContain('"Caja ""principal""; mostrador";1234,56');
  expect(csv).toContain("\r\n");
});
