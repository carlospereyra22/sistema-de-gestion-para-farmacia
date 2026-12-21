import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ImprimirProductosDialog } from "./imprimir-productos-dialog";
import { EmpresasContext } from "./lib/empresas";

const dialogo = (modulosApagados: string[] = []) =>
  renderToStaticMarkup(
    <EmpresasContext.Provider
      value={{ empresas: [], modulosApagados, cambiar: () => {} }}
    >
      <ImprimirProductosDialog
        token="t"
        organizationId="o"
        branchId="b"
        branchName="Casa Central"
        conteos={{ out: 34, low: 51, vista: 1234 }}
        cargar={() => Promise.resolve({ renglones: [], total: 0 })}
        buscar={() => Promise.resolve([])}
        onClose={() => {}}
      />
    </EmpresasContext.Provider>,
  );

describe("Imprimir productos (SISTEMA-178)", () => {
  it("ofrece sin stock, quedando sin stock y lo que se ve, que se prenden y se suman", () => {
    const html = dialogo();
    expect(html).toContain("Imprimir productos");
    for (const [titulo, cuenta] of [
      ["Sin stock", "34"],
      ["Quedando sin stock", "51"],
      ["Lo que estoy viendo", "1.234"],
    ])
      expect(html).toMatch(new RegExp(`${titulo}</span>.*?>${cuenta}</span>`));
    // Ya no están la opción combinada ni "Elegir uno por uno": se prenden varias.
    expect(html).not.toContain("Sin stock y quedando sin stock");
    expect(html).not.toContain("Elegir uno por uno");
    expect(html).toContain("se pueden prender varias");
    // Abre sin ninguna prendida.
    expect(html).not.toContain('aria-pressed="true"');
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(3);
    expect(html).toContain("Elegí a la izquierda qué productos");
    expect(html).toContain("Droguería (opcional)");
    expect(html).toContain("Agrupar por laboratorio");
    expect(html).toContain('aria-label="Agregar un producto"');
    // Sin productos marcados no se puede imprimir.
    expect(html).toMatch(/disabled=""[^>]*>.*?Ver e imprimir/);
    expect(html).not.toContain("<select");
  });

  it("sin Medicamentos habla de marcas", () => {
    expect(dialogo(["MEDICAMENTOS"])).toContain("Agrupar por marca");
  });
});
