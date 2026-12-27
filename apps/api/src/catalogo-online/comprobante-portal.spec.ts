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
  totalMinor: 190000n,
  vatDetail: {
    netoGravadoMinor: "157025",
    ivaMinor: "32975",
    exentoMinor: "0",
    alicuotas: [{ alicuota: "IVA_21", baseMinor: "157025", ivaMinor: "32975" }],
  },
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
      address: "Belgrano 1120, Córdoba",
    },
    items: [
      {
        name: "Ibuprofeno 400",
        quantity: 2,
        unitPriceMinor: "100000",
        discountMinor: "10000",
        amountMinor: "190000",
        vatRate: "IVA_21",
        netMinor: "157025",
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
        domicilio: "Belgrano 1120, Córdoba",
      },
      renglones: [
        {
          descripcion: "Ibuprofeno 400",
          cantidad: 2,
          // La A se imprime con los precios sin IVA.
          alicuota: "IVA 21 %",
          precioUnitarioMinor: "82645",
          descuentoMinor: "8264",
          importeMinor: "157025",
        },
      ],
      iva: { netoGravadoMinor: "157025", ivaMinor: "32975" },
      leyendas: [],
      totalMinor: "190000",
      cae: "76123456789012",
      vencimientoCae: "30/11/2026",
      // La de prueba no lleva QR de ARCA.
      qrUrl: null,
    });
    // Nada de la gestión: ni el cajero ni la sucursal.
    expect(JSON.stringify(factura)).not.toMatch(/Cajera|Depósito/);
  });

  it("una nota de débito dice qué es y a qué factura se suma (SISTEMA-207)", () => {
    expect(facturaParaElPortal(autorizada())).toMatchObject({
      clase: "FACTURA",
      asociado: null,
    });
    const nota = autorizada({ voucherType: 2 });
    expect(
      facturaParaElPortal({
        ...nota,
        saleSnapshot: {
          ...(nota.saleSnapshot as object),
          originalNumber: "00003-00000011",
        },
      }),
    ).toMatchObject({
      clase: "NOTA_DEBITO",
      letra: "A",
      codigo: "002",
      asociado: "00003-00000011",
    });
  });

  it("la B y la C muestran el precio final", () => {
    for (const [voucherType, letra] of [
      [6, "B"],
      [11, "C"],
    ] as const)
      expect(facturaParaElPortal(autorizada({ voucherType }))).toMatchObject({
        letra,
        renglones: [
          {
            alicuota: null,
            precioUnitarioMinor: "100000",
            descuentoMinor: "10000",
            importeMinor: "190000",
          },
        ],
        totalMinor: "190000",
      });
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
