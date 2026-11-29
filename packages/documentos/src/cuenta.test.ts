import { describe, expect, it } from "vitest";

import { notaInternaHtml, reciboHtml } from "./index";

describe("recibo y nota interna (SISTEMA-124)", () => {
  it("el recibo lleva lo que cancela, medios, saldo y firmas", () => {
    const html = reciboHtml(
      { nombre: "Droguería Demo", cuit: "30712345671" },
      { nombre: "Farmacia Belgrano", razonSocial: "Farmacia Belgrano SRL" },
      {
        numero: "Recibo 0001-00000004",
        fecha: "2026-11-20T13:00:00Z",
        importeMinor: "120000",
        medios: [{ medio: "Transferencia", importeMinor: "120000" }],
        comprobantes: [
          { nombre: "Remito R 0001-00000010", importeMinor: "120000" },
        ],
        referencia: null,
        saldoDespuesMinor: "30000",
      },
    );
    expect(html).toContain("<strong>X</strong>");
    expect(html).toContain("N° 0001-00000004");
    expect(html).toContain("Remito R 0001-00000010");
    expect(html).toContain("Transferencia");
    expect(html).toContain("$ 300,00");
    expect(html).toContain("Recibió:");
  });

  it("la nota interna dice qué volvió al stock y cómo se acreditó", () => {
    const html = notaInternaHtml({
      numero: "NC-1A2B",
      fecha: "2026-11-20T13:00:00Z",
      motivo: "Vencido",
      emisor: { nombre: "Droguería Demo", razonSocial: null, cuit: null },
      farmacia: "Farmacia Belgrano",
      cuitFarmacia: null,
      pedido: "P-00020",
      renglones: [
        {
          descripcion: "Ibupirac",
          cantidad: 1,
          importeMinor: "5000",
          repuesto: true,
        },
      ],
      totalMinor: "5000",
      aCuentaMinor: "5000",
      devueltoMinor: "0",
    });
    expect(html).toContain("Nota de crédito");
    expect(html).toContain("Volvió al stock");
    expect(html).toContain("Bajó de la cuenta corriente");
    expect(html).not.toContain("Quedó a favor");
  });
});
