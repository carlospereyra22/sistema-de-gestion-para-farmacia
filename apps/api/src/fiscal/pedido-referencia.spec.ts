import type { FiscalDocument } from "@prisma/client";
import { authXml } from "./arca-connection.service";
import { contenidoFiscal, pedidoDeCae } from "./comprobante-arca";
import { facturaCDeEjemplo } from "../../test/support/documento-fiscal";

/**
 * Pedido de referencia (SISTEMA-207): lo que se le manda a ARCA por una Factura C
 * y por su nota de crédito, tal como salía antes de unificar el motor y sumar A,
 * B y servicios. Los textos están escritos a mano a propósito: si uno cambia, las
 * farmacias que ya facturan en real empiezan a mandar otra cosa.
 */
const EMISOR = "20111111112";

const facturaC: FiscalDocument = {
  ...facturaCDeEjemplo,
  id: "factura",
  issuerCuit: EMISOR,
  point: 3,
  number: 127,
  date: "20261226",
  totalMinor: 1_234_505n,
};

const pedido = (doc: FiscalDocument, original?: FiscalDocument) =>
  pedidoDeCae(contenidoFiscal(doc, original), doc.number!);

const cabecera = (tipo: number) =>
  `<FeCAEReq><FeCabReq><CantReg>1</CantReg><PtoVta>3</PtoVta><CbteTipo>${tipo}</CbteTipo></FeCabReq>`;

describe("pedido de referencia a ARCA", () => {
  it("Factura C a consumidor final", () => {
    expect(pedido(facturaC)).toBe(
      cabecera(11) +
        "<FeDetReq><FECAEDetRequest><Concepto>1</Concepto>" +
        "<DocTipo>99</DocTipo><DocNro>0</DocNro>" +
        "<CbteDesde>127</CbteDesde><CbteHasta>127</CbteHasta><CbteFch>20261226</CbteFch>" +
        "<ImpTotal>12345.05</ImpTotal><ImpTotConc>0</ImpTotConc><ImpNeto>12345.05</ImpNeto>" +
        "<ImpOpEx>0</ImpOpEx><ImpTrib>0</ImpTrib><ImpIVA>0</ImpIVA>" +
        "<MonId>PES</MonId><MonCotiz>1</MonCotiz>" +
        "<CondicionIVAReceptorId>5</CondicionIVAReceptorId>" +
        "</FECAEDetRequest></FeDetReq></FeCAEReq>",
    );
  });

  it("Factura C a un cliente con CUIT", () => {
    expect(
      pedido({
        ...facturaC,
        totalMinor: 7n,
        docType: 80,
        docNumber: "30999999995",
        recipientVatId: 1,
      }),
    ).toBe(
      cabecera(11) +
        "<FeDetReq><FECAEDetRequest><Concepto>1</Concepto>" +
        "<DocTipo>80</DocTipo><DocNro>30999999995</DocNro>" +
        "<CbteDesde>127</CbteDesde><CbteHasta>127</CbteHasta><CbteFch>20261226</CbteFch>" +
        "<ImpTotal>0.07</ImpTotal><ImpTotConc>0</ImpTotConc><ImpNeto>0.07</ImpNeto>" +
        "<ImpOpEx>0</ImpOpEx><ImpTrib>0</ImpTrib><ImpIVA>0</ImpIVA>" +
        "<MonId>PES</MonId><MonCotiz>1</MonCotiz>" +
        "<CondicionIVAReceptorId>1</CondicionIVAReceptorId>" +
        "</FECAEDetRequest></FeDetReq></FeCAEReq>",
    );
  });

  it("nota de crédito C por una parte de la factura", () => {
    expect(
      pedido(
        {
          ...facturaC,
          id: "nota",
          kind: "CREDIT_NOTE",
          voucherType: 13,
          originalId: facturaC.id,
          number: 4,
          date: "20261227",
          totalMinor: 100_050n,
        },
        { ...facturaC, status: "AUTHORIZED" },
      ),
    ).toBe(
      cabecera(13) +
        "<FeDetReq><FECAEDetRequest><Concepto>1</Concepto>" +
        "<DocTipo>99</DocTipo><DocNro>0</DocNro>" +
        "<CbteDesde>4</CbteDesde><CbteHasta>4</CbteHasta><CbteFch>20261227</CbteFch>" +
        "<ImpTotal>1000.50</ImpTotal><ImpTotConc>0</ImpTotConc><ImpNeto>1000.50</ImpNeto>" +
        "<ImpOpEx>0</ImpOpEx><ImpTrib>0</ImpTrib><ImpIVA>0</ImpIVA>" +
        "<MonId>PES</MonId><MonCotiz>1</MonCotiz>" +
        "<CondicionIVAReceptorId>5</CondicionIVAReceptorId>" +
        "<CbtesAsoc><CbteAsoc><Tipo>11</Tipo><PtoVta>3</PtoVta><Nro>127</Nro>" +
        `<Cuit>${EMISOR}</Cuit><CbteFch>20261226</CbteFch></CbteAsoc></CbtesAsoc>` +
        "</FECAEDetRequest></FeDetReq></FeCAEReq>",
    );
  });

  it("en homologación sale el mismo pedido que en real", () => {
    expect(pedido({ ...facturaC, environment: "HOMOLOGATION" })).toBe(
      pedido(facturaC),
    );
  });

  it("va firmado con el CUIT de la farmacia", () => {
    expect(
      authXml({ token: "ficha", sign: "firma", cuit: EMISOR, version: 1 }),
    ).toBe(
      `<Auth><Token>ficha</Token><Sign>firma</Sign><Cuit>${EMISOR}</Cuit></Auth>`,
    );
  });
});
