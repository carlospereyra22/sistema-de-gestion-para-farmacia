import {
  fechaCivilArgentina,
  importeDeAjuste,
  salidaSinSaldo,
  inicioDelDiaArgentina,
  netoDeLiquidacion,
  resumenDeCuentas,
  rolDeMedio,
  tipoDeMovimientoDeCaja,
} from "./tesoreria-reglas";
import { partesDelRecibo } from "./tesoreria-sincronizar";
import { compararCodigos } from "./contabilidad.service";
import {
  PLAN_INICIAL,
  codigoPadre,
  esImputable,
  saldoNatural,
  validarCodigo,
} from "./plan-de-cuentas";

describe("Tesorería", () => {
  it("cada medio va a su cuenta; la cuenta corriente no mueve plata", () => {
    expect(rolDeMedio("CARD")).toBe("TARJETAS");
    expect(rolDeMedio("TRANSFER")).toBe("TRANSFERENCIA");
    expect(rolDeMedio("CHECK")).toBe("TRANSFERENCIA");
    expect(rolDeMedio("MERCADO_PAGO")).toBe("MERCADO_PAGO");
    expect(rolDeMedio("CASH")).toBe("EFECTIVO");
    expect(rolDeMedio("ACCOUNT")).toBeNull();
  });

  it("los movimientos de caja se muestran según su concepto", () => {
    expect(tipoDeMovimientoDeCaja("SALE_CHANGE")).toBe("VENTA");
    expect(tipoDeMovimientoDeCaja("ACCOUNT_COLLECTION")).toBe("COBRO");
    expect(tipoDeMovimientoDeCaja("SUPPLIER_PAYMENT")).toBe("PAGO_PROVEEDOR");
    expect(tipoDeMovimientoDeCaja("MANUAL")).toBe("CAJA");
  });

  it("saldo e ingresos y egresos de hoy", () => {
    const hoy = new Date("2026-12-14T03:00:00.000Z");
    expect(
      resumenDeCuentas(
        [
          { importeMinor: 1000n, fecha: new Date("2026-12-13T20:00:00Z") },
          { importeMinor: 500n, fecha: new Date("2026-12-14T12:00:00Z") },
          { importeMinor: -200n, fecha: new Date("2026-12-14T13:00:00Z") },
        ],
        hoy,
      ),
    ).toEqual({ saldo: 1300n, ingresosHoy: 500n, egresosHoy: 200n });
  });

  it("días de Argentina", () => {
    const tarde = new Date("2026-12-15T01:30:00.000Z"); // 22:30 del 14
    expect(fechaCivilArgentina(tarde)).toBe("2026-12-14");
    expect(inicioDelDiaArgentina(tarde)).toEqual(
      new Date("2026-12-14T03:00:00.000Z"),
    );
  });

  it("liquidación: neto y validaciones", () => {
    expect(
      netoDeLiquidacion({
        brutoMinor: 1000n,
        comisionMinor: 30n,
        retencionesMinor: 20n,
      }),
    ).toBe(950n);
    expect(() =>
      netoDeLiquidacion({
        brutoMinor: 100n,
        comisionMinor: 100n,
        retencionesMinor: 0n,
      }),
    ).toThrow(/superar/);
    expect(importeDeAjuste(1000n, 900n)).toBe(-100n);
  });

  it("partes de un recibo mixto o simple", () => {
    expect(
      partesDelRecibo({
        medio: "CASH",
        importe: 1000n,
        allocations: {
          kind: "MIXED_RECEIPT",
          payments: [
            { method: "CASH", amountMinor: 400 },
            { method: "CARD", amountMinor: "600" },
          ],
        },
      }),
    ).toEqual([
      { medio: "CASH", importe: 400n },
      { medio: "CARD", importe: 600n },
    ]);
    expect(
      partesDelRecibo({ medio: "TRANSFER", importe: 50n, allocations: null }),
    ).toEqual([{ medio: "TRANSFER", importe: 50n }]);
  });
});

describe("Plan de cuentas", () => {
  it("el plan inicial es coherente: padres existentes y códigos válidos", () => {
    const codigos = new Set(PLAN_INICIAL.map((cuenta) => cuenta.codigo));
    for (const cuenta of PLAN_INICIAL) {
      const padre = codigoPadre(cuenta.codigo);
      if (padre) expect(codigos.has(padre)).toBe(true);
      expect(validarCodigo(cuenta.codigo, padre)).toBeNull();
      // Los asientos automáticos sólo usan cuentas imputables.
      if (cuenta.sistema)
        expect(esImputable(cuenta.codigo, PLAN_INICIAL)).toBe(true);
    }
    const sistemas = PLAN_INICIAL.flatMap((cuenta) => cuenta.sistema ?? []);
    expect(new Set(sistemas).size).toBe(sistemas.length);
  });

  it("valida códigos nuevos y ordena por número", () => {
    expect(validarCodigo("5.3.08", "5.3")).toBeNull();
    expect(validarCodigo("5.3.x", "5.3")).toMatch(/números/);
    expect(validarCodigo("5.4.01", "5.3")).toMatch(/empezar/);
    expect(["1.10", "1.2", "1", "2"].sort(compararCodigos)).toEqual([
      "1",
      "1.2",
      "1.10",
      "2",
    ]);
  });

  it("saldo natural según el tipo", () => {
    expect(saldoNatural("ACTIVO", 100n, 30n)).toBe(70n);
    expect(saldoNatural("PASIVO", 100n, 30n)).toBe(-70n);
    expect(saldoNatural("INGRESO", 0n, 500n)).toBe(500n);
  });
});

describe("salidas sin saldo", () => {
  it("una billetera no puede dar más de lo que tiene", () => {
    expect(
      salidaSinSaldo({
        tipo: "BILLETERA",
        nombre: "Billetera / QR",
        saldoMinor: 100000n,
        salidaMinor: 150000n,
      }),
    ).toBe(
      "Billetera / QR tiene $ 1.000,00: no alcanza para sacar $ 1.500,00. Si ya tenía plata antes de usar Tesorería, cargá su saldo inicial.",
    );
    expect(
      salidaSinSaldo({
        tipo: "TARJETAS",
        nombre: "Tarjetas",
        saldoMinor: 100000n,
        salidaMinor: 100000n,
      }),
    ).toBeNull();
  });

  it("el banco puede quedar en descubierto y la caja se controla aparte", () => {
    for (const tipo of ["BANCO", "CAJA"])
      expect(
        salidaSinSaldo({ tipo, nombre: "X", saldoMinor: 0n, salidaMinor: 1n }),
      ).toBeNull();
  });
});
