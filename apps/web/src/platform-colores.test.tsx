import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { sugerirPaleta } from "@gestion/tema";

import { PlatformColores } from "./platform-colores";

describe("colores de la farmacia en el panel de plataforma (SISTEMA-124)", () => {
  const props = {
    token: "t",
    organizationId: "o",
    onChanged: () => undefined,
    onError: () => undefined,
  };

  it("sin paleta propone la de siempre y ofrece guardar", () => {
    const html = renderToStaticMarkup(
      <PlatformColores {...props} paleta={null} />,
    );
    expect(html).toContain("Colores de la farmacia");
    expect(html).toContain("Elegí el color principal");
    // Los 10 colores, cada uno con su uso.
    expect(html.match(/aria-label="Cambiar /g)).toHaveLength(10);
    expect(html).toContain("Gráfico 5");
    expect(html).toContain("Vista previa");
    expect(html).not.toContain("Volver a los de siempre");
  });

  it("con paleta guardada la muestra y permite volver a los de siempre", () => {
    const paleta = sugerirPaleta("#1d4ed8");
    const html = renderToStaticMarkup(
      <PlatformColores {...props} paleta={paleta} />,
    );
    expect(html).toContain("#1d4ed8");
    expect(html).toContain(paleta.degrade3);
    expect(html).toContain("Volver a los de siempre");
  });
});
