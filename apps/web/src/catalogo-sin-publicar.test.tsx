import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CatalogoSinPublicar } from "./catalogo-sin-publicar";

const ver = (faltaGuardar: boolean) =>
  renderToStaticMarkup(
    <CatalogoSinPublicar
      faltaGuardar={faltaGuardar}
      onGuardar={() => Promise.resolve(null)}
    />,
  );

describe("vista previa con el catálogo sin publicar (SISTEMA-198)", () => {
  it("prendido sin guardar: lo dice y deja guardarlo ahí mismo", () => {
    const html = ver(true);
    expect(html).toContain("Falta guardar para publicar tu catálogo");
    expect(html).toContain("Guardar y publicar el catálogo");
    expect(html).not.toContain("todavía no está publicado");
  });

  it("apagado: explica dónde se prende, sin botón que publique", () => {
    const html = ver(false);
    expect(html).toContain("Tu catálogo todavía no está publicado");
    expect(html).not.toContain("<button");
  });
});
