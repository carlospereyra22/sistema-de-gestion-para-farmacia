import type { PagoMp } from "./mercado-pago-cliente";
import {
  estadoDeLiquidacion,
  netoQueQueda,
  costoDelCobro,
  liquidacionDePago,
  proximaConsulta,
  tarifarioDeCobros,
} from "./liquidacion";

/** Pago real de la cuenta de prueba (21/12/2026): 6 cuotas con interés del comprador. */
const enCuotas: PagoMp = {
  id: 195418195423,
  status: "approved",
  transaction_amount: 165600,
  installments: 6,
  payment_method_id: "visa",
  payment_type_id: "credit_card",
  date_approved: "2026-12-21T02:20:09.000-04:00",
  transaction_amount_refunded: 0,
  transaction_details: {
    total_paid_amount: 218823.84,
    net_received_amount: 158810.4,
  },
  money_release_date: "2027-01-07T22:20:09.000-04:00",
  money_release_status: "pending",
  charges_details: [
    {
      type: "fee",
      name: "financing_fee",
      amounts: { original: 53223.84, refunded: 0 },
      accounts: { from: "payer", to: "mp" },
    },
    {
      type: "fee",
      name: "mercadopago_fee",
      amounts: { original: 6789.6, refunded: 0 },
      accounts: { from: "collector", to: "mp" },
    },
  ],
};

describe("liquidación de un cobro de Mercado Pago", () => {
  it("el interés que paga el comprador no es un costo del local", () => {
    const l = liquidacionDePago(enCuotas);
    expect(l).toMatchObject({
      cobradoMinor: 16_560_000n,
      pagadoMinor: 21_882_384n,
      comisionMinor: 678_960n,
      costoCuotasMinor: 0n,
      retencionesMinor: 0n,
      netoMinor: 15_881_040n,
      liberada: false,
      cuotas: 6,
    });
    expect(l.liberaAt?.toISOString()).toBe("2027-01-08T02:20:09.000Z");
  });

  it("cuotas sin interés del local aparte; lo que falta para el neto son retenciones", () => {
    const l = liquidacionDePago({
      ...enCuotas,
      transaction_amount: 120000,
      transaction_details: {
        total_paid_amount: 120000,
        net_received_amount: 106200,
      },
      charges_details: [
        {
          type: "fee",
          name: "mercadopago_fee",
          amounts: { original: 3000 },
          accounts: { from: "collector" },
        },
        {
          type: "fee",
          name: "financing_fee",
          amounts: { original: 9600 },
          accounts: { from: "collector" },
        },
      ],
    });
    // 120.000 − 106.200 = 13.800: 3.000 comisión + 9.600 cuotas + 1.200 retenciones.
    expect(l).toMatchObject({
      comisionMinor: 300_000n,
      costoCuotasMinor: 960_000n,
      retencionesMinor: 120_000n,
      netoMinor: 10_620_000n,
    });
    expect(costoDelCobro(l)).toBe(1_380_000n);
  });

  it("devuelto: Mercado Pago devuelve la comisión", () => {
    const l = liquidacionDePago({
      ...enCuotas,
      status: "refunded",
      transaction_amount: 236800,
      transaction_amount_refunded: 236800,
      transaction_details: {
        total_paid_amount: 236800,
        net_received_amount: 227091.2,
      },
      money_release_status: "released",
      charges_details: [
        {
          type: "fee",
          name: "mercadopago_fee",
          amounts: { original: 9708.8, refunded: 9708.8 },
          accounts: { from: "collector" },
        },
      ],
    });
    expect(l.comisionMinor).toBe(0n);
    expect(l.devueltoMinor).toBe(23_680_000n);
    expect(l.liberada).toBe(true);
  });

  it("sin charges_details usa fee_details", () => {
    const l = liquidacionDePago({
      id: 1,
      status: "approved",
      transaction_amount: 100,
      transaction_details: { net_received_amount: 95.9 },
      fee_details: [
        { type: "mercadopago_fee", amount: 4.1, fee_payer: "collector" },
      ],
    });
    expect(l.comisionMinor).toBe(410n);
    expect(l.netoMinor).toBe(9_590n);
  });

  it("se vuelve a mirar hasta que se libera", () => {
    const ahora = new Date("2026-12-21T12:00:00Z");
    expect(
      proximaConsulta(liquidacionDePago(enCuotas), ahora).toISOString(),
    ).toBe("2026-12-21T18:00:00.000Z");
    expect(
      proximaConsulta(
        { ...liquidacionDePago(enCuotas), liberada: true },
        ahora,
      ).getTime() - ahora.getTime(),
    ).toBe(30 * 86_400_000);
  });

  it("el tarifario sale de los cobros reales, por cuotas", () => {
    expect(
      tarifarioDeCobros([
        {
          cuotas: 1,
          cobradoMinor: 10_000_00n,
          comisionMinor: 410_00n,
          costoCuotasMinor: 0n,
        },
        {
          cuotas: 1,
          cobradoMinor: 30_000_00n,
          comisionMinor: 1_230_00n,
          costoCuotasMinor: 0n,
        },
        {
          cuotas: 3,
          cobradoMinor: 120_000_00n,
          comisionMinor: 3_000_00n,
          costoCuotasMinor: 9_600_00n,
        },
      ]),
    ).toEqual([
      { cuotas: 1, cobros: 2, comisionBps: 410, costoCuotasBps: 0 },
      { cuotas: 3, cobros: 1, comisionBps: 250, costoCuotasBps: 800 },
    ]);
  });

  it("estado de cada cobro: sin datos, a liberar, acreditado y devuelto", () => {
    const base = {
      estadoMp: "approved",
      cobradoMinor: 1000n,
      devueltoMinor: 0n,
      liberada: false,
    };
    expect(estadoDeLiquidacion(null)).toBe("SIN_DATOS");
    expect(estadoDeLiquidacion(base)).toBe("A_LIBERAR");
    expect(estadoDeLiquidacion({ ...base, liberada: true })).toBe("ACREDITADO");
    expect(estadoDeLiquidacion({ ...base, devueltoMinor: 1000n })).toBe(
      "DEVUELTO",
    );
    expect(estadoDeLiquidacion({ ...base, estadoMp: "refunded" })).toBe(
      "DEVUELTO",
    );
    // Una devolución parcial sigue su curso.
    expect(estadoDeLiquidacion({ ...base, devueltoMinor: 300n })).toBe(
      "A_LIBERAR",
    );
  });

  it("neto después de una devolución: se resta lo devuelto, nunca negativo", () => {
    // Pago real de prueba devuelto entero: Mercado Pago conserva el neto.
    expect(netoQueQueda(22_709_120n, 23_680_000n)).toBe(0n);
    expect(netoQueQueda(15_881_040n, 0n)).toBe(15_881_040n);
    expect(netoQueQueda(10_000_000n, 3_000_000n)).toBe(7_000_000n);
  });
});
