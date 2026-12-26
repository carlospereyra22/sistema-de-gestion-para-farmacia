import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";

import { DetalleProducto } from "./detalle-producto";
import type { ProductoCatalogo } from "./lib/api";
import { fijarRubro } from "./lib/palabras";

afterEach(() => fijarRubro(true));

it("la ficha de una prenda muestra marca, categoría, talle, color y código", () => {
  fijarRubro(false);
  const producto: ProductoCatalogo = {
    id: "p1",
    name: "Body · Talle 6-9 meses · Beige",
    brand: "Nike",
    presentation: null,
    categoryId: null,
    hasImage: false,
    imageVersion: null,
    priceMinor: "240000",
    inStock: true,
    ofertas: [],
    ficha: {
      marca: null,
      laboratorio: "Nike",
      categoria: "Ropa",
      concentracion: null,
      forma: null,
      droga: null,
      codigo: null,
      codigoInterno: "SG105996244168",
      talle: "6-9 meses",
      color: "Beige",
    },
  };
  const html = renderToStaticMarkup(
    <DetalleProducto
      slug="local"
      producto={producto}
      cotizacion={null}
      cantidad={0}
      onCantidad={() => undefined}
      onCerrar={() => undefined}
    />,
  );
  const datos = [
    ...html.matchAll(/<dt[^>]*>([^<]*)<\/dt><dd[^>]*>([^<]*)</g),
  ].map(([, etiqueta, valor]) => `${etiqueta}: ${valor}`);
  expect(datos).toEqual([
    "Marca: Nike",
    "Categoría: Ropa",
    "Talle: 6-9 meses",
    "Color: Beige",
    "Código: SG105996244168",
  ]);
});

it("la descripción se ve sólo si el negocio la escribió (SISTEMA-204)", () => {
  const producto: ProductoCatalogo = {
    id: "p1",
    name: "Protector solar",
    brand: null,
    presentation: "x 200 ml",
    categoryId: null,
    hasImage: false,
    imageVersion: null,
    priceMinor: "240000",
    inStock: true,
    ofertas: [],
  };
  const ficha = (descripcion?: string) =>
    renderToStaticMarkup(
      <DetalleProducto
        slug="local"
        producto={{ ...producto, descripcion }}
        cotizacion={null}
        cantidad={0}
        onCantidad={() => undefined}
        onCerrar={() => undefined}
      />,
    );
  expect(ficha("Resistente al agua.\nNo deja la piel blanca.")).toContain(
    "Resistente al agua.",
  );
  expect(ficha()).not.toContain("Descripción");
  // Va al final, después de los datos (pedido del usuario).
  const html = ficha("Resistente al agua.");
  expect(html.indexOf("Presentación")).toBeGreaterThan(-1);
  expect(html.indexOf("Descripción")).toBeGreaterThan(
    html.indexOf("Presentación"),
  );
});
