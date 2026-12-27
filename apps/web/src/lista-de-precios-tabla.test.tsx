import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CatalogProduct } from "./lib/api";
import { ListaDePreciosTabla } from "./lista-de-precios-tabla";

const producto = {
  id: "p1",
  name: "Acimed",
  presentation: "20 mg cáps.x 28",
  category: {
    id: "c",
    name: "Venta libre",
    path: "Medicamentos › Venta libre",
  },
  laboratory: { id: "l", name: "Lagos" },
  barcodes: [],
  prices: [{ amountMinor: "10000" }],
  saleUnit: "BOX",
} as unknown as CatalogProduct;

const dibujar = (
  cambios: Partial<Parameters<typeof ListaDePreciosTabla>[0]> = {},
) =>
  renderToStaticMarkup(
    <ListaDePreciosTabla
      token="t"
      organizationId="o"
      filas={[producto]}
      precios={new Map([["p1", "10000"]])}
      borrador={{}}
      elegidos={new Set()}
      ocupado={false}
      cargando={false}
      pie={null}
      onElegir={vi.fn()}
      onElegirPagina={vi.fn()}
      onPrecio={vi.fn()}
      onEditar={vi.fn()}
      onAjustar={vi.fn()}
      onQuitar={vi.fn()}
      {...cambios}
    />,
  );

describe("tabla de una lista de precios (SISTEMA-209)", () => {
  it("muestra el producto, dónde está y sus acciones", () => {
    const html = dibujar();
    expect(html).toContain("Medicamentos › Venta libre");
    expect(html).toContain("Lagos");
    expect(html).toContain('aria-label="Editar producto Acimed"');
    expect(html).toContain('aria-label="Ajustar el precio de Acimed"');
    expect(html).toContain('aria-label="Quitar Acimed de esta lista"');
    expect(html).not.toContain("+10 %");
  });

  it("del Precio general no se quita nada", () => {
    expect(dibujar({ onQuitar: undefined })).not.toContain("Quitar Acimed");
  });

  it("muestra cuánto cambia lo que todavía no se guardó", () => {
    const html = dibujar({
      borrador: {
        p1: { productId: "p1", expectedMinor: "10000", amountMinor: "11000" },
      },
    });
    expect(html).toContain("+10 %");
  });

  it("sólo dice que no hay productos cuando se sabe", () => {
    expect(dibujar({ filas: [] })).toContain("aria-hidden");
    expect(dibujar({ filas: [] })).not.toContain("No hay");
    expect(dibujar({ filas: [], vacio: "No hay productos." })).toContain(
      "No hay productos.",
    );
  });
});
