import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { SaleDocumentChoice } from "./sale-document-choice";
import { defaultSaleFiscalOptions } from "./lib/sale-fiscal-options";

it("offers a separate accessible settings button without pretending production is enabled", () => {
  const onChange = vi.fn();
  const onConfigure = vi.fn();
  const html = renderToStaticMarkup(
    <SaleDocumentChoice
      value="INVOICE"
      disabled={false}
      onChange={onChange}
      onConfigure={onConfigure}
      summary="Factura C a consumidor final, punto 00003"
    />,
  );
  expect(html).toContain('aria-label="Configuración de facturación"');
  expect(html).toContain('aria-haspopup="dialog"');
  expect(html.match(/<button/g)).toHaveLength(3);
  expect(html).toContain("Factura</button>");
  expect(html).not.toContain("Factura · prueba");
  expect(html).toContain("De prueba, sin validez fiscal");
  expect(html).toContain("Factura C a consumidor final, punto 00003");
  expect(onChange).not.toHaveBeenCalled();
  expect(onConfigure).not.toHaveBeenCalled();
});
it("locks all three actions while submitting", () => {
  const html = renderToStaticMarkup(
    <SaleDocumentChoice
      value="INVOICE"
      disabled
      onChange={vi.fn()}
      onConfigure={vi.fn()}
    />,
  );
  expect(html.match(/disabled=""/g)).toHaveLength(3);
});
it("disables only invoicing when configuration is missing, keeping settings accessible", () => {
  const html = renderToStaticMarkup(
    <SaleDocumentChoice
      value="INTERNAL"
      disabled={false}
      invoiceDisabled
      unavailableReason="Falta certificado"
      onChange={vi.fn()}
      onConfigure={vi.fn()}
    />,
  );
  expect(html.match(/disabled=""/g)).toHaveLength(1);
  expect(html).toContain("text-slate-400");
  expect(html).toContain("Falta certificado");
  expect(html).toContain("Factura</button>");
});
it("si estaba elegida la factura y no se puede, dice por qué y qué elegir", () => {
  const html = renderToStaticMarkup(
    <SaleDocumentChoice
      value="INVOICE"
      disabled={false}
      invoiceDisabled
      unavailableReason="La facturación de esta empresa está pausada."
      onChange={vi.fn()}
    />,
  );
  expect(html).toContain(
    "Elegí «Comprobante interno» para seguir · La facturación de esta empresa está pausada.</span>",
  );
});
it("does not label a production invoice as a test", () => {
  const html = renderToStaticMarkup(
    <SaleDocumentChoice
      value="INVOICE"
      disabled={false}
      environment="PRODUCTION"
      onChange={vi.fn()}
    />,
  );
  expect(html).toContain("Factura</button>");
  expect(html).not.toContain("sin validez fiscal");
});
it("keeps the internal ticket compact and defaults new fiscal options to final consumer", () => {
  const html = renderToStaticMarkup(
    <SaleDocumentChoice
      value="INTERNAL"
      disabled={false}
      onChange={vi.fn()}
      summary="Factura C a consumidor final"
    />,
  );
  expect(html).not.toContain("Factura C a consumidor final");
  expect(html).toContain("Comprobante interno</button>");
  expect(html).not.toContain(">Ticket<");
  expect(defaultSaleFiscalOptions).toEqual({ recipient: "FINAL_CONSUMER" });
});
it("avisa que la factura espera la caja si no hay una abierta", () => {
  const conCaja = renderToStaticMarkup(
    <SaleDocumentChoice value="INVOICE" disabled={false} onChange={vi.fn()} />,
  );
  expect(conCaja).not.toContain("entre a una caja");
  const sinCaja = renderToStaticMarkup(
    <SaleDocumentChoice
      value="INVOICE"
      disabled={false}
      sinCaja
      onChange={vi.fn()}
    />,
  );
  expect(sinCaja).toContain("Se emite cuando el cobro entre a una caja");
});
it("reserva siempre una línea de avisos para que el cobro no cambie de alto", () => {
  const linea = (html: string) => html.match(/<p class="[^"]*h-5[^"]*"/g);
  const interno = renderToStaticMarkup(
    <SaleDocumentChoice value="INTERNAL" disabled={false} onChange={vi.fn()} />,
  );
  const factura = renderToStaticMarkup(
    <SaleDocumentChoice
      value="INVOICE"
      disabled={false}
      sinCaja
      summary="Factura C a consumidor final"
      onChange={vi.fn()}
    />,
  );
  expect(linea(interno)).toHaveLength(1);
  expect(linea(factura)).toHaveLength(1);
  expect(interno).toContain("No va a ARCA");
  expect(factura.match(/<p[ >]/g)).toHaveLength(1);
});
