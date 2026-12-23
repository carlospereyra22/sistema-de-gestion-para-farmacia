import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ExcelProductPicker } from "./purchase-excel-import";

const dibujar = (buscar?: (texto: string) => Promise<unknown>) =>
  renderToStaticMarkup(
    <ExcelProductPicker
      products={[]}
      buscar={buscar}
      initialQuery="Actron 600"
      onPick={() => undefined}
      onCancel={() => undefined}
    />,
  );

// `products` sólo tiene lo que la pantalla ya usó: decía «Sin resultados» de
// productos que existen y llevaba a crearlos de nuevo (SISTEMA-194).
it("con conexión busca en todo el catálogo antes de decir que no está", () => {
  const html = dibujar(() => Promise.resolve());
  expect(html).toContain("Buscando");
  expect(html).not.toContain("Sin resultados");
});

it("sin conexión contesta con lo que tiene la PC", () => {
  expect(dibujar()).toContain("Sin resultados");
});
