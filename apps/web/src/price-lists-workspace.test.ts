import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const source = readFileSync(
  new URL("./price-lists-workspace.tsx", import.meta.url),
  "utf8",
);

it("usa el selector del sistema, sin select nativo", () => {
  expect(source).toContain("<ProductFilterSelect");
  expect(source).not.toContain("<select");
});

it("la lista de un selector abre hacia donde entra dentro del diálogo", () => {
  expect(source).toContain("data-product-editor-body");
});

it("pagina con la versión integrada de la tarjeta", () => {
  expect(source.split("<Pagination")[1]).toContain("integrated");
});

it("la vista previa del ajuste no se vacía con cada tecla", () => {
  const alCalcular = source
    .split("if (valorDelAjuste === null || valorDelAjuste === 0) {")[1]!
    .split("vistaPreviaDelAjuste(")[0]!
    .split("return;")[1]!;
  expect(alCalcular).toContain("setPreviewLoading(true)");
  expect(alCalcular).not.toContain("setPreview(null)");
  // Con la cuenta anterior a la vista, guardar espera a la nueva.
  const guardar = source.split("void guardarAjuste()")[0]!.slice(-900);
  expect(guardar).toContain("previewLoading ||");
});
