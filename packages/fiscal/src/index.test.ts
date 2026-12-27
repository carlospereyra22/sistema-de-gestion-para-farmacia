import { describe, expect, it } from "vitest";
import {
  LEYENDA_A_MONOTRIBUTISTA,
  desglosarIva,
  filasDeIva,
  filasDeTransparencia,
  leerDesglose,
  letraDelTipo,
  leyendasDelComprobante,
  admiteNotaDeCredito,
  nombreCortoDelTipo,
  nombreDelTipo,
  notaDeCreditoDe,
  notaDeDebitoDe,
  renglonImpresoSegunLetra,
  tipoDeFactura,
  tiposQueEmite,
  totalDelDesglose,
  type AlicuotaIva,
  type DesgloseIva,
  type RenglonConIva,
} from "./index";

const renglon = (
  importeMinor: number,
  alicuota: AlicuotaIva,
): RenglonConIva => ({ importeMinor: BigInt(importeMinor), alicuota });

const total = (renglones: RenglonConIva[]) =>
  renglones.reduce((s, r) => s + r.importeMinor, 0n);

describe("qué factura corresponde", () => {
  const inscripta = { condicionIva: "REGISTERED" };
  it("la inscripta hace A a inscriptos y monotributistas, y B al resto", () => {
    for (const receptor of [1, 6, 13, 16])
      expect(tipoDeFactura(inscripta, receptor)).toBe(1);
    for (const receptor of [4, 5, 15])
      expect(tipoDeFactura(inscripta, receptor)).toBe(6);
  });
  it("con la A sujeta a retención cambia sólo la A", () => {
    const emisor = { ...inscripta, aConRetencion: true };
    expect(tipoDeFactura(emisor, 1)).toBe(51);
    expect(tipoDeFactura(emisor, 5)).toBe(6);
  });
  it("monotributista y exenta hacen C a cualquiera", () => {
    for (const condicionIva of ["MONOTAX", "EXEMPT"])
      for (const receptor of [1, 4, 5, 6])
        expect(tipoDeFactura({ condicionIva }, receptor)).toBe(11);
  });
  it("dice qué puede emitir cada una", () => {
    expect(tiposQueEmite({ condicionIva: "MONOTAX" })).toEqual([11]);
    expect(tiposQueEmite(inscripta)).toEqual([6, 1]);
  });
  it("la nota de crédito lleva la letra de su factura", () => {
    expect(([1, 6, 11, 51] as const).map(notaDeCreditoDe)).toEqual([
      3, 8, 13, 53,
    ]);
    expect([3, 8, 13, 53, 99].map(letraDelTipo)).toEqual([
      "A",
      "B",
      "C",
      "A",
      "",
    ]);
    expect(nombreDelTipo(8)).toBe("Nota de crédito B");
    expect(nombreDelTipo(51)).toBe("Factura A");
  });
  it("la nota de débito va un código después, y se corrige con una de crédito", () => {
    const debito = ([1, 6, 11, 51] as const).map(notaDeDebitoDe);
    expect(debito).toEqual([2, 7, 12, 52]);
    expect(debito.map(letraDelTipo)).toEqual(["A", "B", "C", "A"]);
    expect(debito.map(notaDeCreditoDe)).toEqual([3, 8, 13, 53]);
    expect(debito.every(admiteNotaDeCredito)).toBe(true);
    // Una nota de crédito no se corrige con otra.
    expect([3, 8, 13, 53].some(admiteNotaDeCredito)).toBe(false);
    expect(nombreDelTipo(7)).toBe("Nota de débito B");
    expect([1, 7, 13].map(nombreCortoDelTipo)).toEqual([
      "Fact. A",
      "ND B",
      "NC C",
    ]);
  });
  it("la leyenda del crédito fiscal va sólo en la A a un monotributista", () => {
    expect(leyendasDelComprobante(1, 6)).toEqual([LEYENDA_A_MONOTRIBUTISTA]);
    expect(leyendasDelComprobante(1, 1)).toEqual([]);
    expect(leyendasDelComprobante(11, 6)).toEqual([]);
    expect(leyendasDelComprobante(51, 1)).toEqual([
      "OPERACIÓN SUJETA A RETENCIÓN",
    ]);
  });
});

describe("IVA de una factura", () => {
  it("separa medicamentos exentos y perfumería al 21 %", () => {
    const { desglose, netosMinor } = desglosarIva([
      renglon(12_100, "IVA_21"),
      renglon(50_000, "EXENTO"),
      renglon(11_050, "IVA_10_5"),
    ]);
    expect(desglose).toEqual({
      netoGravadoMinor: "20000",
      ivaMinor: "3150",
      exentoMinor: "50000",
      alicuotas: [
        { alicuota: "IVA_21", baseMinor: "10000", ivaMinor: "2100" },
        { alicuota: "IVA_10_5", baseMinor: "10000", ivaMinor: "1050" },
      ],
    });
    expect(netosMinor).toEqual([10_000n, 50_000n, 10_000n]);
  });

  it("todo exento no informa ninguna alícuota", () => {
    expect(desglosarIva([renglon(999, "EXENTO")]).desglose).toEqual({
      netoGravadoMinor: "0",
      ivaMinor: "0",
      exentoMinor: "999",
      alicuotas: [],
    });
  });

  it("cierra al centavo y dentro del margen de ARCA con cualquier importe", () => {
    // Importes con centavos incómodos, siempre los mismos en cada corrida.
    let semilla = 7;
    const azar = (hasta: number) => {
      semilla = (semilla * 48_271) % 2_147_483_647;
      return semilla % hasta;
    };
    for (let vuelta = 0; vuelta < 3_000; vuelta++) {
      const renglones = Array.from({ length: 1 + azar(8) }, () =>
        renglon(
          azar(4) ? 1 + azar(5_000_000) : azar(120),
          (["IVA_21", "IVA_10_5", "EXENTO"] as const)[azar(3)]!,
        ),
      );
      const { desglose, netosMinor } = desglosarIva(renglones);
      expect(totalDelDesglose(desglose)).toBe(total(renglones));
      expect(netosMinor.reduce((s, n) => s + n, 0n)).toBe(
        BigInt(desglose.netoGravadoMinor) + BigInt(desglose.exentoMinor),
      );
      expect(netosMinor.every((neto) => neto >= 0n)).toBe(true);
      for (const { alicuota, baseMinor, ivaMinor } of desglose.alicuotas) {
        // Código 10051: el IVA es base × alícuota, con un centavo de margen.
        const esperado =
          Number(baseMinor) * (alicuota === "IVA_21" ? 0.21 : 0.105);
        expect(Math.abs(Number(ivaMinor) - esperado)).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("IVA de las notas de crédito", () => {
  const factura = [
    renglon(3 * 33_333, "IVA_21"),
    renglon(7_777, "IVA_10_5"),
    renglon(1_000, "EXENTO"),
  ];
  const suma = (notas: DesgloseIva[], campo: "netoGravadoMinor" | "ivaMinor") =>
    notas.reduce((s, nota) => s + BigInt(nota[campo]), 0n).toString();

  it("las parciales suman exactamente la factura", () => {
    const notas: DesgloseIva[] = [];
    for (const parte of [
      [renglon(33_333, "IVA_21")],
      [renglon(33_333, "IVA_21"), renglon(1_000, "EXENTO")],
      [renglon(33_333, "IVA_21"), renglon(7_777, "IVA_10_5")],
    ])
      notas.push(desglosarIva(parte, notas).desglose);
    const { desglose } = desglosarIva(factura);
    expect(suma(notas, "netoGravadoMinor")).toBe(desglose.netoGravadoMinor);
    expect(suma(notas, "ivaMinor")).toBe(desglose.ivaMinor);
  });

  it("nunca da importes negativos aunque una nota anterior no cuente", () => {
    const rara: DesgloseIva = {
      netoGravadoMinor: "84",
      ivaMinor: "16",
      exentoMinor: "0",
      alicuotas: [{ alicuota: "IVA_21", baseMinor: "84", ivaMinor: "16" }],
    };
    const { desglose } = desglosarIva([renglon(1, "IVA_21")], [rara]);
    expect(desglose.netoGravadoMinor).toBe("0");
    expect(desglose.ivaMinor).toBe("1");
  });
});

describe("cómo se imprime", () => {
  const vendido = {
    quantity: 2,
    unitPriceMinor: "12100",
    discountMinor: "2420",
    vatRate: "IVA_21" as const,
    netMinor: "18000",
  };
  it("la A, con precios sin IVA y su alícuota", () => {
    expect(renglonImpresoSegunLetra(1, vendido)).toEqual({
      unitPriceMinor: "10000",
      discountMinor: "2000",
      amountMinor: "18000",
      alicuota: "IVA 21 %",
    });
    // Sin descuento, un centavo de redondeo no se muestra como rebaja.
    expect(
      renglonImpresoSegunLetra(1, {
        ...vendido,
        unitPriceMinor: "33333",
        discountMinor: "0",
        netMinor: "55094",
      }).discountMinor,
    ).toBe("0");
  });
  it("la B y la C, con lo que se cobró", () => {
    for (const tipo of [6, 11])
      expect(renglonImpresoSegunLetra(tipo, vendido)).toEqual({
        unitPriceMinor: "12100",
        discountMinor: "2420",
        amountMinor: "21780",
        alicuota: null,
      });
  });
  it("los totales de la A y el recuadro de la B", () => {
    const { desglose } = desglosarIva([
      renglon(12_100, "IVA_21"),
      renglon(5_000, "EXENTO"),
    ]);
    expect(filasDeIva(desglose)).toEqual([
      { etiqueta: "Neto gravado", minor: "10000" },
      { etiqueta: "Exento", minor: "5000" },
      { etiqueta: "IVA 21 %", minor: "2100" },
    ]);
    expect(filasDeTransparencia(desglose)[0]).toEqual({
      etiqueta: "IVA Contenido",
      minor: "2100",
    });
  });
});

it("lee el desglose guardado y descarta el que no sirve", () => {
  const { desglose } = desglosarIva([renglon(12_100, "IVA_21")]);
  expect(leerDesglose(JSON.parse(JSON.stringify(desglose)))).toEqual(desglose);
  for (const malo of [
    null,
    undefined,
    {},
    { ...desglose, ivaMinor: "-1" },
    { ...desglose, alicuotas: [{ alicuota: "IVA_27" }] },
  ])
    expect(leerDesglose(malo)).toBeNull();
});
