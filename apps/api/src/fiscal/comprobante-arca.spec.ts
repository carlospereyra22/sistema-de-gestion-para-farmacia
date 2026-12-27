import type { FiscalDocument } from "@prisma/client";
import { desglosarIva } from "@gestion/fiscal";
import { facturaCDeEjemplo } from "../../test/support/documento-fiscal";
import {
  consultaCoincide,
  contenidoFiscal,
  esOtroComprobante,
  huellaFiscal,
  pedidoDeCae,
  respuestaAutorizada,
  respuestaRechazada,
  validFiscalDate,
} from "./comprobante-arca";
import { creditLineAmount } from "./credit-lines";
import { saleFiscalRecipient } from "./sale-fiscal-options";

const doc = facturaCDeEjemplo;
const contenido = contenidoFiscal(doc);
const CAE = { cae: "12345678901234", caeExpires: "20261013" };

describe("respuesta de ARCA a un envío", () => {
  const head = {
    Cuit: doc.issuerCuit,
    PtoVta: "3",
    CbteTipo: "11",
    CantReg: "1",
    Resultado: "A",
  };
  const detail = {
    Resultado: "A",
    CbteDesde: "7",
    CbteHasta: "7",
    CbteFch: doc.date,
    DocTipo: "99",
    DocNro: "0",
    CAE: CAE.cae,
    CAEFchVto: CAE.caeExpires,
  };
  const respuesta = (cabecera: object = {}, detalle: object = {}) => ({
    FeCabResp: { ...head, ...cabecera },
    FeDetResp: { FECAEDetResponse: { ...detail, ...detalle } },
  });
  const deOtro = [
    [{ Cuit: "20123456789" }, {}],
    [{ PtoVta: "1" }, {}],
    [{ CbteTipo: "13" }, {}],
    [{ CantReg: "2" }, {}],
    [{}, { CbteDesde: "8" }],
    [{}, { CbteHasta: "8" }],
    [{}, { DocNro: "123" }],
    [{}, { CbteFch: "20261004" }],
  ] as const;

  it("autoriza sólo si es exactamente el comprobante que se mandó", () => {
    expect(respuestaAutorizada(respuesta(), contenido, 7)).toEqual(CAE);
    for (const [cabecera, detalle] of deOtro)
      expect(
        respuestaAutorizada(respuesta(cabecera, detalle), contenido, 7),
      ).toBeNull();
    expect(respuestaAutorizada(respuesta(), contenido, 8)).toBeNull();
  });

  it("no toma como CAE un código o un vencimiento imposibles", () => {
    for (const detalle of [
      { CAE: "00000000000000" },
      { CAE: "" },
      { CAEFchVto: "20260230" },
      { CAEFchVto: "20261002" },
    ])
      expect(
        respuestaAutorizada(respuesta({}, detalle), contenido, 7),
      ).toBeNull();
  });

  it("sólo un rechazo completo de este comprobante libera el número", () => {
    const R = { Resultado: "R" };
    const sinCae = { ...R, CAE: "", CAEFchVto: "" };
    expect(respuestaRechazada(respuesta(R, sinCae), contenido, 7)).toBe(true);
    expect(respuestaRechazada(respuesta(R), contenido, 7)).toBe(false);
    expect(respuestaRechazada({}, contenido, 7)).toBe(false);
    for (const [cabecera, detalle] of deOtro)
      expect(
        respuestaRechazada(
          respuesta({ ...R, ...cabecera }, { ...sinCae, ...detalle }),
          contenido,
          7,
        ),
      ).toBe(false);
  });
});

describe("lo que ARCA tiene guardado con ese número", () => {
  const result = {
    Resultado: "A",
    CbteDesde: "7",
    CbteHasta: "7",
    CbteFch: doc.date,
    DocTipo: "99",
    DocNro: "0",
    PtoVta: "3",
    CbteTipo: "11",
    Concepto: "1",
    MonId: "PES",
    MonCotiz: "1",
    ImpTotal: "190.00",
    ImpNeto: "190.00",
    ImpIVA: "0.00",
    ImpTrib: "0",
    ImpOpEx: "0",
    ImpTotConc: "0",
    CodAutorizacion: CAE.cae,
    FchVto: CAE.caeExpires,
  };
  const revisar = (cambio: object, numero = 7) => {
    const visto = { ...result, ...cambio };
    return {
      coincide: consultaCoincide(visto, contenido, numero),
      esOtro: esOtroComprobante(visto, contenido, numero),
    };
  };

  it("recupera el CAE si es el mismo comprobante", () => {
    expect(revisar({})).toEqual({ coincide: CAE, esOtro: false });
  });

  it.each([
    [{ ImpTotal: "190.01" }],
    [{ CbteFch: "20261002" }],
    [{ DocTipo: "80", DocNro: "30999999995" }],
    [{ CbteDesde: "5", CbteHasta: "9" }],
  ])("con otro total, fecha, cliente o rango es otro comprobante: %j", (c) => {
    expect(revisar(c)).toEqual({ coincide: null, esOtro: true });
  });

  it.each([
    [{ MonCotiz: "2" }],
    [{ ImpIVA: "1" }],
    [{ ImpNeto: "0" }],
    [{ Concepto: "2" }],
    [{ CodAutorizacion: "" }],
    [{ FchVto: "" }],
    [{ ImpTotal: "" }],
    [{ CbteTipo: "13" }],
    [{ PtoVta: "4" }],
    [{ Resultado: "R" }],
  ])(
    "ante una diferencia menor o una respuesta rota sigue la duda: %j",
    (c) => {
      expect(revisar(c)).toEqual({ coincide: null, esOtro: false });
    },
  );

  it("sin comprobante no hay nada que comparar", () => {
    expect(consultaCoincide({}, contenido, 7)).toBeNull();
    expect(esOtroComprobante({}, contenido, 7)).toBe(false);
  });
});

describe("armado del pedido", () => {
  it("la C no lleva IVA y la nota parcial nombra a su factura", () => {
    expect(pedidoDeCae(contenido, 7)).toContain("<ImpIVA>0</ImpIVA>");
    expect(pedidoDeCae(contenido, 7)).toContain("<ImpNeto>190.00</ImpNeto>");
    expect(pedidoDeCae(contenido, 7)).not.toContain("<Iva>");
    const nota: FiscalDocument = {
      ...doc,
      id: "nota",
      kind: "CREDIT_NOTE",
      voucherType: 13,
      originalId: doc.id,
      totalMinor: 9500n,
    };
    const factura = { ...doc, status: "AUTHORIZED" };
    expect(pedidoDeCae(contenidoFiscal(nota, factura), 1)).toContain(
      "<CbtesAsoc><CbteAsoc><Tipo>11</Tipo><PtoVta>3</PtoVta><Nro>7</Nro>",
    );
    expect(() => contenidoFiscal(nota)).toThrow();
    expect(() => contenidoFiscal(nota, doc)).toThrow();
    expect(() =>
      contenidoFiscal({ ...nota, totalMinor: 20000n }, factura),
    ).toThrow();
    // Una nota de prueba no puede corregir una factura real.
    expect(() =>
      contenidoFiscal({ ...nota, environment: "HOMOLOGATION" }, factura),
    ).toThrow();
  });

  describe("A y B", () => {
    const { desglose } = desglosarIva([
      { importeMinor: 12_100n, alicuota: "IVA_21" },
      { importeMinor: 11_050n, alicuota: "IVA_10_5" },
      { importeMinor: 50_000n, alicuota: "EXENTO" },
    ]);
    const b: FiscalDocument = {
      ...doc,
      voucherType: 6,
      totalMinor: 73_150n,
      netMinor: 20_000n,
      vatMinor: 3_150n,
      exemptMinor: 50_000n,
      vatDetail: desglose,
    };
    const a: FiscalDocument = {
      ...b,
      voucherType: 1,
      docType: 80,
      docNumber: "30999999995",
      recipientVatId: 1,
    };

    it("mandan neto, exento y el IVA de cada alícuota", () => {
      const pedido = pedidoDeCae(contenidoFiscal(b), 7);
      expect(pedido).toContain(
        "<ImpTotal>731.50</ImpTotal><ImpTotConc>0</ImpTotConc><ImpNeto>200.00</ImpNeto><ImpOpEx>500.00</ImpOpEx><ImpTrib>0</ImpTrib><ImpIVA>31.50</ImpIVA><MonId>PES</MonId>",
      );
      // El IVA va último, después de los comprobantes asociados.
      expect(pedido).toContain(
        "<Iva><AlicIva><Id>5</Id><BaseImp>100.00</BaseImp><Importe>21.00</Importe></AlicIva><AlicIva><Id>4</Id><BaseImp>100.00</BaseImp><Importe>10.50</Importe></AlicIva></Iva></FECAEDetRequest>",
      );
      expect(pedidoDeCae(contenidoFiscal(a), 7)).toContain(
        "<CbteTipo>1</CbteTipo>",
      );
    });

    it("todo exento no manda alícuotas, que ARCA rechazaría", () => {
      const exenta = desglosarIva([
        { importeMinor: 50_000n, alicuota: "EXENTO" },
      ]).desglose;
      const pedido = pedidoDeCae(
        contenidoFiscal({
          ...b,
          totalMinor: 50_000n,
          netMinor: 0n,
          vatMinor: 0n,
          vatDetail: exenta,
        }),
        7,
      );
      expect(pedido).toContain("<ImpNeto>0</ImpNeto><ImpOpEx>500.00</ImpOpEx>");
      expect(pedido).not.toContain("<Iva>");
    });

    it("con servicios lleva el día en que se prestaron", () => {
      const pedido = pedidoDeCae(
        contenidoFiscal({ ...b, concept: 3, serviceDate: "20260930" }),
        7,
      );
      expect(pedido).toContain("<Concepto>3</Concepto>");
      expect(pedido).toContain(
        "</ImpIVA><FchServDesde>20260930</FchServDesde><FchServHasta>20260930</FchServHasta><FchVtoPago>20261003</FchVtoPago><MonId>",
      );
    });

    it("no manda nada si el IVA no cierra o la A no tiene CUIT", () => {
      for (const roto of [
        { ...b, vatDetail: null },
        { ...b, totalMinor: 73_151n },
        { ...b, netMinor: 19_999n, vatMinor: 3_151n },
        { ...b, concept: 2 },
        { ...b, serviceDate: "20260930" },
        { ...a, docType: 96, docNumber: "12345678" },
        { ...a, docType: 99, docNumber: "0" },
      ])
        expect(() => contenidoFiscal(roto)).toThrow();
    });

    it("la nota lleva la letra de su factura", () => {
      const factura = { ...b, status: "AUTHORIZED" };
      const nota = {
        ...b,
        id: "nota",
        kind: "CREDIT_NOTE",
        originalId: doc.id,
        voucherType: 8,
      };
      expect(contenidoFiscal(nota, factura).asociado).toMatchObject({
        tipo: 6,
      });
      for (const voucherType of [3, 13])
        expect(() =>
          contenidoFiscal({ ...nota, voucherType }, factura),
        ).toThrow();
    });
  });

  describe("nota de débito", () => {
    const factura = { ...doc, status: "AUTHORIZED" };
    const nota: FiscalDocument = {
      ...doc,
      id: "debito",
      // Es otra venta: el cargo se registra aparte.
      sourceSaleId: "venta-del-debito",
      requestId: "venta-del-debito",
      number: null,
      kind: "DEBIT_NOTE",
      voucherType: 12,
      originalId: doc.id,
      totalMinor: 500_000n,
    };

    it("nombra a su factura y puede ser por más que ella", () => {
      expect(contenidoFiscal(nota, factura)).toMatchObject({
        tipo: 12,
        total: "500000",
        asociado: { tipo: 11, punto: 3, numero: 7 },
      });
    });

    it("una de crédito la puede corregir, hasta su total", () => {
      const autorizada = { ...nota, status: "AUTHORIZED", number: 4 };
      const credito = {
        ...nota,
        id: "credito",
        kind: "CREDIT_NOTE",
        voucherType: 13,
        originalId: nota.id,
      };
      expect(contenidoFiscal(credito, autorizada).asociado).toMatchObject({
        tipo: 12,
        numero: 4,
      });
      expect(() =>
        contenidoFiscal({ ...credito, totalMinor: 500_001n }, autorizada),
      ).toThrow("nota de crédito");
    });

    it("no sale sin su factura, con otra letra, otro CUIT ni otro cliente", () => {
      expect(() => contenidoFiscal(nota)).toThrow("nota de débito");
      for (const [cambioNota, cambioFactura] of [
        [{}, { status: "UNCERTAIN" }],
        [{}, { environment: "HOMOLOGATION" }],
        [{}, { issuerCuit: "30999999995" }],
        [{}, { docType: 80, docNumber: "30999999995" }],
        [{ voucherType: 7 }, {}],
        [{ voucherType: 13 }, {}],
        // Sobre otra nota de débito, no: siempre desde la factura.
        [{ voucherType: 13 }, { voucherType: 12 }],
        [{ sourceSaleId: doc.sourceSaleId }, {}],
      ])
        expect(() =>
          contenidoFiscal(
            { ...nota, ...cambioNota },
            { ...factura, ...cambioFactura },
          ),
        ).toThrow("nota de débito");
    });
  });

  it("no pierde centavos con importes que no entran en 32 bits", () => {
    const grande = contenidoFiscal({ ...doc, totalMinor: 123_456_789_012n });
    expect(pedidoDeCae(grande, 7)).toContain(
      "<ImpTotal>1234567890.12</ImpTotal>",
    );
  });

  it("rechaza datos que ARCA no admite antes de mandar nada", () => {
    for (const patch of [
      { kind: "UNKNOWN" },
      { environment: "OTRO" },
      { voucherType: 13 },
      { voucherType: 19 },
      { point: 0 },
      { docType: 96, docNumber: "0" },
      { issuerCuit: "<xml>" },
      { recipientVatId: 99 },
      { totalMinor: 0n },
      { totalMinor: 1_000_000_000_000_000n },
      { date: "20260230" },
    ])
      expect(() => contenidoFiscal({ ...doc, ...patch })).toThrow();
    for (const numero of [0, 1.5, 100_000_000])
      expect(() => pedidoDeCae(contenido, numero)).toThrow();
  });

  it("rechaza un DNI en cero y fechas que no existen", () => {
    expect(() =>
      saleFiscalRecipient(null, {
        recipient: "FINAL_CONSUMER",
        voucherType: 11,
        consumerDocument: "00000000",
      }),
    ).toThrow();
    expect(validFiscalDate("20260230")).toBe(false);
    expect(validFiscalDate("20261003")).toBe(true);
  });

  it("la huella cambia con los datos fiscales, no con el número", () => {
    const huella = huellaFiscal(contenido);
    expect(huellaFiscal(contenidoFiscal({ ...doc, number: 99 }))).toBe(huella);
    expect(huellaFiscal(contenidoFiscal({ ...doc, totalMinor: 1n }))).not.toBe(
      huella,
    );
    expect(
      huellaFiscal(contenidoFiscal({ ...doc, environment: "HOMOLOGATION" })),
    ).not.toBe(huella);
  });
});

describe("partial returns", () => {
  it("distributes discount cents cumulatively without losing a cent", () => {
    const a = creditLineAmount(100n, 1n, 3, 0, 1);
    const b = creditLineAmount(100n, 1n, 3, 1, 1);
    const c = creditLineAmount(100n, 1n, 3, 2, 1);
    expect([a, b, c]).toEqual([99n, 100n, 100n]);
    expect(a + b + c).toBe(299n);
    expect(creditLineAmount(100n, 1n, 3, 0, 3)).toBe(299n);
  });
  it.each([
    [3, 2, 2],
    [3, 0, 0],
    [3, -1, 1],
    [3, 0, 1.5],
  ])("rejects invalid quantities %j", (sold, prior, quantity) =>
    expect(() => creditLineAmount(100n, 0n, sold, prior, quantity)).toThrow(),
  );
});
