import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SuppliersWorkspace } from "./suppliers-workspace";
import { Contexto } from "./lib/memoria-de-pantallas";

const directorioVacio = () =>
  renderToStaticMarkup(
    <Contexto.Provider
      value={{
        inventario: {},
        compras: {},
        ofertas: {},
        productos: { pagina: {}, metricas: {} },
        pagar: { pagina: {}, opciones: {} },
        proveedores: [],
      }}
    >
      <SuppliersWorkspace token="test" organizationId="org" />
    </Contexto.Provider>,
  );

it("offers a supplier directory with search, account filters, creation and bottom pagination", () => {
  const html = directorioVacio();
  expect(html).not.toContain("<h1");
  expect(html).not.toContain("Contactos y condiciones de compra");
  for (const label of [
    "Buscar proveedor",
    "Con cuenta corriente",
    "Sin cuenta corriente",
    "Nuevo proveedor",
    "Contacto",
    "Plazo habitual",
    "Observaciones",
    "Páginas de proveedores",
  ])
    expect(html).toContain(label);
  expect(html.indexOf("Páginas de proveedores")).toBeGreaterThan(
    html.indexOf("</table>"),
  );
  expect(html.indexOf("> Eliminados")).toBeGreaterThan(
    html.indexOf("Nuevo proveedor"),
  );
  expect(html).toMatch(/<th[^>]*text-center[^>]*>Acciones/);
  expect(html).not.toContain("Cargando proveedores…");
});

it("usa la paginación común, sin selector propio de cantidad", () => {
  const html = directorioVacio();
  expect(html).toContain("0 proveedores · 10 por página");
  expect(html).toMatch(/pagination-footer[^"]*border-t/);
  expect(html).not.toContain("<select");
  expect(html).not.toContain("Mostrar");
});

it("mientras no hay respuesta no presenta el directorio como vacío", () => {
  const html = renderToStaticMarkup(
    <SuppliersWorkspace token="test" organizationId="org" />,
  );
  expect(html).toContain("Buscar proveedor");
  expect(html).not.toContain("0 proveedores");
  expect(html).not.toContain("Todos (0)");
  expect(html).not.toContain("Páginas de proveedores");
});

it("renders nothing while another section is active", () => {
  expect(
    renderToStaticMarkup(
      <SuppliersWorkspace token="test" organizationId="org" visible={false} />,
    ),
  ).toBe("");
});
