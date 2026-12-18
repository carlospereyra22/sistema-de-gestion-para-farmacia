import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { CompraMinimaCampos } from "./compra-minima";

const render = (importe: string | null) =>
  renderToStaticMarkup(
    <CompraMinimaCampos importe={importe} onChange={() => undefined} />,
  );

it("sin compra mínima no pide el importe", () => {
  const html = render(null);
  expect(html).toContain("No tiene");
  expect(html).not.toContain("Importe mínimo");
});

it("con compra mínima pide el importe", () => {
  const html = render("150.000,00");
  expect(html).toContain("Importe mínimo por compra");
  expect(html).toContain('value="150.000,00"');
});
