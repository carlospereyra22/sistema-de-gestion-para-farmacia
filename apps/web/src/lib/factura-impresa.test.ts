import { describe, expect, it } from "vitest";
import { desglosarIva, LEYENDA_A_MONOTRIBUTISTA } from "@gestion/fiscal";
import { a4DocumentHtml } from "./a4-document";
import type { FiscalTrial } from "./api";
import { trialTicketData } from "./fiscal-trial-ticket";
import { thermalTicketHtml } from "./thermal-ticket";

// Factura A, B y C impresas en 80 mm y en A4 (SISTEMA-207): una venta de $1.710
// con un remedio exento de $500 y una crema de $1.210 con 21 % adentro.
const { desglose, netosMinor } = desglosarIva([
  { importeMinor: 50_000n, alicuota: "EXENTO" },
  { importeMinor: 121_000n, alicuota: "IVA_21" },
]);

const factura = (
  voucherType: number,
  vatId: number,
  condicionDelEmisor: "REGISTERED" | "MONOTAX" = "REGISTERED",
): FiscalTrial => {
  const conIva = condicionDelEmisor === "REGISTERED";
  const renglon = (
    name: string,
    unitPriceMinor: string,
    vatRate: "EXENTO" | "IVA_21",
    neto: bigint,
  ) => ({
    name,
    quantity: 1,
    unitPriceMinor,
    discountMinor: "0",
    amountMinor: unitPriceMinor,
    ...(conIva ? { vatRate, netMinor: neto.toString() } : {}),
  });
  return {
    environment: "PRODUCTION",
    kind: "INVOICE",
    qrUrl: "https://www.arca.gob.ar/fe/qr/?p=eyJ2ZXIiOjF9",
    id: "f1",
    requestId: "f1",
    point: 3,
    voucherType,
    number: 127,
    date: "20261228",
    totalMinor: 171_000,
    status: "AUTHORIZED",
    sourceSaleId: "v1",
    saleSnapshot: {
      store: { name: "Farmacia de prueba" },
      branchName: "Central",
      recipient: {
        name: "Comercio SRL",
        docNumber: "30222222229",
        vatId,
        address: "Belgrano 1120, Posadas",
      },
      items: [
        renglon("Amoxicilina 500", "50000", "EXENTO", netosMinor[0]!),
        renglon("Crema de manos", "121000", "IVA_21", netosMinor[1]!),
      ],
    },
    vatDetail: conIva ? desglose : null,
    cae: "76123456789012",
    caeExpires: "20270107",
    detail: null,
    issuer: {
      legalName: "Farmacia de prueba SRL",
      cuit: "30111111118",
      vatCondition: condicionDelEmisor,
      address: "Calle 123",
      city: "Posadas",
      province: "Misiones",
      postalCode: "3300",
      grossIncomeId: "901-1",
      activityStart: "2020-01-01",
    },
  };
};
const impresa = (trial: FiscalTrial) => {
  const { ticket, fiscal } = trialTicketData(trial);
  const texto = (html: string) =>
    html
      .replace(/<style[\s\S]*?<\/style>/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;|\u00a0/g, " ")
      .replace(/\s+/g, " ");
  return [
    ["80 mm", texto(thermalTicketHtml(ticket, "", fiscal))],
    [
      "A4",
      texto(
        a4DocumentHtml(
          ticket,
          { accentColor: "#0F766E", footerText: "", logo: null },
          fiscal,
        ),
      ),
    ],
  ] as const;
};

describe("la nota de débito impresa", () => {
  const b = factura(6, 5);
  it.each(
    impresa({
      ...b,
      kind: "DEBIT_NOTE",
      voucherType: 7,
      number: 1,
      saleSnapshot: { ...b.saleSnapshot!, originalNumber: "00003-00000127" },
    }),
  )("dice qué es y a qué factura se suma, en %s", (_formato, texto) => {
    expect(texto).toMatch(/Nota de débito/i);
    expect(texto).toMatch(/00003-00000001/);
    expect(texto).toMatch(
      /(Factura|Comprobante) asociad[ao]:? 00003-00000127/i,
    );
    // La B informa el IVA que contiene, también acá.
    expect(texto).toMatch(/Transparencia Fiscal al Consumidor/i);
    expect(texto).not.toMatch(/nota de crédito|gracias por tu compra/i);
  });
  it("lleva el código de ARCA en el A4", () => {
    const [, [, texto]] = impresa({
      ...factura(1, 1),
      kind: "DEBIT_NOTE",
      voucherType: 2,
    });
    expect(texto).toContain("Cód. 002");
  });
});

describe("la factura impresa", () => {
  it.each(impresa(factura(1, 1)))(
    "la A separa el neto y el IVA, en %s",
    (_formato, texto) => {
      expect(texto).toMatch(/Neto gravado:? \$? ?1\.000,00/i);
      expect(texto).toMatch(/IVA 21 %:? \$? ?210,00/i);
      expect(texto).toMatch(/Exento:? \$? ?500,00/i);
      expect(texto).toContain("1.710,00");
      expect(texto).toMatch(/Domicilio:? Belgrano 1120, Posadas/i);
      expect(texto).toContain("00003-00000127");
      expect(texto).toContain("76123456789012");
      expect(texto).not.toMatch(/Transparencia/i);
      expect(texto).not.toContain(LEYENDA_A_MONOTRIBUTISTA);
    },
  );
  it.each(impresa(factura(1, 6)))(
    "la A a un monotributista lleva su leyenda, en %s",
    (_formato, texto) => {
      expect(texto).toContain(LEYENDA_A_MONOTRIBUTISTA);
    },
  );
  it.each(impresa(factura(51, 1)))(
    "la A con retención lo dice, en %s",
    (_formato, texto) => {
      expect(texto).toContain("OPERACIÓN SUJETA A RETENCIÓN");
    },
  );
  it.each(impresa(factura(6, 5)))(
    "la B lleva el precio final y el IVA que contiene, en %s",
    (_formato, texto) => {
      expect(texto).toMatch(/Transparencia Fiscal al Consumidor/i);
      expect(texto).toContain("1.210,00");
      expect(texto).toContain("210,00");
      expect(texto).not.toMatch(/Neto gravado/i);
    },
  );
  it.each(impresa(factura(11, 5, "MONOTAX")))(
    "la C nunca habla de IVA contenido, en %s",
    (_formato, texto) => {
      expect(texto).not.toMatch(/Transparencia|Neto gravado|IVA 21/i);
      expect(texto).toContain("1.710,00");
      expect(texto).toContain("Monotributista");
    },
  );
});
