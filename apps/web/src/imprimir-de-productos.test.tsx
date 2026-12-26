import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ImprimirDeProductos } from "./imprimir-de-productos";
import { ImprimirEtiquetasDialog } from "./imprimir-etiquetas-dialog";

it("primero pregunta qué imprimir: cotización o códigos internos", () => {
  const html = renderToStaticMarkup(
    <ImprimirDeProductos
      token="t"
      organizationId="o"
      branchId="b"
      branchName="Centro"
      conteos={{}}
      cargar={() => Promise.resolve({ renglones: [], total: 0 })}
      buscar={() => Promise.resolve([])}
      ramaDeCategoria={(id) => new Set([id])}
      cargarEtiquetas={() => Promise.resolve({ productos: [], total: 0 })}
      onClose={() => {}}
    />,
  );
  expect(html).toContain("¿Qué querés imprimir?");
  expect(html).toContain("Lista de cotización");
  expect(html).toContain("Códigos internos");
});

it("las etiquetas arrancan en el tamaño que más entra y sin nada elegido", () => {
  const html = renderToStaticMarkup(
    <ImprimirEtiquetasDialog
      cargar={() => Promise.resolve({ productos: [], total: 0 })}
      categorias={[
        { value: "", label: "Todas las categorías" },
        { value: "c", label: "Perfumería" },
      ]}
      ramaDeCategoria={(id) => new Set([id])}
      onVolver={() => {}}
      onClose={() => {}}
    />,
  );
  expect(html).toMatch(/aria-pressed="true".*?Chica.*?80 por hoja/);
  expect(html).toContain("Elegí los productos.");
  // «Con stock» (SISTEMA-205) arranca apagado: se ven todos.
  expect(html).toMatch(/role="switch" aria-checked="false"[^>]*Con stock/);
  // La categoría (SISTEMA-208) arranca en todas.
  expect(html).toMatch(
    /aria-label="Categoría"[^>]*value="Todas las categorías"/,
  );
  expect(html).toMatch(/disabled=""[^>]*>.*?Ver e imprimir/);
});
