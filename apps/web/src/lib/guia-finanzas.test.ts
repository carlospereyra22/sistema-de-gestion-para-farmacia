import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ASIENTOS_SUELTOS,
  CUENTAS_DE_LA_GUIA,
  cuentasDelCierre,
  estadosDelMes,
  LIQUIDACION_DE_EJEMPLO,
  MES_DE_EJEMPLO,
  netoDeLaLiquidacion,
  saldoContable,
  saldosDelMes,
  totalDelAsiento,
} from "./guia-finanzas";

describe("ejemplos de la guía de Finanzas (SISTEMA-191)", () => {
  it("todos los asientos balancean y ninguna línea va a los dos lados", () => {
    const asientos = [
      ...MES_DE_EJEMPLO.map((paso) => paso.asiento),
      ...Object.values(ASIENTOS_SUELTOS).map((ejemplo) => ejemplo.asiento),
    ];
    for (const asiento of asientos) {
      const { debe, haber } = totalDelAsiento(asiento);
      expect(debe).toBe(haber);
      expect(debe).toBeGreaterThan(0n);
      expect(asiento.every((l) => l.debe > 0n !== l.haber > 0n)).toBe(true);
    }
  });

  it("Tesorería y Contabilidad terminan con la misma plata", () => {
    const final = saldosDelMes().at(-1)!;
    expect(final.CAJA).toBe(saldoContable("CAJA"));
    expect(final.BANCO).toBe(saldoContable("BANCOS"));
    expect(final.TARJETAS).toBe(saldoContable("TARJETAS"));
    expect(final).toEqual({
      CAJA: 2_000_000n,
      BANCO: 49_600_000n,
      TARJETAS: 0n,
    });
  });

  it("ninguna cuenta que no sea el banco queda en negativo en el camino", () => {
    for (const saldo of saldosDelMes()) {
      expect(saldo.CAJA).toBeGreaterThanOrEqual(0n);
      expect(saldo.TARJETAS).toBeGreaterThanOrEqual(0n);
    }
  });

  it("el activo es igual al pasivo más el patrimonio, con la ganancia adentro", () => {
    const estados = estadosDelMes();
    expect(estados.activo).toBe(estados.proveedores + estados.patrimonio);
    expect(estados.ganancia).toBe(4_760_000n);
  });

  it("la liquidación desarmada es la misma que la del mes", () => {
    const paso = MES_DE_EJEMPLO.at(-1)!;
    expect(paso.plata.TARJETAS).toBe(-LIQUIDACION_DE_EJEMPLO.total);
    expect(paso.plata.BANCO).toBe(netoDeLaLiquidacion);
  });

  it("el cierre de ejemplo tiene un faltante de $ 500 y deja el fondo", () => {
    expect(cuentasDelCierre()).toEqual({
      esperado: 13_500_000n,
      diferencia: -50_000n,
      retiro: 11_450_000n,
    });
  });

  it("las cuentas existen en el plan inicial con ese código, nombre y tipo", () => {
    const plan = readFileSync(
      new URL("../../../api/src/finanzas/plan-de-cuentas.ts", import.meta.url),
      "utf8",
    );
    const siglas = {
      ACTIVO: "A",
      PASIVO: "P",
      PATRIMONIO: "PN",
      INGRESO: "I",
      GASTO: "G",
    };
    for (const { codigo, nombre, tipo } of Object.values(CUENTAS_DE_LA_GUIA))
      expect(plan).toMatch(
        new RegExp(
          `codigo: "${codigo.replace(/\./g, "\\.")}",\\s*nombre: "${nombre}",\\s*tipo: ${siglas[tipo]}\\b`,
        ),
      );
  });
});
