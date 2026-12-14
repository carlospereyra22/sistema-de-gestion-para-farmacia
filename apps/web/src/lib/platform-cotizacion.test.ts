import { describe, expect, it } from "vitest";

import { conDescuento, cotizar, textoDePromocion } from "./platform-cotizacion";

// Importes del folleto de diciembre 2026; los reales se cargan en Planes.
const gestion = {
  name: "Gestión",
  baseMinor: "10000000",
  extraUserMinor: "1000000",
  extraBranchMinor: "6000000",
  secondBranchMinor: "8000000",
  includedUsers: 3,
  includedBranches: 1,
  usersPerExtraBranch: 3,
};

describe("cotizar", () => {
  it("una sucursal y tres usuarios es el plan solo", () => {
    const cotizacion = cotizar(gestion, { sucursales: 1, usuarios: 3 });
    expect(cotizacion.totalMinor).toBe("10000000");
    expect(cotizacion.filas).toHaveLength(1);
  });

  it("arma la planilla: 3 sucursales = $240.000", () => {
    const cotizacion = cotizar(gestion, { sucursales: 3, usuarios: 9 });
    expect(cotizacion.totalMinor).toBe("24000000");
    expect(cotizacion.filas.map(({ concepto }) => concepto)).toEqual([
      "Plan Gestión",
      "2ª sucursal",
      "3ª sucursal en adelante",
    ]);
    expect(cotizacion.usuariosIncluidos).toBe(9);
  });

  it("cobra los usuarios por encima de los incluidos", () => {
    const cotizacion = cotizar(gestion, { sucursales: 2, usuarios: 8 });
    expect(cotizacion.usuariosExtra).toBe(2);
    expect(cotizacion.totalMinor).toBe("20000000");
    expect(cotizacion.filas.at(-1)).toEqual({
      concepto: "Usuarios adicionales",
      detalle: "2 usuarios",
      importeMinor: "2000000",
    });
  });

  it("sin precio de 2ª sucursal todas van juntas (plan Estándar)", () => {
    const cotizacion = cotizar(
      { ...gestion, secondBranchMinor: null, usersPerExtraBranch: 0 },
      { sucursales: 3, usuarios: 3 },
    );
    expect(cotizacion.filas.map(({ concepto }) => concepto)).toEqual([
      "Plan Gestión",
      "Sucursales adicionales",
    ]);
  });
});

describe("promoción", () => {
  it("50% menos redondeando hacia abajo", () => {
    expect(conDescuento("24000001", 50)).toBe("12000000");
    expect(conDescuento("24000000", 0)).toBe("24000000");
  });

  it("describe la promoción vigente", () => {
    expect(
      textoDePromocion({
        trialDays: 30,
        discountPercent: 50,
        discountedCharges: 1,
      }),
    ).toBe("30 días gratis y 50% menos en el 2º mes");
    expect(
      textoDePromocion({
        trialDays: 0,
        discountPercent: 0,
        discountedCharges: 0,
      }),
    ).toBe("Sin promoción");
  });
});
