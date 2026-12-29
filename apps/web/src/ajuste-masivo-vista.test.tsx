import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AjusteMasivoVista } from "./ajuste-masivo-vista";

const fila = (id: string, name: string) => ({
  productId: id,
  name,
  expectedMinor: "100000",
  amountMinor: "110000",
});
const dibujar = (
  ejemplos: ReturnType<typeof fila>[],
  mas: { sacados?: number; onSacar?: () => void } = { onSacar: () => {} },
) =>
  renderToStaticMarkup(
    <AjusteMasivoVista
      vista={{
        cantidad: ejemplos.length,
        cambian: ejemplos.length,
        pasanAMano: 0,
        fueraDeRango: 0,
        problema: null,
        listaActualizada: "2026-12-28T00:00:00.000Z",
        ejemplos,
      }}
      cargando={false}
      conAjuste
      baja={false}
      sacados={mas.sacados ?? 0}
      onSacar={mas.onSacar}
      onDeshacer={() => {}}
      onVolverTodos={() => {}}
    />,
  );

describe("La cruz de la vista previa del ajuste (SISTEMA-221)", () => {
  const dos = [fila("a", "Actron 400"), fila("b", "Tafirol 1 g")];

  it("cada producto se puede sacar", () => {
    const html = dibujar(dos);
    expect(html).toContain('aria-label="No ajustar Actron 400"');
    expect(html).toContain('aria-label="No ajustar Tafirol 1 g"');
    expect(html).not.toContain("Deshacer");
  });

  it("el único que queda no", () => {
    expect(dibujar([dos[0]!])).not.toContain("No ajustar");
  });

  it("muestra cuántos se sacaron y deja volver a ponerlos", () => {
    const uno = dibujar(dos, { sacados: 1, onSacar: () => {} });
    expect(uno).toContain("1 producto no se ajusta");
    expect(uno).toContain("Deshacer");
    expect(uno).not.toContain("Volver a poner todos");
    const tres = dibujar(dos, { sacados: 3, onSacar: () => {} });
    expect(tres).toContain("3 productos no se ajustan");
    expect(tres).toContain("Volver a poner todos");
  });
});
