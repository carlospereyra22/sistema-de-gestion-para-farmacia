import { describe, expect, it } from "vitest";

import {
  aclarar,
  acentoSeguro,
  comprobanteHtml,
  hojaHtml,
  pesos,
  remitosHtml,
  vencimientoCorto,
  type ComprobanteParaImprimir,
  type FotoRemito,
} from "./index";

const foto = (cambios: Partial<FotoRemito> = {}): FotoRemito => ({
  numero: "R 0001-00000002",
  fecha: "2026-11-27T18:34:29.470Z",
  comprobante: "REMITO",
  emisor: {
    nombre: "Droguería Demo",
    razonSocial: "Droguería Demo SA",
    cuit: "30712345671",
    condicionIva: "Responsable inscripto",
    domicilio: "San Martín 100",
    localidad: "Córdoba",
  },
  farmacia: {
    nombre: "Farmacia Belgrano",
    razonSocial: "Farmacia Belgrano SRL",
    cuit: "30712381193",
    condicionIva: "Responsable inscripto",
    domicilio: "Belgrano 1120",
    telefono: "351 1599",
  },
  operacion: {
    pedido: "P-00020",
    sucursal: "Depósito central",
    vendedor: "Ana",
    entrega: "PICKUP",
    direccionEntrega: null,
    fechaEntrega: "2026-11-28",
    condicionVenta: "Cuenta corriente",
  },
  renglones: [
    {
      codigo: "779",
      descripcion: "Amoxidal <500>",
      presentacion: "comp.x 16",
      etico: true,
      cantidad: 2,
      lote: "L1",
      vencimiento: "2027-10-31",
      precioUnitarioMinor: "100000",
      descuentoMinor: "0",
      importeMinor: "200000",
    },
    {
      codigo: null,
      descripcion: "Ibupirac",
      presentacion: null,
      etico: false,
      cantidad: 1,
      lote: null,
      vencimiento: null,
      precioUnitarioMinor: "50000",
      descuentoMinor: "5000",
      importeMinor: "45000",
    },
  ],
  totales: {
    subtotalMinor: "250000",
    descuentoMinor: "5000",
    totalMinor: "245000",
    pagadoMinor: "0",
  },
  nota: null,
  ...cambios,
});

describe("documentos (SISTEMA-124)", () => {
  it("las columnas para completar a mano salen en blanco y marcadas (SISTEMA-178)", () => {
    const html = hojaHtml({
      emisor: { nombre: "Farmacia", lineas: [] },
      letra: "X",
      leyendaLetra: "Documento no válido como factura",
      tipo: "Pedido de cotización",
      numero: "1",
      datos: [],
      recuadros: [],
      columnas: [
        { titulo: "Producto" },
        { titulo: "Precio unit.", tipo: "completar" },
      ],
      filas: [{ celdas: ["Zinc", ""] }],
      totales: [],
      leyenda: "Pedido",
    });
    expect(html).toContain('<th class="completar">Precio unit.</th>');
    expect(html).toContain('<td>Zinc</td><td class="completar"></td>');
    // Sin letra ni leyenda no se dibujan su recuadro ni el pie.
    const sinLetra = hojaHtml({
      emisor: { nombre: "Farmacia", lineas: [] },
      tipo: "Pedido de cotización",
      numero: "1",
      datos: [],
      recuadros: [],
      columnas: [{ titulo: "Producto" }],
      filas: [],
      totales: [],
    });
    expect(sinLetra).not.toContain('class="letra"');
    expect(sinLetra).not.toContain("<footer");
  });
  it("formatea plata sin float, vencimientos y colores", () => {
    expect(pesos("123456789")).toBe("$ 1.234.567,89");
    expect(pesos("-5")).toBe("- $ 0,05");
    expect(vencimientoCorto("2027-10-31")).toBe("10/27");
    expect(acentoSeguro("#ABCDEF")).toBe("#abcdef");
    expect(acentoSeguro("red; x")).toBe("#087f70");
    expect(aclarar("#000000", 0.5)).toBe("#808080");
  });

  it("el remito lleva letra R, cliente, operación, grupos, totales y firmas", () => {
    const html = remitosHtml([{ foto: foto() }], {
      plantilla: {
        accentColor: "#123456",
        footerText: "Gracias\npor elegirnos",
      },
    });
    expect(html).toContain("<title>Remito 0001-00000002</title>");
    expect(html).toContain("<strong>R</strong>");
    expect(html).toContain("Documento no válido como factura");
    expect(html).toContain("Farmacia Belgrano SRL");
    expect(html).toContain("P-00020");
    expect(html).toContain("Éticos · 1 renglón");
    expect(html).toContain("O.T.C. · 1 renglón");
    expect(html).toContain("10/27");
    expect(html).toContain("$ 2.450,00");
    expect(html).toContain("Recibió:");
    expect(html).toContain("Gracias<br>por elegirnos");
    expect(html).toContain("#123456");
    // El texto de los datos se escapa.
    expect(html).toContain("Amoxidal &lt;500&gt;");
    expect(html).not.toContain("Amoxidal <500>");
  });

  it("marca el remito anulado y arma original y duplicado", () => {
    const html = remitosHtml(
      [{ foto: foto(), anulado: true, motivoAnulacion: "Error" }],
      {
        copias: ["ORIGINAL", "DUPLICADO"],
      },
    );
    expect(html.match(/class="hoja"/g)).toHaveLength(2);
    expect(html).toContain("Remito anulado: Error");
    expect(html).toContain("Copia para la droguería");
  });

  const factura = (
    cambios: Partial<ComprobanteParaImprimir> = {},
  ): ComprobanteParaImprimir => ({
    clase: "FACTURA",
    letra: "A",
    codigo: "001",
    numero: "00003-00000012",
    fecha: "27/11/2026",
    emisor: {
      nombre: "Droguería Demo",
      razonSocial: "Droguería Demo SA",
      cuit: "30712345671",
    },
    cliente: { nombre: "Farmacia Belgrano", documento: "30711111111" },
    renglones: [
      {
        descripcion: "Ibupirac",
        cantidad: 2,
        precioUnitarioMinor: "1000",
        importeMinor: "2000",
      },
    ],
    totales: [{ etiqueta: "Total", minor: "2000", fuerte: true }],
    fiscal: {
      cae: "76123456789012",
      vencimientoCae: "07/12/2026",
      qrUrl: "https://www.arca.gob.ar/fe/qr/?p=eyJ2ZXIiOjF9",
    },
    ...cambios,
  });

  it("la factura lleva letra, código, CAE y el QR de ARCA", () => {
    const html = comprobanteHtml(factura());
    expect(html).toContain("<title>Factura A 00003-00000012</title>");
    expect(html).toContain("Cód. 001");
    expect(html).toContain("76123456789012");
    expect(html).toContain('aria-label="QR fiscal ARCA"');
    expect(html).toContain("Comprobante electrónico autorizado por ARCA.");
  });

  it("la de prueba avisa que no vale y no lleva QR", () => {
    const html = comprobanteHtml(
      factura({
        fiscal: {
          cae: "1",
          vencimientoCae: null,
          qrUrl: "https://www.arca.gob.ar/fe/qr/?p=x",
          prueba: true,
        },
      }),
    );
    expect(html).toContain("no tiene validez fiscal");
    expect(html).not.toContain("QR fiscal ARCA");
  });

  it("en un marco del ancho de la hoja se ve la hoja, no la versión de celular", () => {
    // La vista previa mide 794 px, lo mismo que la hoja (SISTEMA-191).
    const html = comprobanteHtml(factura());
    expect(html).toContain(".hoja{position:relative;width:794px");
    const cortes = [
      ...html.matchAll(/@media screen and \(max-width:(\d+)px\)/g),
    ];
    expect(cortes.length).toBeGreaterThan(0);
    for (const corte of cortes) expect(Number(corte[1])).toBeLessThan(794);
  });

  it("un QR que no es de ARCA no se dibuja", () => {
    const html = comprobanteHtml(
      factura({
        fiscal: {
          cae: "1",
          vencimientoCae: null,
          qrUrl: "https://otro.sitio/fe/qr/?p=x",
        },
      }),
    );
    expect(html).not.toContain("QR fiscal ARCA");
  });
});
