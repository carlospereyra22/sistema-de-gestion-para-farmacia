import { Contexto } from "./lib/memoria-de-pantallas";
import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { CatalogProduct } from "./lib/api";
import { SaleCatalogTable } from "./sale-catalog-table";
import { motivoSinProductos } from "./lib/motivo-sin-productos";

const product = (
  id: string,
  name: string,
  extra: Partial<CatalogProduct> = {},
): CatalogProduct =>
  ({
    id,
    name,
    activeIngredient: null,
    concentration: null,
    pharmaceuticalForm: null,
    presentation: null,
    barcodes: [],
    category: null,
    prices: [{ amountMinor: "578000" }],
    ...extra,
  }) as CatalogProduct;

const render = (selectedId?: string) =>
  renderToStaticMarkup(
    <SaleCatalogTable
      token="t"
      organizationId="o"
      idPrefix="catalogo"
      selectedId={selectedId}
      onSelect={() => {}}
      onAdd={() => {}}
      rows={[
        {
          product: product("p1", "Omeprazol 20 mg", {
            isMedication: true,
            activeIngredient: "Omeprazol",
            concentration: "20 mg",
            pharmaceuticalForm: "Cápsulas",
            presentation: "Caja x 14",
            category: { id: "c1", name: "Gastro" },
          }),
          available: 41,
          expired: 0,
        },
        { product: product("p2", "Loratadina"), available: 3, expired: 0 },
        {
          product: product("p3", "Ibuprofeno", { prices: [] }),
          available: 0,
          expired: 16,
        },
      ]}
    />,
  );

it("renders an accessible catalog grid with category, stock and price", () => {
  const html = render();
  expect(html).toContain('aria-label="Catálogo de productos"');
  expect(html).toContain('role="grid"');
  expect(html).toContain("20 mg · Caja x 14");
  expect(html).not.toContain("Cápsulas");
  expect(html).toContain("Gastro");
  expect(html).toContain('aria-label="Omeprazol 20 mg, 41 disponibles, $');
  // Productos que no son medicamento sin datos cargados, como antes.
  expect(html).toContain("Sin detalle farmacéutico");
});

it("flags low stock, no stock and expired units", () => {
  const html = render();
  expect(html).toContain("text-amber-700");
  expect(html).toContain("Sin stock");
  expect(html).toContain("16 vencidas · no vendibles");
  expect(html).toContain("Ibuprofeno, sin stock, sin precio");
});

it("marks the selected row", () => {
  const html = render("p2");
  expect(html).toContain('id="catalogo-p2" aria-selected="true"');
  expect(html).toContain('id="catalogo-p1" aria-selected="false"');
  expect(html).toContain("shadow-[inset_3px_0_0_var(--color-marca-600)]");
});

it("explains an empty search", () => {
  const html = renderToStaticMarkup(
    <SaleCatalogTable
      token="t"
      organizationId="o"
      idPrefix="catalogo"
      rows={[]}
      hiddenCount={0}
      onSelect={() => {}}
      onAdd={() => {}}
    />,
  );
  expect(html).toContain("No hay productos para esta búsqueda.");
});

it("sin haber buscado nada, la lista vacía dice por qué (SISTEMA-194)", () => {
  const motivo = (
    datos: Partial<Parameters<typeof motivoSinProductos>[0]> = {},
  ) =>
    motivoSinProductos({
      busqueda: "",
      conFiltro: false,
      soloConStock: true,
      ...datos,
    });
  expect(motivo()).toBe("No hay productos con stock en esta sucursal.");
  expect(motivo({ soloConStock: false })).toBe(
    "Todavía no hay productos cargados.",
  );
  expect(motivo({ busqueda: "ibu" })).toMatch(/esta búsqueda/);
  expect(motivo({ conFiltro: true })).toMatch(/esta búsqueda/);
});

it("al revalidar muestra las filas anteriores sólo para la misma consulta y deshabilita su selección", () => {
  const filas = [
    { product: product("p1", "Vitamina de prueba"), available: 7, expired: 0 },
  ];
  const tabla = (clave: string) =>
    renderToStaticMarkup(
      <Contexto.Provider
        value={{
          inventario: {},
          compras: {},
          ofertas: {},
          productos: { pagina: {}, metricas: {} },
          pagar: { pagina: {}, opciones: {} },
          ventas: { clave: "original", filas },
        }}
      >
        <SaleCatalogTable
          clave={clave}
          esperando
          token="t"
          organizationId="o"
          idPrefix="catalogo"
          rows={[]}
          onSelect={() => {}}
          onAdd={() => {}}
        />
      </Contexto.Provider>,
    );
  const anterior = tabla("original");
  expect(anterior).toContain("Vitamina de prueba");
  expect(anterior).toContain('aria-disabled="true"');
  expect(anterior).toContain("Actualizando");
  expect(tabla("nueva")).not.toContain("Vitamina de prueba");
  expect(tabla("nueva")).toContain("Buscando productos");
  // El cartel ocupa su lugar pero sólo se ve si la respuesta tarda.
  expect(tabla("nueva")).toContain("aparece-si-tarda");
});

it("si la búsqueda falló lo dice, en vez de «No hay productos»", () => {
  const html = renderToStaticMarkup(
    <SaleCatalogTable
      token="t"
      organizationId="o"
      idPrefix="catalogo"
      rows={[]}
      sinResultados="No se pudo buscar. Probá de nuevo."
      onSelect={() => {}}
      onAdd={() => {}}
    />,
  );
  expect(html).toContain("No se pudo buscar. Probá de nuevo.");
  expect(html).not.toContain("No hay productos");
});

it("la primera página anticipada de Ventas sólo se muestra mientras espera y queda inhabilitada", () => {
  const ver = (esperando: boolean) =>
    renderToStaticMarkup(
      <SaleCatalogTable
        clave="consulta"
        esperando={esperando}
        token="t"
        organizationId="o"
        idPrefix="catalogo"
        rows={[]}
        iniciales={[
          {
            product: product("p1", "Vitamina de prueba"),
            available: 7,
            expired: 0,
          },
        ]}
        onSelect={() => {}}
        onAdd={() => {}}
      />,
    );
  expect(ver(true)).toContain("Vitamina de prueba");
  expect(ver(true)).toContain('aria-disabled="true"');
  expect(ver(false)).not.toContain("Vitamina de prueba");
});
