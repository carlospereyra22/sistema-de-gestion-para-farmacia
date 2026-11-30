import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProductGenericSwitch } from "./product-generic-switch";

describe("ProductGenericSwitch", () => {
  it("muestra el switch apagado con No", () => {
    const html = renderToStaticMarkup(
      <ProductGenericSwitch checked={false} onChange={() => undefined} />,
    );
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-label="Es genérico"');
    expect(html).not.toContain('checked=""');
    expect(html).toContain(">No<");
  });

  it("muestra Sí cuando el medicamento es genérico", () => {
    const html = renderToStaticMarkup(
      <ProductGenericSwitch checked onChange={() => undefined} />,
    );
    expect(html).toContain('checked=""');
    expect(html).toContain(">Sí<");
  });
});
