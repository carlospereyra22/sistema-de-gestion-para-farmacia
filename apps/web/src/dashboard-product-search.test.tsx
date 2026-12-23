import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  DashboardProductSearch,
  ResultadosDeProductos,
} from "./dashboard-product-search";
import { DashboardWelcome } from "./dashboard-welcome";
import type { CatalogProduct } from "./lib/api";

const producto = (id: string, name: string) =>
  ({
    id,
    name,
    active: true,
    saleUnit: "UNIT",
    laboratory: { id: "l", name: "Pampers" },
    category: { id: "c", name: "Pañales" },
    barcodes: [{ code: "7790001112223" }],
    prices: [],
  }) as unknown as CatalogProduct;

describe("buscador de productos de Inicio", () => {
  it("arranca con el campo solo, sin resultados", () => {
    const html = renderToStaticMarkup(
      <DashboardProductSearch
        token="t"
        organizationId="o"
        branchId="s"
        products={[]}
        stock={[]}
      />,
    );
    expect(html).toContain("Buscador de productos");
    expect(html).toContain('aria-label="Nombre, marca o código del producto"');
    expect(html).not.toContain("<li");
    expect(html).not.toMatch(/medicamento|laboratorio/i);
  });

  it("muestra precio y stock, y sólo deja vender lo que tiene los dos", () => {
    const filas = [
      {
        producto: producto("1", "Pañal G"),
        precioMinor: "1250000",
        disponible: 20,
      },
      {
        producto: producto("2", "Pañal XG"),
        precioMinor: "100",
        disponible: 0,
      },
      { producto: producto("3", "Óleo"), precioMinor: null, disponible: 4 },
    ];
    const html = renderToStaticMarkup(
      <ResultadosDeProductos
        filas={filas}
        token="t"
        organizationId="o"
        onVender={() => {}}
      />,
    );
    expect(html).toContain("12.500,00");
    expect(html).toContain("20 en stock");
    expect(html).toContain("Pampers · Pañales");
    expect(html).toContain("Sin stock");
    expect(html).toContain("Sin precio");
    expect(html.match(/disabled=""/g)).toHaveLength(2);
    expect(
      renderToStaticMarkup(
        <ResultadosDeProductos filas={filas} token="t" organizationId="o" />,
      ),
    ).not.toContain("Vender");
  });

  it("sin medicamentos la bienvenida no lleva la cruz de farmacia", () => {
    const cruz = "M161 24h27";
    expect(
      renderToStaticMarkup(<DashboardWelcome branchName="Centro" />),
    ).toContain(cruz);
    expect(
      renderToStaticMarkup(
        <DashboardWelcome branchName="Centro" conMedicamentos={false} />,
      ),
    ).not.toContain(cruz);
  });

  it("la pañalera tiene su propio dibujo, sin cruz ni pastilla", () => {
    const panalera = renderToStaticMarkup(
      <DashboardWelcome
        branchName="Centro"
        conMedicamentos={false}
        rubro="PANALERA"
      />,
    );
    const comercio = renderToStaticMarkup(
      <DashboardWelcome
        branchName="Centro"
        conMedicamentos={false}
        rubro="COMERCIO"
      />,
    );
    expect(panalera).not.toContain("M161 24h27");
    expect(panalera).toContain("M161 32c0-8");
    expect(comercio).not.toContain("M161 32c0-8");
  });
});
