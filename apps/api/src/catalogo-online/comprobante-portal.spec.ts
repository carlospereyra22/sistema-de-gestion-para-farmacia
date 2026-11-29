import {
  facturaParaElPortal,
  type FacturaGuardada,
} from "./comprobante-portal";

const autorizada = (
  cambios: Partial<FacturaGuardada> = {},
): FacturaGuardada => ({
  environment: "HOMOLOGATION",
  status: "AUTHORIZED",
  voucherType: 1,
  point: 3,
  number: 12,
  date: "20261120",
  totalMinor: 190000,
  cae: "76123456789012",
  caeExpires: "20261130",
  issuer: {
    legalName: "Farmacia Demo SA",
    cuit: "30712345671",
    vatCondition: "REGISTERED",
    address: "San Martín 100",
    city: "Córdoba",
    province: "Córdoba",
    grossIncomeId: "123-456",
    activityStart: "2020-01-02",
  },
  saleSnapshot: {
    cashier: "Cajera interna",
    branchName: "Depósito central",
    recipient: {
      name: "Farmacia Belgrano",
      docNumber: "30711111111",
      vatId: 1,
    },
    items: [
      {
        name: "Ibuprofeno 400",
        quantity: 2,
        unitPriceMinor: "100000",
        discountMinor: "10000",
        amountMinor: "200000",
      },
    ],
  },
  docType: 80,
  docNumber: "30711111111",
  ...cambios,
});

describe("factura en Mi cuenta (SISTEMA-124)", () => {
  it("arma la factura con emisor, receptor, renglones y CAE", () => {
    const factura = facturaParaElPortal(autorizada());
    expect(factura).toMatchObject({
      letra: "A",
      codigo: "001",
      numero: "00003-00000012",
      fecha: "20/11/2026",
      prueba: true,
      emisor: {
        razonSocial: "Farmacia Demo SA",
        cuit: "30712345671",
        condicionIva: "Responsable inscripto",
        domicilio: "San Martín 100, Córdoba, Córdoba",
        ingresosBrutos: "123-456",
        inicioActividades: "02/01/2020",
      },
      receptor: {
        nombre: "Farmacia Belgrano",
        documento: "30711111111",
        condicionIva: "Responsable inscripto",
      },
      renglones: [
        {
          descripcion: "Ibuprofeno 400",
          cantidad: 2,
          precioUnitarioMinor: "100000",
          descuentoMinor: "10000",
          importeMinor: "190000",
        },
      ],
      subtotalMinor: "200000",
      descuentoMinor: "10000",
      totalMinor: "190000",
      cae: "76123456789012",
      vencimientoCae: "30/11/2026",
      // La de prueba no lleva QR de ARCA.
      qrUrl: null,
    });
    // Nada de la gestión: ni el cajero ni la sucursal.
    expect(JSON.stringify(factura)).not.toMatch(/Cajera|Depósito/);
  });

  it("la de producción lleva el QR de ARCA", () => {
    const factura = facturaParaElPortal(
      autorizada({ environment: "PRODUCTION" }),
    );
    expect(factura?.prueba).toBe(false);
    expect(factura?.qrUrl).toMatch(
      /^https:\/\/www\.arca\.gob\.ar\/fe\/qr\/\?p=/,
    );
  });

  it("sólo muestra facturas autorizadas", () => {
    expect(facturaParaElPortal(autorizada({ status: "PENDING" }))).toBeNull();
    expect(facturaParaElPortal(autorizada({ cae: null }))).toBeNull();
    expect(facturaParaElPortal(autorizada({ number: null }))).toBeNull();
  });
});
