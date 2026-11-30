import {
  canjear,
  descuentoDePuntos,
  consumirLotes,
  maximoCanjeable,
  proporcional,
  puntosPorMonto,
  repartirDescuento,
  restanteDeLoteNuevo,
  topeDescuento,
  vencimientoDeLote,
  type ReglasPuntos,
} from "./puntos-reglas";

const porcentaje: ReglasPuntos = {
  earnMode: "PERCENT",
  earnPercentBps: 1000,
  earnStepMinor: null,
  pointValueMinor: 100n,
  pointsPerValue: 1,
  minRedeemPoints: 0,
  maxRedeemPercentBps: 10000,
};
const porPaso: ReglasPuntos = {
  ...porcentaje,
  earnMode: "PER_AMOUNT",
  earnPercentBps: null,
  earnStepMinor: 100000n,
};

describe("puntos que suma una compra", () => {
  it("por porcentaje: 10 % de $10.000 con $1 por punto son 1.000 puntos", () => {
    expect(puntosPorMonto(porcentaje, 1_000_000n)).toBe(1000);
  });

  it("por porcentaje redondea hacia abajo y respeta el valor del punto", () => {
    expect(puntosPorMonto(porcentaje, 1_999n)).toBe(1);
    expect(
      puntosPorMonto({ ...porcentaje, pointValueMinor: 1000n }, 1_000_000n),
    ).toBe(100);
  });

  it("1 punto cada $1.000: $3.500 suman 3 y lo que sobra no se acumula", () => {
    expect(puntosPorMonto(porPaso, 350_000n)).toBe(3);
    expect(puntosPorMonto(porPaso, 99_999n)).toBe(0);
  });

  it("sin importe o con la configuración incompleta no suma", () => {
    expect(puntosPorMonto(porcentaje, 0n)).toBe(0);
    expect(puntosPorMonto(porcentaje, -500n)).toBe(0);
    expect(puntosPorMonto({ ...porPaso, earnStepMinor: null }, 500_000n)).toBe(
      0,
    );
  });
});

describe("equivalencia del canje: N puntos = $Y", () => {
  const cincoPorPeso: ReglasPuntos = { ...porcentaje, pointsPerValue: 5 };

  it("5 puntos = $1: 500 puntos descuentan $100 y 7 puntos, $1,40", () => {
    expect(descuentoDePuntos(cincoPorPeso, 500)).toBe(10_000n);
    expect(descuentoDePuntos(cincoPorPeso, 7)).toBe(140n);
  });

  it("el 10 % de $10.000 son $1.000, o sea 5.000 puntos", () => {
    expect(puntosPorMonto(cincoPorPeso, 1_000_000n)).toBe(5000);
  });

  it("el máximo por tope cuenta la equivalencia", () => {
    expect(maximoCanjeable(cincoPorPeso, 100_000, 100_000n)).toBe(5000);
    expect(canjear(cincoPorPeso, 5000, 100_000, 100_000n)).toEqual({
      descuentoMinor: 100_000n,
    });
  });
});

describe("canje de puntos", () => {
  const conTope: ReglasPuntos = {
    ...porcentaje,
    minRedeemPoints: 100,
    maxRedeemPercentBps: 5000,
  };

  it("el tope es una parte de la compra", () => {
    expect(topeDescuento(conTope, 1_000_000n)).toBe(500_000n);
  });

  it("descuenta puntos × valor dentro del saldo y del tope", () => {
    expect(canjear(conTope, 300, 1000, 1_000_000n)).toEqual({
      descuentoMinor: 30_000n,
    });
  });

  it("rechaza menos del mínimo, más del saldo o más del tope", () => {
    expect(canjear(conTope, 50, 1000, 1_000_000n)).toEqual({ error: "MINIMO" });
    expect(canjear(conTope, 2000, 1000, 1_000_000n)).toEqual({
      error: "SALDO",
    });
    expect(canjear(conTope, 900, 1000, 100_000n)).toEqual({ error: "TOPE" });
    expect(canjear(conTope, 0, 1000, 100_000n)).toEqual({
      error: "PUNTOS_INVALIDOS",
    });
    expect(canjear(conTope, 1.5, 1000, 100_000n)).toEqual({
      error: "PUNTOS_INVALIDOS",
    });
  });

  it("el máximo canjeable es el menor entre saldo y tope, o 0 bajo el mínimo", () => {
    expect(maximoCanjeable(conTope, 1000, 1_000_000n)).toBe(1000);
    expect(maximoCanjeable(conTope, 1000, 100_000n)).toBe(500);
    expect(maximoCanjeable(conTope, 1000, 10_000n)).toBe(0);
    expect(maximoCanjeable(conTope, 99, 1_000_000n)).toBe(0);
    expect(maximoCanjeable(conTope, -10, 1_000_000n)).toBe(0);
  });
});

describe("reparto del descuento entre renglones", () => {
  it("es proporcional y suma exacto", () => {
    const partes = repartirDescuento([10_000n, 20_000n, 30_000n], 1_000n);
    expect(partes.reduce((a, b) => a + b, 0n)).toBe(1_000n);
    expect(partes).toEqual([166n, 333n, 501n]);
  });

  it("no toca renglones en cero y nunca pasa lo que vale cada uno", () => {
    expect(repartirDescuento([0n, 500n, 100n], 600n)).toEqual([0n, 500n, 100n]);
    expect(repartirDescuento([0n, 500n], 9_000n)).toEqual([0n, 500n]);
    expect(repartirDescuento([300n], 0n)).toEqual([0n]);
  });
});

describe("lotes de puntos", () => {
  const dia = (d: string) => new Date(`${d}T12:00:00Z`);
  const lotes = [
    {
      id: "sin-vencer",
      remaining: 50,
      expiresAt: null,
      createdAt: dia("2026-01-01"),
    },
    {
      id: "vence-tarde",
      remaining: 30,
      expiresAt: dia("2027-06-01"),
      createdAt: dia("2026-06-01"),
    },
    {
      id: "vence-antes",
      remaining: 20,
      expiresAt: dia("2027-01-01"),
      createdAt: dia("2026-07-01"),
    },
    {
      id: "usado",
      remaining: 0,
      expiresAt: dia("2026-12-01"),
      createdAt: dia("2026-01-01"),
    },
  ];

  it("consume primero lo que vence antes y lo que no vence al final", () => {
    expect(consumirLotes(lotes, 60)).toEqual([
      { id: "vence-antes", usados: 20 },
      { id: "vence-tarde", usados: 30 },
      { id: "sin-vencer", usados: 10 },
    ]);
  });

  it("si no alcanza consume todo (el saldo queda negativo)", () => {
    expect(
      consumirLotes(lotes, 500).reduce((suma, lote) => suma + lote.usados, 0),
    ).toBe(100);
  });

  it("un lote nuevo primero cubre el saldo negativo", () => {
    expect(restanteDeLoteNuevo(100, 250)).toBe(100);
    expect(restanteDeLoteNuevo(100, -30)).toBe(70);
    expect(restanteDeLoteNuevo(100, -300)).toBe(0);
  });

  it("vence a los N meses; sin meses no vence", () => {
    expect(vencimientoDeLote(dia("2026-03-15"), 6)?.toISOString()).toBe(
      "2026-09-15T12:00:00.000Z",
    );
    expect(vencimientoDeLote(dia("2026-01-31"), 1)?.toISOString()).toBe(
      "2026-02-28T12:00:00.000Z",
    );
    expect(vencimientoDeLote(dia("2026-03-15"), null)).toBeNull();
  });
});

describe("reversión proporcional", () => {
  it("devuelve la parte de los puntos que corresponde", () => {
    expect(proporcional(1000, 25_000n, 100_000n)).toBe(250);
    expect(proporcional(1000, 200_000n, 100_000n)).toBe(1000);
    expect(proporcional(0, 25_000n, 100_000n)).toBe(0);
    expect(proporcional(1000, 0n, 100_000n)).toBe(0);
  });
});
