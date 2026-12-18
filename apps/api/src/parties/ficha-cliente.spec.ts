import {
  comprasPorMes,
  estadoDelSeguimiento,
  fechaArgentina,
  productosQueRepite,
  resumenDeCompras,
} from "./ficha-cliente";

const hoy = new Date("2026-12-17T15:00:00Z");
const venta = (fecha: string, total: bigint, unidades = 1) => ({
  completedAt: new Date(`${fecha}T15:00:00Z`),
  totalMinor: total,
  unidades,
});

describe("ficha del cliente (SISTEMA-163)", () => {
  it("resume lo comprado: total, ticket promedio, última compra y frecuencia", () => {
    const resumen = resumenDeCompras(
      [
        venta("2026-12-07", 30000n, 2),
        venta("2026-11-07", 10000n),
        venta("2026-10-08", 20000n, 3),
        venta("2025-06-01", 5000n),
      ],
      hoy,
    );
    expect(resumen).toMatchObject({
      compras: 4,
      totalMinor: "65000",
      ticketPromedioMinor: "16250",
      unidades: 7,
      primeraCompra: "2025-06-01",
      ultimaCompra: "2026-12-07",
      diasDesdeUltima: 10,
      ultimos12MesesMinor: "60000",
      anteriores12MesesMinor: "5000",
    });
    // De junio 2025 a diciembre 2026 son 554 días en 3 intervalos.
    expect(resumen.frecuenciaDias).toBe(185);
  });

  it("sin compras o con una sola no inventa frecuencia", () => {
    expect(resumenDeCompras([], hoy)).toMatchObject({
      compras: 0,
      totalMinor: "0",
      ticketPromedioMinor: "0",
      ultimaCompra: null,
      frecuenciaDias: null,
    });
    expect(
      resumenDeCompras([venta("2026-12-01", 100n)], hoy).frecuenciaDias,
    ).toBeNull();
  });

  it("arma los últimos 12 meses con el actual al final", () => {
    const meses = comprasPorMes(
      [
        venta("2026-12-07", 30000n),
        venta("2026-12-01", 1000n),
        venta("2026-01-15", 500n),
        venta("2025-12-31", 99n),
      ],
      hoy,
    );
    expect(meses).toHaveLength(12);
    expect(meses[0]).toEqual({ mes: "2026-01", totalMinor: "500", compras: 1 });
    expect(meses[11]).toEqual({
      mes: "2026-12",
      totalMinor: "31000",
      compras: 2,
    });
  });

  it("usa la fecha de Argentina: las 23 h del 31 siguen siendo ese día", () => {
    expect(fechaArgentina(new Date("2027-01-01T02:00:00Z"))).toBe("2026-12-31");
  });

  it("encuentra lo que repite, cada cuánto y si se le pasó la fecha", () => {
    const renglon = (
      saleId: string,
      productId: string,
      fecha: string,
      quantity = 1,
    ) => ({
      saleId,
      productId,
      completedAt: new Date(`${fecha}T15:00:00Z`),
      quantity,
      totalMinor: 1000n * BigInt(quantity),
    });
    const productos = productosQueRepite(
      [
        // Losartán todos los meses, pero hace 2 meses que no viene.
        renglon("a", "losartan", "2026-08-01"),
        renglon("b", "losartan", "2026-09-01"),
        renglon("c", "losartan", "2026-10-01", 2),
        // Ibuprofeno una sola vez.
        renglon("c", "ibu", "2026-10-01"),
        // Dos renglones del mismo producto en una venta cuentan una compra.
        renglon("d", "crema", "2026-12-10"),
        renglon("d", "crema", "2026-12-10"),
      ],
      hoy,
    );
    expect(productos.map((p) => p.productId)).toEqual([
      "losartan",
      "crema",
      "ibu",
    ]);
    expect(productos[0]).toMatchObject({
      compras: 3,
      unidades: 4,
      cadaDias: 31,
      ultimaCompra: "2026-10-01",
      proximaCompra: "2026-11-01",
      atrasado: true,
    });
    expect(productos[1]).toMatchObject({
      compras: 1,
      unidades: 2,
      cadaDias: null,
      atrasado: false,
    });
  });

  it("dos ventas el mismo día son una compra, y con 2 días no recuerda", () => {
    const renglon = (saleId: string, fecha: string) => ({
      saleId,
      productId: "aceite",
      completedAt: new Date(fecha),
      quantity: 1,
      totalMinor: 1000n,
    });
    // 16:49 y 18:29 del 2/12 en Argentina: el mismo día.
    const mismoDia = productosQueRepite(
      [
        renglon("a", "2026-12-02T19:49:00Z"),
        renglon("b", "2026-12-02T21:29:00Z"),
      ],
      hoy,
    );
    expect(mismoDia[0]).toMatchObject({
      compras: 1,
      unidades: 2,
      cadaDias: null,
      proximaCompra: null,
      atrasado: false,
    });
    // Dos días distintos: muestra cada cuánto, pero todavía no recuerda.
    const dosDias = productosQueRepite(
      [
        renglon("a", "2026-10-01T15:00:00Z"),
        renglon("b", "2026-10-11T15:00:00Z"),
      ],
      hoy,
    );
    expect(dosDias[0]).toMatchObject({
      compras: 2,
      cadaDias: 10,
      proximaCompra: null,
      atrasado: false,
    });
  });
});

describe("estado de un seguimiento (SISTEMA-163)", () => {
  // 17/12/2026 a las 12 de Argentina.
  const hoy = new Date("2026-12-17T15:00:00Z");
  const base = { startsOn: "2026-11-01", endsOn: null, everyDays: 30 };

  it("la próxima es la última compra más el intervalo", () => {
    expect(
      estadoDelSeguimiento({ ...base, ultimaCompra: "2026-12-01" }, hoy),
    ).toEqual({ estado: "AL_DIA", proxima: "2026-12-31", dias: 14 });
    expect(
      estadoDelSeguimiento({ ...base, ultimaCompra: "2026-11-18" }, hoy),
    ).toEqual({ estado: "PRONTO", proxima: "2026-12-18", dias: 1 });
    expect(
      estadoDelSeguimiento({ ...base, ultimaCompra: "2026-11-10" }, hoy),
    ).toEqual({ estado: "ATRASADO", proxima: "2026-12-10", dias: -7 });
  });

  it("sin compras le toca el día que empieza; nunca antes", () => {
    expect(
      estadoDelSeguimiento(
        { ...base, startsOn: "2026-12-20", ultimaCompra: null },
        hoy,
      ),
    ).toEqual({ estado: "PRONTO", proxima: "2026-12-20", dias: 3 });
    // Compró hace mucho, antes de empezar: cuenta desde que empieza.
    expect(
      estadoDelSeguimiento(
        { ...base, startsOn: "2026-12-30", ultimaCompra: "2026-06-01" },
        hoy,
      ),
    ).toEqual({ estado: "AL_DIA", proxima: "2026-12-30", dias: 13 });
  });

  it("terminado si ya pasó la fecha de fin", () => {
    expect(
      estadoDelSeguimiento(
        { ...base, endsOn: "2026-12-16", ultimaCompra: "2026-11-01" },
        hoy,
      ).estado,
    ).toBe("TERMINADO");
  });
});
