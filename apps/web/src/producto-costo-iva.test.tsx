import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CostoVigente } from "./lib/costo-producto";
import { ProductoCosto } from "./producto-costo-iva";

const dibujar = (
  costo: string,
  vigente: CostoVigente | null,
  compra: string | null,
) =>
  renderToStaticMarkup(
    <ProductoCosto
      precioMinor={600000n}
      costo={costo}
      onCosto={() => {}}
      vigente={vigente}
      costoUltimaCompra={compra}
      onPrecio={() => {}}
      margenEditable
    />,
  ).replace(/\u00a0/g, " ");

describe("El costo en la ficha (SISTEMA-222)", () => {
  const deCompra = { minor: "400000", origen: "COMPRA" } as const;

  it("con compras se puede escribir y dice de dónde sale", () => {
    const html = dibujar("4000", deCompra, "400000");
    expect(html).toContain('aria-label="Costo"');
    expect(html).not.toContain("disabled=");
    expect(html).toContain("Última compra");
    expect(html).not.toContain("A mano");
    expect(html).toContain('value="50"');
  });

  it("al cambiarlo recalcula el margen y muestra a cuál vuelve", () => {
    const html = dibujar("5000", deCompra, "400000");
    expect(html).toContain("A mano · Última compra $ 4.000,00");
    expect(html).toContain('value="20"');
    // Vacío, el margen es el de la última compra.
    const vacio = dibujar("", deCompra, "400000");
    expect(vacio).toContain("Vacío: vale la última compra, $ 4.000,00");
    expect(vacio).toContain('value="50"');
  });

  it("sin compras sigue igual", () => {
    expect(dibujar("", null, null)).toContain("Sin compras: a mano o vacío");
    expect(
      dibujar("4000", { minor: "400000", origen: "A_MANO" }, null),
    ).toContain("A mano");
  });
});
