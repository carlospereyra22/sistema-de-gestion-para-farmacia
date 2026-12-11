import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SaleCurrentPanel } from "./sale-current-panel";

const render = (lineCount: number, checkoutDisabled = false) =>
  renderToStaticMarkup(
    <SaleCurrentPanel
      lineCount={lineCount}
      unitCount={lineCount ? 4 : 0}
      totalMinor={1_707_000}
      submitting={false}
      checkoutDisabled={checkoutDisabled}
      context={<span>Cliente</span>}
      lines={<div>Líneas</div>}
      discount={<span>Descuento general</span>}
      onClear={() => {}}
      onCheckout={() => {}}
    />,
  );

it("summarizes the cart and shows a single large total with Cobrar", () => {
  const html = render(3);
  expect(html).toContain("Venta actual");
  expect(html).toContain("3 productos en el carrito · 4 unidades");
  expect(html).toContain("Total a cobrar");
  expect(html).toContain("(4 unidades)");
  expect(html.match(/text-\[28px\]/g)).toHaveLength(1);
  expect(html).toContain("Cobrar");
  // El atajo queda como ayuda del botón, no dentro de él.
  expect(html).toContain('title="Cobrar (Ctrl + Enter)"');
  expect(html).not.toContain("<kbd");
  expect(html).toContain("Vaciar venta");
});

it("invites to start and disables Cobrar on an empty sale", () => {
  const html = render(0, true);
  expect(html).toContain("Agregá productos para comenzar");
  expect(html).not.toContain("Vaciar venta");
  expect(html).toMatch(
    /<button type="button" disabled=""[^>]*sale-checkout-button/,
  );
});

it("deja el ⋯ siempre a la derecha: Vaciar venta aparece a su izquierda", () => {
  const html = renderToStaticMarkup(
    <SaleCurrentPanel
      lineCount={1}
      unitCount={1}
      totalMinor={100}
      submitting={false}
      checkoutDisabled={false}
      headerActions={<button type="button">Más opciones</button>}
      context={<span>Cliente</span>}
      lines={<div>Líneas</div>}
      discount={<span>Descuento general</span>}
      prize={<span>Premio AAAA-2222</span>}
      onClear={() => {}}
      onCheckout={() => {}}
    />,
  );
  expect(html.indexOf("Vaciar venta")).toBeLessThan(
    html.indexOf("Más opciones"),
  );
  expect(html).toContain("Premio AAAA-2222");
});
