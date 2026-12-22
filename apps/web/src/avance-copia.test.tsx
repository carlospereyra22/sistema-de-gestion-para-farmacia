import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { AvanceCopia } from "./avance-copia";
import { crearAvance } from "./lib/avance-copia";

it("permite medir la copia sin mostrar texto ni iconos en ningún estado", async () => {
  const avance = crearAvance(false, true);
  const verificar = (valor: number) => {
    const html = renderToStaticMarkup(<AvanceCopia avance={avance} />);
    expect(html).toContain("hidden");
    expect(html).toContain(`data-avance-copia="${valor}"`);
    expect(html).toMatch(/^<span [^>]*><\/span>$/);
  };
  verificar(0);
  await expect(
    avance.seguir("stock", async () => {
      throw new Error("disco");
    }),
  ).rejects.toThrow("disco");
  verificar(-1);
  await avance.seguir("stock", async (informar) => {
    informar(1, 2);
    verificar(50);
  });
  verificar(100);
});
