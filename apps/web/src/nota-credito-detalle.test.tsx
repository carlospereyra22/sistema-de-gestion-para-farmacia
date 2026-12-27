import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { NotaCredito } from "./lib/api";
import { DetalleDeNota } from "./nota-credito-detalle";

const nota = {
  id: "1a871c01-0000-4000-8000-000000000000",
  saleId: "8e9c2d4e-0000-4000-8000-000000000000",
  createdAt: "2026-12-27T19:27:21.000Z",
  reason: "Devolución de prueba",
  totalMinor: "302600",
  refundMinor: "302600",
  accountMinor: "0",
  refundMethod: "CARD",
  items: [
    {
      saleItemId: "i1",
      name: "Jabón Plus",
      quantity: 2,
      amountMinor: "302600",
      restocked: true,
    },
  ],
  fiscal: null,
} as unknown as NotaCredito;

const ver = (
  props: Partial<Parameters<typeof DetalleDeNota>[0]> = {},
  cambios: object = {},
) =>
  renderToStaticMarkup(
    <DetalleDeNota
      token="t"
      organizationId="o"
      branchId="b"
      nota={{ ...nota, ...cambios }}
      onClose={() => {}}
      onCambio={() => {}}
      {...props}
    />,
  )
    .replace(/<!-- -->/g, "")
    .replaceAll("\u00a0", " ");

describe("detalle de una nota de crédito", () => {
  it("muestra qué se devolvió, cómo y por qué", () => {
    const html = ver();
    for (const texto of [
      "Nota interna 1A871C01",
      "Venta 8E9C2D4E",
      "$ 3.026,00 · Tarjeta",
      "Volvió al stock",
      "2 unidades",
      "$ 1.513,00",
      "Devolución de prueba",
      "Total acreditado",
      "Imprimir nota",
    ])
      expect(html).toContain(texto);
    expect(html).not.toContain("Devolver otro producto");
  });

  it("con productos sin devolver ofrece hacer otra", () => {
    expect(ver({ onDevolverMas: () => {} })).toContain(
      "Devolver otro producto",
    );
  });

  it("con más de una nota se pasa de una a otra", () => {
    const otra = { ...nota, id: "2b000000-0000-4000-8000-000000000000" };
    const html = ver({ otras: { notas: [nota, otra], onElegir: () => {} } });
    expect(html).toContain("Nota interna 2B000000");
    expect(html).toContain('aria-pressed="true"');
    // Con una sola no hay nada para elegir.
    expect(ver({ otras: { notas: [nota], onElegir: () => {} } })).not.toContain(
      "aria-pressed",
    );
  });

  it("rechazada por ARCA: se vuelve a emitir y no se imprime", () => {
    const html = ver(
      {},
      {
        fiscal: {
          status: "REJECTED",
          environment: "PRODUCTION",
          point: 1,
          number: null,
          detail: "Motivo de ARCA",
        },
      },
    );
    expect(html).toContain("Volver a emitir");
    expect(html).toContain("Motivo de ARCA");
    expect(html).not.toContain("Imprimir nota");
  });

  it("en revisión no se reenvía ni se imprime: la resuelve el encargado", () => {
    const html = ver(
      {},
      {
        fiscal: {
          status: "REVIEW",
          environment: "PRODUCTION",
          voucherType: 8,
          point: 1,
          number: 12,
          detail: null,
        },
      },
    );
    expect(html).toContain("NC B · sin número");
    expect(html).toContain("En revisión");
    for (const accion of ["Volver a emitir", "Consultar ARCA", "Imprimir nota"])
      expect(html).not.toContain(accion);
  });
});
