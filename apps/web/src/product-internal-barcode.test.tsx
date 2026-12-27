import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ProductInternalBarcode } from "./product-internal-barcode";
it("bounds the dialog independently of workspace overflow styles", () => {
  const html = renderToStaticMarkup(
    <ProductInternalBarcode
      token="test"
      organizationId="org"
      productId="product"
      draftName="Producto"
      draftSaleUnit="UNIT"
      pending={false}
      onPendingChange={() => {}}
    />,
  );
  expect(html).toContain("width:min(560px, calc(100vw - 32px))");
  expect(html).not.toContain("max-w-3xl");
});
it("muestra el código generado antes de guardar", () => {
  const html = renderToStaticMarkup(
    <ProductInternalBarcode
      token="test"
      organizationId="org"
      draftName="Alcohol en gel"
      draftSaleUnit="UNIT"
      pending
      propuesta={{ productId: "nuevo", code: "SG123456789012" }}
      onPendingChange={() => {}}
    />,
  );
  // En el botón del formulario; la etiqueta espera el diseño de la empresa.
  expect(html.match(/>SG123456789012</g)).toHaveLength(1);
  expect(html).toContain("Trayendo el diseño de la etiqueta");
  expect(html).not.toContain("Imprimir");
  expect(html).toContain("Alcohol en gel");
  expect(html).toContain("Descartar código");
  expect(html).toContain("se descarta y las etiquetas impresas no sirven");
});
it("descartado, el código deja de verse", () => {
  const html = renderToStaticMarkup(
    <ProductInternalBarcode
      token="test"
      organizationId="org"
      draftName="Alcohol en gel"
      draftSaleUnit="UNIT"
      pending={false}
      onPendingChange={() => {}}
    />,
  );
  expect(html).not.toContain("SG1");
  expect(html).not.toContain("Imprimir");
});
it("places the code action beside the product title, above the scrolling form", () => {
  const source = readFileSync(
    new URL("./productos-workspace.tsx", import.meta.url),
    "utf8",
  );
  const title = source.indexOf(
    '{editingProduct ? "Editar producto" : "Nuevo producto"}',
  );
  const action = source.indexOf("<ProductInternalBarcode", title);
  const body = source.indexOf("data-product-editor-body", title);
  expect(action).toBeGreaterThan(title);
  expect(action).toBeLessThan(body);
});
