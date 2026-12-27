import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SavedConceptSearch } from "./saved-concept-search";
import { CONCEPTO_COMUN, filterConcepts } from "./lib/saved-sale-concepts";

const comun = (description: string) => ({ description, ...CONCEPTO_COMUN });

it("filters partial words regardless of accents, case or word order", () => {
  const items = ["Pastilla suelta", "Apósitos chicos", "Otra cosa"].map(comun);
  expect(filterConcepts(items, "SUEL pas")).toEqual([items[0]]);
  expect(filterConcepts(items, "apos")).toEqual([items[1]]);
  expect(filterConcepts(items, " ")).toEqual(items);
  expect(filterConcepts(items, "inexistente")).toEqual([]);
});
it("provides a labeled searchable combobox without preselecting a concept", () => {
  const html = renderToStaticMarkup(
    <SavedConceptSearch items={[comun("Pastilla")]} onSelect={() => {}} />,
  );
  expect(html).toContain('role="combobox"');
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain('placeholder="Buscar por la descripción…"');
  expect(html).toContain('value=""');
});
