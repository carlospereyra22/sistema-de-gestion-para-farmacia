import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import type { ReglasDeLote } from "./lib/lote-interno";
import { STOCK_INICIAL_VACIO } from "./lib/stock-inicial";
import { ProductStockInicial } from "./product-stock-inicial";

const html = (abierta: boolean, reglas: ReglasDeLote = {}, pideCosto = false) =>
  renderToStaticMarkup(
    <ProductStockInicial
      token="t"
      organizationId="o"
      sucursal="Casa Central"
      valor={STOCK_INICIAL_VACIO}
      onChange={() => {}}
      reglas={reglas}
      pideCosto={pideCosto}
      costo={null}
      abiertaAlEmpezar={abierta}
    />,
  );

it("cerrada sólo muestra el título", () => {
  expect(html(false)).toContain("Stock inicial");
  expect(html(false)).not.toContain("Cantidad");
});

it("al editar uno sin stock se llama Cargar stock (SISTEMA-205)", () => {
  const editando = renderToStaticMarkup(
    <ProductStockInicial
      token="t"
      organizationId="o"
      sucursal="Casa Central"
      valor={STOCK_INICIAL_VACIO}
      onChange={() => {}}
      reglas={{}}
      pideCosto={false}
      costo={null}
      titulo="Cargar stock"
      ayuda="Sin stock en Casa Central"
    />,
  );
  expect(editando).toContain("Cargar stock");
  expect(editando).toContain("Sin stock en Casa Central");
  expect(editando).not.toContain("Stock inicial");
});

it("abierta pide sólo lo que el producto lleva", () => {
  const todo = html(true);
  expect(todo).toContain("Número de lote");
  expect(todo).toContain("Vencimiento");
  expect(todo).toContain("Casa Central");
  expect(todo).toContain("Cargá también el Costo");
  expect(todo).not.toContain("Costo unitario");
  const minimo = html(true, { sinLote: true, sinVencimiento: true }, true);
  expect(minimo).toContain("Cantidad");
  expect(minimo).not.toContain("Número de lote");
  expect(minimo).not.toContain("Vencimiento");
  expect(minimo).toContain("Costo unitario");
});
