import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SaleGeneralDiscount } from "./sale-general-discount";

it("offers percent and amount modes with an accessible input", () => {
  const html = renderToStaticMarkup(
    <SaleGeneralDiscount
      subtotalMinor={1_000_000}
      discountMinor={0}
      totalDiscountMinor={0}
      disabled={false}
      onApply={() => {}}
      onInvalid={() => {}}
    />,
  );
  expect(html).toContain("Descuento general");
  expect(html).toContain('aria-label="Descuento en porcentaje"');
  expect(html).toContain('aria-label="Descuento en pesos"');
  expect(html).toContain('aria-pressed="true"');
  expect(html).toContain('aria-label="Porcentaje de descuento general"');
  // El modo elegido (%) queda marcado al lado del número.
  expect(html).toMatch(
    /aria-pressed="true"[^>]*aria-label="Descuento en porcentaje"/,
  );
});

const dibujar = (extra: Partial<Parameters<typeof SaleGeneralDiscount>[0]>) =>
  renderToStaticMarkup(
    <SaleGeneralDiscount
      subtotalMinor={1_000_000}
      discountMinor={0}
      totalDiscountMinor={0}
      disabled={false}
      onApply={() => {}}
      onInvalid={() => {}}
      {...extra}
    />,
  );

it("arranca en descuento y deja elegir + o − (SISTEMA-184)", () => {
  const html = dibujar({});
  expect(html).toContain('aria-label="Descuento general; cambiar a aumento"');
  // El signo va a la izquierda del importe y % / $ a la derecha.
  const lugar = (texto: string) => html.indexOf(texto);
  expect(lugar("cambiar a aumento")).toBeLessThan(lugar("<input"));
  expect(lugar("<input")).toBeLessThan(lugar("Descuento en pesos"));
});

it("sin permiso para subir el precio no ofrece el signo", () => {
  const html = dibujar({ puedeAumentar: false });
  expect(html).not.toContain("cambiar a aumento");
  expect(html).toContain("Descuento general");
  expect(dibujar({ puedeDescontar: false })).toContain("Aumento general");
});

it("en pantalla avisa cuánto aumentó, aclarando que no sale en el ticket", () => {
  const html = dibujar({ totalSurchargeMinor: 95_250 });
  expect(html).toContain("952,50");
  expect(html).toContain("No sale en el ticket");
});
