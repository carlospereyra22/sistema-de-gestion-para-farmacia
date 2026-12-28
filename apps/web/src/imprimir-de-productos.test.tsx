import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ImprimirDeProductos } from "./imprimir-de-productos";
import { ImprimirEtiquetasDialog } from "./imprimir-etiquetas-dialog";
import { PLANTILLA_INICIAL } from "./lib/plantilla-etiqueta";

it("primero pregunta qué imprimir: cotización o etiquetas", () => {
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
  expect(html).toContain("Etiquetas");
  expect(html).toContain("Con el código de barras o el interno");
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
      traerDiseno={() => Promise.resolve(PLANTILLA_INICIAL)}
      guardarDiseno={(plantilla) => Promise.resolve(plantilla)}
      onVolver={() => {}}
      onClose={() => {}}
    />,
  );
  expect(html).toMatch(/aria-pressed="true".*?Chica.*?80 por hoja/);
  expect(html).toContain("Elegí los productos.");
  expect(html).toContain("Configurar etiqueta");
  expect(html).toMatch(/A medida.*?27 por hoja/);
  // Se elige entre el código del envase y el interno (SISTEMA-214).
  expect(html).toMatch(/aria-pressed="true"[^>]*><span[^>]*>De barras</);
  expect(html).toMatch(/aria-pressed="false"[^>]*><span[^>]*>Interno</);
  // «Con stock» (SISTEMA-205) arranca apagado: se ven todos.
  expect(html).toMatch(/role="switch" aria-checked="false"[^>]*Con stock/);
  // La categoría (SISTEMA-208) arranca en todas.
  expect(html).toMatch(
    /aria-label="Categoría"[^>]*value="Todas las categorías"/,
  );
  expect(html).toMatch(/disabled=""[^>]*>.*?Ver e imprimir/);
});

it("sin permiso de catálogo no se ofrece configurar la etiqueta", () => {
  const html = renderToStaticMarkup(
    <ImprimirEtiquetasDialog
      cargar={() => Promise.resolve({ productos: [], total: 0 })}
      ramaDeCategoria={(id) => new Set([id])}
      traerDiseno={() => Promise.resolve(PLANTILLA_INICIAL)}
      onVolver={() => {}}
      onClose={() => {}}
    />,
  );
  expect(html).not.toContain("Configurar etiqueta");
});
