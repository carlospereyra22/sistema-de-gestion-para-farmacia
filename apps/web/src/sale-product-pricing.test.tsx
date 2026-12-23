import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SaleProductPricing } from "./sale-product-pricing";

const dibujar = (
  extra: Partial<Parameters<typeof SaleProductPricing>[0]> = {},
) =>
  renderToStaticMarkup(
    <SaleProductPricing
      price={952_500}
      maximum={952_500}
      name="Aceite"
      disabled={false}
      onCommit={() => true}
      onInvalid={() => {}}
      onFinished={() => {}}
      onScan={() => {}}
      {...extra}
    />,
  );

it("el ajuste del renglón arranca en − (SISTEMA-184)", () => {
  expect(dibujar()).toContain("Aceite: descuento; cambiar a aumento");
  expect(dibujar()).toContain("Descuento por unidad de Aceite");
});

it("con el precio aumentado muestra + y no tacha el de lista", () => {
  const html = dibujar({ price: 1_047_750 });
  expect(html).toContain("Aceite: aumento; cambiar a descuento");
  expect(html).toContain('value="10"');
  expect(html).not.toContain("line-through");
});

it("con descuento tacha el precio de lista", () => {
  expect(dibujar({ price: 857_250 })).toContain("line-through");
});

it("sin permiso para subir el precio no ofrece el signo", () => {
  expect(dibujar({ puedeAumentar: false })).not.toContain("cambiar a aumento");
});
