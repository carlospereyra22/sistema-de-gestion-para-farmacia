import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AjusteMasivoAlcance } from "./ajuste-masivo-alcance";
import type { AlcanceDelAjuste } from "./lib/ajuste-masivo";
import { EmpresasContext } from "./lib/empresas";

const dibujar = (
  alcance: AlcanceDelAjuste,
  modulosApagados: readonly string[] = [],
) =>
  renderToStaticMarkup(
    <EmpresasContext.Provider
      value={{ empresas: [], modulosApagados, cambiar: () => {} }}
    >
      <AjusteMasivoAlcance
        alcance={alcance}
        categorias={[
          ["c2", "Medicamentos › Venta libre"],
          ["c1", "Medicamentos"],
        ]}
        laboratorios={[["l1", "Cepage"]]}
        onCambiar={() => {}}
      />
    </EmpresasContext.Provider>,
  );

describe("A qué productos va el ajuste masivo (SISTEMA-209)", () => {
  it("en farmacia ofrece categoría, laboratorio y sólo genéricos", () => {
    const html = dibujar({});
    expect(html).toContain('aria-label="Categoría del ajuste"');
    expect(html).toContain('aria-label="Laboratorio del ajuste"');
    expect(html).toContain('role="switch"');
    expect(html).toContain("Sólo genéricos");
    expect(html).toContain('value="Todas"');
    expect(html).toContain('value="Todos"');
    expect(html).not.toContain("También filtra");
  });

  it("en otro rubro habla de marca y no muestra genéricos", () => {
    const html = dibujar({}, ["MEDICAMENTOS"]);
    expect(html).toContain('aria-label="Marca del ajuste"');
    expect(html).not.toMatch(/laboratorio/i);
    expect(html).not.toContain("genéricos");
  });

  it("muestra lo elegido y los filtros de la lista que también cuentan", () => {
    const html = dibujar({
      categoryId: "c2",
      laboratoryId: "l1",
      generico: true,
      q: "ibu",
      tipoPrecio: "CON_PVP",
    });
    expect(html).toContain('value="Medicamentos › Venta libre"');
    expect(html).toContain('value="Cepage"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('aria-label="Quitar el filtro «ibu»"');
    expect(html).toContain('aria-label="Quitar el filtro Con PVP"');
  });
});
