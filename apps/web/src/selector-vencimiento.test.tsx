import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SelectorVencimiento } from "./selector-vencimiento";

describe("SelectorVencimiento", () => {
  it("muestra sólo mes y año, con el botón del calendario", () => {
    const html = renderToStaticMarkup(
      <SelectorVencimiento
        label="Vencimiento del lote"
        value="2027-05-31"
        onChange={() => {}}
      />,
    );
    expect(html).toContain('value="05/2027"');
    expect(html).toContain('placeholder="MM/AAAA"');
    expect(html).toContain("Elegir el mes de vencimiento del lote");
  });

  it("el lote existente se ve pero no se cambia", () => {
    const html = renderToStaticMarkup(
      <SelectorVencimiento
        label="Vencimiento del lote"
        value="2027-05-18"
        onChange={() => {}}
        readOnly
      />,
    );
    expect(html).toContain('value="05/2027"');
    expect(html).toContain("readOnly");
    expect(html).not.toContain("Elegir el mes");
  });
});
