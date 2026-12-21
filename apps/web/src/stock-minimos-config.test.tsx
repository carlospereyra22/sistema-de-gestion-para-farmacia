import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StockMinimosConfig } from "./stock-minimos-config";

const render = (
  puedeEditar: boolean,
  sucursales = [{ id: "b1", name: "Centro" }],
) =>
  renderToStaticMarkup(
    <StockMinimosConfig
      token="t"
      organizationId="org"
      sucursales={sucursales}
      puedeEditar={puedeEditar}
    />,
  );

describe("mínimos para volver a pedir (SISTEMA-178)", () => {
  it("explica el orden y ofrece producto, laboratorio y categoría", () => {
    const html = render(true);
    expect(html).toContain("Mínimo para volver a pedir");
    expect(html).toContain("Manda el del producto");
    // Cada tipo en su pestaña, sin mezclarlos en una lista.
    expect(html).toContain('role="tablist"');
    for (const tipo of ["Categorías", "Laboratorios", "Productos"])
      expect(html).toContain(`>${tipo}<`);
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    // Arranca en Categorías, con su buscador.
    expect(html).toContain("Vale para todos los productos de la categoría");
    expect(html).toContain("Cargando mínimos");
    // Con una sola sucursal no hay selector.
    expect(html).not.toContain('aria-label="Sucursal"');
  });

  it("sin permiso de inventario se ve pero no se cambia", () => {
    const html = render(false);
    expect(html).not.toContain("Buscar una categoría para agregarle un mínimo");
    expect(html).not.toContain("Guardar mínimos");
    expect(html).toContain(
      "Sólo los cambia quien puede administrar el inventario",
    );
  });
});
