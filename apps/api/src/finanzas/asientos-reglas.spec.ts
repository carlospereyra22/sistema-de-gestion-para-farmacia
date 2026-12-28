import {
  asientoDeAjusteDeCuenta,
  asientoDeAjusteDeStock,
  asientoDeCobro,
  asientoDeDevolucion,
  asientoDeDiferenciaDeCaja,
  asientoDeLiquidacionMp,
  asientoDeMovimientoDeCaja,
  asientoDeOperacion,
  asientoDePagoProveedor,
  asientoDeRefundicion,
  asientoDeVenta,
  asientoEntreEmpresas,
  balanceado,
  consolidar,
  debe,
  ejercicioDeFecha,
  haber,
  rangoDeEjercicio,
  rangoDePeriodo,
  revertir,
  totales,
  validarAsientoManual,
  type LineaAsiento,
} from "./asientos-reglas";

const caja = { sistema: "CAJA" as const };
const tarjetas = { sistema: "TARJETAS" as const };
const banco = { id: "banco" };
const nombre = (linea: LineaAsiento) =>
  "id" in linea.cuenta ? linea.cuenta.id : linea.cuenta.sistema;
const resumen = (lineas: LineaAsiento[]) =>
  lineas.map(
    (l) =>
      `${nombre(l)} ${l.debeMinor ? `D${l.debeMinor}` : `H${l.haberMinor}`}`,
  );

describe("asientos automáticos", () => {
  it("venta mixta: cobros al debe, ventas al haber y el costo aparte", () => {
    const lineas = asientoDeVenta({
      totalMinor: 10000n,
      pagos: [
        { cuenta: caja, importeMinor: 6000n },
        { cuenta: tarjetas, importeMinor: 3000n },
      ],
      cuentaCorrienteMinor: 1000n,
      costoMinor: 4000n,
    });
    expect(balanceado(lineas)).toBe(true);
    expect(resumen(lineas)).toEqual([
      "CAJA D6000",
      "TARJETAS D3000",
      "DEUDORES D1000",
      "CMV D4000",
      "VENTAS H10000",
      "MERCADERIAS H4000",
    ]);
  });

  it("venta sin costo no lleva CMV y un cobro corto queda en deudores", () => {
    const lineas = asientoDeVenta({
      totalMinor: 5000n,
      pagos: [{ cuenta: caja, importeMinor: 4000n }],
      cuentaCorrienteMinor: 0n,
      costoMinor: 0n,
    });
    expect(balanceado(lineas)).toBe(true);
    expect(resumen(lineas)).toEqual([
      "CAJA D4000",
      "DEUDORES D1000",
      "VENTAS H5000",
    ]);
  });

  it("la anulación es el asiento al revés", () => {
    const venta = asientoDeVenta({
      totalMinor: 2000n,
      pagos: [{ cuenta: caja, importeMinor: 2000n }],
      cuentaCorrienteMinor: 0n,
      costoMinor: 500n,
    });
    const anulacion = revertir(venta);
    expect(balanceado(anulacion)).toBe(true);
    expect(resumen(anulacion)).toEqual([
      "VENTAS D2000",
      "MERCADERIAS D500",
      "CAJA H2000",
      "CMV H500",
    ]);
  });

  it("cobro de cuenta corriente baja deudores", () => {
    expect(
      resumen(
        asientoDeCobro([
          { cuenta: caja, importeMinor: 300n },
          { cuenta: banco, importeMinor: 700n },
        ]),
      ),
    ).toEqual(["CAJA D300", "banco D700", "DEUDORES H1000"]);
  });

  it("ajustes de cuenta corriente van contra su cuenta", () => {
    expect(resumen(asientoDeAjusteDeCuenta("DEBIT", 100n))).toEqual([
      "DEUDORES D100",
      "AJUSTES_CC H100",
    ]);
    expect(resumen(asientoDeAjusteDeCuenta("CREDIT", 100n))).toEqual([
      "AJUSTES_CC D100",
      "DEUDORES H100",
    ]);
  });

  it("nota de crédito: devolución en plata, resto a deudores y repuesto al stock", () => {
    const lineas = asientoDeDevolucion({
      totalMinor: 1000n,
      reintegro: { cuenta: caja, importeMinor: 600n },
      costoRepuestoMinor: 300n,
    });
    expect(balanceado(lineas)).toBe(true);
    expect(resumen(lineas)).toEqual([
      "DEVOLUCIONES D1000",
      "MERCADERIAS D300",
      "CAJA H600",
      "DEUDORES H400",
      "CMV H300",
    ]);
  });

  it("pago a proveedor, movimiento de caja y diferencias", () => {
    expect(resumen(asientoDePagoProveedor(banco, 900n))).toEqual([
      "PROVEEDORES D900",
      "banco H900",
    ]);
    expect(resumen(asientoDeMovimientoDeCaja(caja, "OUT", 50n))).toEqual([
      "GASTOS_GENERALES D50",
      "CAJA H50",
    ]);
    expect(resumen(asientoDeDiferenciaDeCaja(caja, -80n))).toEqual([
      "DIFERENCIAS_CAJA D80",
      "CAJA H80",
    ]);
    expect(resumen(asientoDeDiferenciaDeCaja(caja, 80n))).toEqual([
      "CAJA D80",
      "DIFERENCIAS_CAJA H80",
    ]);
  });

  it("ajuste de stock: la baja es un gasto y lo que se repone, al revés", () => {
    expect(resumen(asientoDeAjusteDeStock(-500n))).toEqual([
      "MERMAS D500",
      "MERCADERIAS H500",
    ]);
    expect(resumen(asientoDeAjusteDeStock(500n))).toEqual([
      "MERCADERIAS D500",
      "MERMAS H500",
    ]);
  });

  it("mercadería entre empresas: al costo, sin ganancia y lo mismo en las dos", () => {
    const envia = asientoEntreEmpresas("ENVIA", 4000n);
    const recibe = asientoEntreEmpresas("RECIBE", 4000n);
    expect(resumen(envia)).toEqual([
      "CREDITOS_EMPRESAS D4000",
      "MERCADERIAS H4000",
    ]);
    expect(resumen(recibe)).toEqual([
      "MERCADERIAS D4000",
      "DEUDAS_EMPRESAS H4000",
    ]);
    expect([envia, recibe].every(balanceado)).toBe(true);
  });

  it("liquidación de tarjetas: neto al banco, comisión y retenciones", () => {
    const lineas = asientoDeOperacion({
      tipo: "LIQUIDACION",
      movimientos: [
        { cuenta: tarjetas, importeMinor: -10000n },
        { cuenta: banco, importeMinor: 9300n },
      ],
      comisionMinor: 500n,
      retencionesMinor: 200n,
      contrapartida: null,
    });
    expect(balanceado(lineas)).toBe(true);
    expect(resumen(lineas)).toEqual([
      "banco D9300",
      "COMISIONES_TARJETA D500",
      "RETENCIONES D200",
      "TARJETAS H10000",
    ]);
  });

  it("liquidación de Mercado Pago: comisión, cuotas sin interés y retenciones", () => {
    const mp = { sistema: "MERCADO_PAGO" as const };
    const lineas = asientoDeLiquidacionMp({
      cuenta: mp,
      importeMinor: -1000n,
      desglose: {
        comisionMinor: 600n,
        costoCuotasMinor: 300n,
        retencionesMinor: 100n,
      },
    });
    expect(balanceado(lineas)).toBe(true);
    expect(resumen(lineas)).toEqual([
      "COMISIONES_TARJETA D600",
      "COSTO_CUOTAS D300",
      "RETENCIONES D100",
      "MERCADO_PAGO H1000",
    ]);
    // Un ajuste que no coincide con el desglose (devolvieron la comisión).
    expect(
      resumen(
        asientoDeLiquidacionMp({
          cuenta: mp,
          importeMinor: 600n,
          desglose: {
            comisionMinor: 0n,
            costoCuotasMinor: 300n,
            retencionesMinor: 100n,
          },
        }),
      ),
    ).toEqual(["COMISIONES_TARJETA H600", "MERCADO_PAGO D600"]);
  });

  it("transferencia, egreso, saldo inicial y ajuste con su contrapartida", () => {
    expect(
      resumen(
        asientoDeOperacion({
          tipo: "TRANSFERENCIA",
          movimientos: [
            { cuenta: caja, importeMinor: -100n },
            { cuenta: banco, importeMinor: 100n },
          ],
          comisionMinor: 0n,
          retencionesMinor: 0n,
          contrapartida: null,
        }),
      ),
    ).toEqual(["banco D100", "CAJA H100"]);
    expect(
      resumen(
        asientoDeOperacion({
          tipo: "EGRESO",
          movimientos: [{ cuenta: banco, importeMinor: -100n }],
          comisionMinor: 0n,
          retencionesMinor: 0n,
          contrapartida: { id: "alquileres" },
        }),
      ),
    ).toEqual(["alquileres D100", "banco H100"]);
    expect(
      resumen(
        asientoDeOperacion({
          tipo: "SALDO_INICIAL",
          movimientos: [{ cuenta: banco, importeMinor: 5000n }],
          comisionMinor: 0n,
          retencionesMinor: 0n,
          contrapartida: null,
        }),
      ),
    ).toEqual(["banco D5000", "RESULTADOS_NO_ASIGNADOS H5000"]);
    expect(
      resumen(
        asientoDeOperacion({
          tipo: "AJUSTE",
          movimientos: [{ cuenta: banco, importeMinor: -30n }],
          comisionMinor: 0n,
          retencionesMinor: 0n,
          contrapartida: null,
        }),
      ),
    ).toEqual(["DIFERENCIAS_CAJA D30", "banco H30"]);
  });
});

describe("consolidar y validar", () => {
  it("junta la misma cuenta y lado, y saca los ceros", () => {
    const lineas = consolidar([
      debe(caja, 100n),
      debe(caja, 50n),
      haber(banco, 0n),
      haber(banco, 150n),
    ]);
    expect(resumen(lineas)).toEqual(["CAJA D150", "banco H150"]);
    expect(totales(lineas)).toEqual({ debeMinor: 150n, haberMinor: 150n });
  });

  it("asiento manual: dos líneas, un lado cada una y balanceado", () => {
    const linea = (debeMinor: bigint, haberMinor: bigint, cuentaId = "a") => ({
      cuentaId,
      debeMinor,
      haberMinor,
    });
    expect(validarAsientoManual([linea(10n, 0n)])).toMatch(/dos líneas/);
    expect(validarAsientoManual([linea(10n, 10n), linea(0n, 10n)])).toMatch(
      /debe o al haber/,
    );
    expect(validarAsientoManual([linea(10n, 0n), linea(0n, 9n, "b")])).toMatch(
      /lo mismo/,
    );
    expect(
      validarAsientoManual([linea(10n, 0n), linea(0n, 10n, "b")]),
    ).toBeNull();
  });
});

describe("rangoDePeriodo", () => {
  it("da los días civiles y el rango en hora argentina", () => {
    expect(rangoDePeriodo("2026-02")).toEqual({
      primerDia: "2026-02-01",
      ultimoDia: "2026-02-28",
      desde: new Date("2026-02-01T03:00:00.000Z"),
      hasta: new Date("2026-03-01T03:00:00.000Z"),
    });
    expect(rangoDePeriodo("2026-12").hasta).toEqual(
      new Date("2027-01-01T03:00:00.000Z"),
    );
    expect(() => rangoDePeriodo("2026-13")).toThrow(RangeError);
  });
});

describe("ejercicio contable", () => {
  it("con cierre en diciembre es el año calendario", () => {
    const rango = rangoDeEjercicio(2026, 12);
    expect(rango.desde).toBe("2026-01-01");
    expect(rango.hasta).toBe("2026-12-31");
    expect(rango.periodos[0]).toBe("2026-01");
    expect(rango.periodos[11]).toBe("2026-12");
  });

  it("con cierre en junio va de julio a junio y lleva el año en que termina", () => {
    const rango = rangoDeEjercicio(2026, 6);
    expect(rango.desde).toBe("2025-07-01");
    expect(rango.hasta).toBe("2026-06-30");
    expect(rango.periodos).toHaveLength(12);
    expect(ejercicioDeFecha("2025-08-15", 6)).toBe(2026);
    expect(ejercicioDeFecha("2026-06-30", 6)).toBe(2026);
    expect(ejercicioDeFecha("2026-07-01", 6)).toBe(2027);
    expect(ejercicioDeFecha("2026-12-31", 12)).toBe(2026);
  });

  it("rechaza un mes de cierre inválido", () => {
    expect(() => rangoDeEjercicio(2026, 13)).toThrow(RangeError);
  });

  it("la refundición deja en cero ingresos y gastos y pasa la ganancia", () => {
    const lineas = asientoDeRefundicion([
      // Ventas: saldo acreedor 1.000.
      { cuentaId: "ventas", debeMinor: 0n, haberMinor: 100000n },
      // Costo: saldo deudor 600.
      { cuentaId: "cmv", debeMinor: 60000n, haberMinor: 0n },
      // Sin saldo: no aparece.
      { cuentaId: "otros", debeMinor: 500n, haberMinor: 500n },
    ]);
    expect(balanceado(lineas)).toBe(true);
    expect(lineas).toEqual([
      debe({ id: "ventas" }, 100000n),
      haber({ id: "cmv" }, 60000n),
      haber(
        { sistema: "RESULTADO_EJERCICIO" },
        40000n,
        "Ganancia del ejercicio",
      ),
    ]);
  });

  it("una pérdida va al debe de Resultado del ejercicio", () => {
    const lineas = asientoDeRefundicion([
      { cuentaId: "ventas", debeMinor: 0n, haberMinor: 10000n },
      { cuentaId: "gastos", debeMinor: 25000n, haberMinor: 0n },
    ]);
    expect(balanceado(lineas)).toBe(true);
    expect(lineas).toContainEqual(
      debe({ sistema: "RESULTADO_EJERCICIO" }, 15000n, "Pérdida del ejercicio"),
    );
  });

  it("sin resultados no hay asiento", () => {
    expect(asientoDeRefundicion([])).toEqual([]);
    expect(
      asientoDeRefundicion([{ cuentaId: "x", debeMinor: 1n, haberMinor: 1n }]),
    ).toEqual([]);
  });
});
