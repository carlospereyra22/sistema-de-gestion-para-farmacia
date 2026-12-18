import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AvisoDeFicha } from "./ficha-pedida";
import { AVISO_SIN_PRODUCTO } from "./use-ficha-pedida";

describe("la ficha que pide un botón", () => {
  it("avisa cuando el producto ya no está", () => {
    const html = renderToStaticMarkup(
      <AvisoDeFicha aviso={AVISO_SIN_PRODUCTO} onCerrar={() => undefined} />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("ya no está disponible");
  });

  it("no muestra nada si la ficha se abrió", () => {
    expect(
      renderToStaticMarkup(
        <AvisoDeFicha aviso="" onCerrar={() => undefined} />,
      ),
    ).toBe("");
  });
});
