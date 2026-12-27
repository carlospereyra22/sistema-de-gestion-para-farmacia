import {
  cuentaDelPortal,
  diasEntre,
  estadoDelComprobante,
  hoyEnArgentina,
  nombreDeFactura,
  type MovimientoDeCuenta,
} from "./cuenta-portal";

const fecha = (iso: string) => new Date(iso);

/** Dos ventas a cuenta, un cobro mixto que cancela la primera y parte de la segunda. */
function escenario() {
  const items = [
    {
      saleItemId: "i1",
      saleId: "v1",
      financedMinor: "100000",
      pendingMinor: "0",
    },
    {
      saleItemId: "i2",
      saleId: "v2",
      financedMinor: "50000",
      pendingMinor: "30000",
    },
  ];
  const movimientos: MovimientoDeCuenta[] = [
    {
      id: "m1",
      type: "DEBIT",
      amountMinor: 100000n,
      createdAt: fecha("2026-11-01T13:00:00Z"),
      paymentMethod: null,
      saleId: "v1",
      allocations: null,
    },
    {
      id: "m2",
      type: "DEBIT",
      amountMinor: 50000n,
      createdAt: fecha("2026-11-10T13:00:00Z"),
      paymentMethod: null,
      saleId: "v2",
      allocations: null,
    },
    {
      id: "m3",
      type: "CREDIT",
      amountMinor: 120000n,
      createdAt: fecha("2026-11-20T13:00:00Z"),
      paymentMethod: "OTHER",
      saleId: null,
      allocations: {
        kind: "MIXED_RECEIPT",
        payments: [
          { method: "CASH", amountMinor: 20000 },
          { method: "TRANSFER", amountMinor: 100000 },
        ],
        items: [
          { saleItemId: "i1", amountMinor: 100000 },
          { saleItemId: "i2", amountMinor: 20000 },
        ],
      },
    },
  ];
  const comprobantes = [
    {
      saleId: "v1",
      date: fecha("2026-11-01T13:00:00Z"),
      dueDate: fecha("2026-11-15"),
      remito: null,
      remitoAnulado: false,
      pedidoNumero: null,
      pedidoId: null,
      factura: "Factura C 00003-00000012",
    },
    {
      saleId: "v2",
      date: fecha("2026-11-10T13:00:00Z"),
      dueDate: fecha("2026-11-25"),
      remito: null,
      remitoAnulado: false,
      pedidoNumero: null,
      pedidoId: null,
      factura: null,
    },
  ];
  return { items, movimientos, comprobantes };
}

describe("Mi cuenta del catálogo (SISTEMA-124)", () => {
  it("arma saldo, vencido, pagos y movimientos con el saldo acumulado", () => {
    const cuenta = cuentaDelPortal({
      ...escenario(),
      hoy: "2026-11-27",
      limiteMinor: 200000n,
      plazoDias: 15,
    });
    expect(cuenta.saldoMinor).toBe("30000");
    expect(cuenta.porPagarMinor).toBe("30000");
    // El segundo vencía el 25: está vencido.
    expect(cuenta.vencidoMinor).toBe("30000");
    expect(cuenta.comprobantesVencidos).toBe(1);
    expect(cuenta.disponibleMinor).toBe("170000");
    expect(cuenta.ultimoPago).toEqual({
      fecha: "2026-11-20T13:00:00.000Z",
      importeMinor: "120000",
    });

    expect(cuenta.pendientes).toEqual([
      expect.objectContaining({
        comprobante: "Venta V2",
        factura: null,
        pedido: null,
        vence: "2026-11-25",
        estado: "VENCIDO",
        dias: -2,
        totalMinor: "50000",
        pagadoMinor: "20000",
        saldoMinor: "30000",
      }),
    ]);

    expect(cuenta.pagos).toEqual([
      {
        id: "m3",
        fecha: "2026-11-20T13:00:00.000Z",
        recibo: null,
        importeMinor: "120000",
        saldoDespuesMinor: "30000",
        medios: [
          { medio: "Efectivo", importeMinor: "20000" },
          { medio: "Transferencia", importeMinor: "100000" },
        ],
        aplicadoA: [
          {
            comprobante: "Venta V1 · Factura C 00003-00000012",
            documentos: {
              saleId: "v1",
              remito: false,
              factura: true,
              interno: true,
            },
            importeMinor: "100000",
          },
          {
            comprobante: "Venta V2",
            // Sin factura: se abre su comprobante interno (SISTEMA-129).
            documentos: {
              saleId: "v2",
              remito: false,
              factura: false,
              interno: true,
            },
            importeMinor: "20000",
          },
        ],
      },
    ]);

    // Del más nuevo al más viejo, con el saldo después de cada uno.
    expect(
      cuenta.movimientos.map((m) => [m.concepto, m.comprobante, m.saldoMinor]),
    ).toEqual([
      ["Pago", "Recibo", "30000"],
      ["Compra", "Venta V2", "150000"],
      ["Compra", "Venta V1 · Factura C 00003-00000012", "100000"],
    ]);
    // El pago abre su recibo; la venta facturada abre su factura; la que
    // no tiene factura no abre nada.
    expect(cuenta.movimientos[0]!.documentos).toBeNull();
    expect(cuenta.movimientos[0]!.reciboId).toBe("m3");
    expect(cuenta.movimientos[2]!.documentos).toEqual({
      saleId: "v1",
      remito: false,
      factura: true,
      interno: true,
    });
    // Sin factura: su comprobante interno (SISTEMA-129).
    expect(cuenta.pendientes[0]!.documentos).toMatchObject({
      saleId: "v2",
      interno: true,
    });
  });

  it("no muestra las notas internas ni el motivo de un ajuste", () => {
    const cuenta = cuentaDelPortal({
      movimientos: [
        {
          id: "a1",
          type: "DEBIT",
          amountMinor: 500n,
          createdAt: fecha("2026-11-01T13:00:00Z"),
          paymentMethod: null,
          saleId: null,
          allocations: {
            kind: "MANUAL_DEBT_ADJUSTMENT",
            reason: "Nota interna",
            items: [],
          },
        },
      ],
      items: [],
      comprobantes: [],
      hoy: "2026-11-27",
      limiteMinor: null,
      plazoDias: null,
    });
    expect(cuenta.movimientos).toEqual([
      expect.objectContaining({
        concepto: "Ajuste de cuenta",
        comprobante: "Ajuste",
        debeMinor: "500",
      }),
    ]);
    expect(JSON.stringify(cuenta)).not.toContain("Nota interna");
    expect(cuenta.limiteMinor).toBeNull();
    expect(cuenta.disponibleMinor).toBeNull();
    expect(cuenta.pagos).toEqual([]);
  });

  it("el día del vencimiento todavía no está vencido", () => {
    expect(estadoDelComprobante("2026-11-27", "2026-11-27")).toEqual({
      estado: "VENCE_PRONTO",
      dias: 0,
    });
    expect(estadoDelComprobante("2026-11-26", "2026-11-27").estado).toBe(
      "VENCIDO",
    );
    expect(estadoDelComprobante("2026-12-20", "2026-11-27").estado).toBe(
      "AL_DIA",
    );
    expect(estadoDelComprobante(null, "2026-11-27")).toEqual({
      estado: "AL_DIA",
      dias: null,
    });
    expect(diasEntre("2026-12-30", "2027-01-02")).toBe(3);
  });

  it("nombra la factura y el día de Argentina", () => {
    expect(nombreDeFactura(1, 3, 12)).toBe("Factura A 00003-00000012");
    expect(nombreDeFactura(6, 1, 5)).toBe("Factura B 00001-00000005");
    expect(nombreDeFactura(7, 1, 2)).toBe("Nota de débito B 00001-00000002");
    // 01:00 UTC del 28 todavía es el 27 en Argentina.
    expect(hoyEnArgentina(fecha("2026-11-28T01:00:00Z"))).toBe("2026-11-27");
  });
});
