import {
  actividadDelPortal,
  formaDelPagoOnline,
  type VentaParaActividad,
} from "./actividad-portal";

const venta = (
  datos: Partial<VentaParaActividad> & Pick<VentaParaActividad, "saleId">,
): VentaParaActividad => ({
  date: new Date("2026-12-01T12:00:00Z"),
  dueDate: null,
  remito: null,
  remitoAnulado: false,
  pedidoNumero: null,
  pedidoId: null,
  factura: null,
  fecha: new Date("2026-12-01T12:00:00Z"),
  totalMinor: 100_000n,
  pagos: [],
  ...datos,
});

describe("todos mis movimientos del catálogo (SISTEMA-139)", () => {
  it("cada compra dice cómo se pagó, pase o no por la cuenta corriente", () => {
    const { movimientos } = actividadDelPortal({
      ventas: [
        venta({
          saleId: "aaaaaaaa-contado",
          pedidoNumero: 41,
          fecha: new Date("2026-12-05T12:00:00Z"),
          pagos: [
            { method: "CASH", amountMinor: 60_000n },
            { method: "MERCADO_PAGO", amountMinor: 30_000n },
            { method: "CASH", amountMinor: 10_000n },
          ],
        }),
        venta({
          saleId: "bbbbbbbb-a-cuenta",
          factura: "Factura C 00003-00000012",
          pagos: [{ method: "ACCOUNT", amountMinor: 100_000n }],
        }),
      ],
      comprasTotales: 2,
      notas: [],
      pagos: [],
    });
    expect(movimientos[0]).toMatchObject({
      tipo: "COMPRA",
      comprobante: "Venta AAAAAAAA",
      pedido: { numero: 41, id: null },
      contado: true,
      importeMinor: "100000",
      // Los pagos de la misma forma se juntan.
      formas: [
        { forma: "Efectivo", importeMinor: "70000", cuentaCorriente: false },
        {
          forma: "Mercado Pago",
          importeMinor: "30000",
          cuentaCorriente: false,
        },
      ],
      documentos: { saleId: "aaaaaaaa-contado", factura: false, interno: true },
    });
    expect(movimientos[1]).toMatchObject({
      comprobante: "Venta BBBBBBBB · Factura C 00003-00000012",
      contado: false,
      formas: [{ forma: "Cuenta corriente", cuentaCorriente: true }],
      documentos: { factura: true },
    });
  });

  it("junta compras, pagos y devoluciones, lo más nuevo primero", () => {
    const vieja = venta({
      saleId: "cccccccc-vieja",
      fecha: new Date("2026-10-01T12:00:00Z"),
    });
    const { movimientos, recortado } = actividadDelPortal({
      ventas: [venta({ saleId: "dddddddd-nueva" })],
      comprasTotales: 400,
      ventasDeLasNotas: [vieja],
      notas: [
        {
          id: "nc",
          saleId: "cccccccc-vieja",
          fecha: new Date("2026-12-03T12:00:00Z"),
          nombre: "NC C 00001-00000001",
          totalMinor: 25_000n,
          aCuentaMinor: 15_000n,
          devueltoMinor: 10_000n,
          devueltoCon: "CASH",
        },
      ],
      pagos: [
        {
          id: "cobro",
          fecha: "2026-12-04T12:00:00.000Z",
          recibo: null,
          importeMinor: "50000",
          saldoDespuesMinor: "0",
          medios: [{ medio: "Transferencia", importeMinor: "50000" }],
          aplicadoA: [
            {
              comprobante: "Venta DDDDDDDD",
              documentos: null,
              importeMinor: "50000",
            },
          ],
        },
      ],
    });
    expect(movimientos.map((m) => m.tipo)).toEqual([
      "PAGO",
      "DEVOLUCION",
      "COMPRA",
    ]);
    expect(movimientos[0]).toMatchObject({
      comprobante: "Recibo",
      referencia: "Pago de Venta DDDDDDDD",
      reciboId: "cobro",
    });
    expect(movimientos[1]).toMatchObject({
      comprobante: "NC C 00001-00000001",
      referencia: "De Venta CCCCCCCC",
      importeMinor: "25000",
      formas: [
        { forma: "A tu cuenta corriente", importeMinor: "15000" },
        { forma: "Devuelto en efectivo", importeMinor: "10000" },
      ],
      // Abre el comprobante que corrige.
      documentos: { saleId: "cccccccc-vieja" },
    });
    // La venta de la nota no aparece como compra: es más vieja que las que vienen.
    expect(movimientos.filter((m) => m.tipo === "COMPRA")).toHaveLength(1);
    expect(recortado).toBe(true);
  });
});

describe("pagos online en Todos mis movimientos (SISTEMA-179)", () => {
  it("un pedido pagado online y sin entregar es una compra pagada en el momento; devuelto, también su devolución", () => {
    const { movimientos } = actividadDelPortal({
      ventas: [],
      comprasTotales: 0,
      notas: [],
      pagos: [],
      pagosOnline: [
        {
          id: "p1",
          fecha: new Date("2026-12-21T12:00:00Z"),
          pedidoId: "o1",
          pedidoNumero: 11,
          totalMinor: 16_560_000n,
          forma: formaDelPagoOnline({
            kind: "TARJETA",
            cardBrand: "visa",
            cardType: "credit_card",
            installments: 6,
            interestFree: false,
          }),
          devoluciones: [
            {
              id: "d1",
              fecha: new Date("2026-12-21T13:00:00Z"),
              importeMinor: 16_560_000n,
            },
          ],
        },
      ],
    });
    expect(
      movimientos.map((m) => [m.tipo, m.comprobante, m.importeMinor]),
    ).toEqual([
      ["DEVOLUCION", "Devolución del pago online", "16560000"],
      ["COMPRA", "Pedido 000011 · pagado online", "16560000"],
    ]);
    const compra = movimientos[1]!;
    expect(compra.contado).toBe(true);
    expect(compra.formas[0]?.forma).toBe("Visa crédito, 6 cuotas");
    expect(movimientos[0]?.formas[0]?.forma).toBe("Devuelto a tu tarjeta");
  });

  it("dice cómo se pagó sin datos de la tarjeta", () => {
    const base = {
      kind: "TARJETA",
      cardType: "credit_card",
      installments: 1,
      interestFree: true,
    };
    expect(formaDelPagoOnline({ ...base, cardBrand: "naranja" })).toBe(
      "Naranja X crédito",
    );
    expect(
      formaDelPagoOnline({
        ...base,
        cardBrand: "debvisa",
        cardType: "debit_card",
      }),
    ).toBe("Visa Débito");
    expect(
      formaDelPagoOnline({ ...base, cardBrand: "master", installments: 3 }),
    ).toBe("Mastercard crédito, 3 cuotas sin interés");
    expect(
      formaDelPagoOnline({
        kind: "BILLETERA",
        cardBrand: null,
        cardType: null,
        installments: null,
        interestFree: null,
      }),
    ).toBe("Mercado Pago");
  });
});
