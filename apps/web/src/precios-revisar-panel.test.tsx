import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PreciosRevisarPanel } from "./precios-revisar-panel";

describe("Para revisar", () => {
  it("ajusta las otras listas por defecto, con un texto corto y su explicación", () => {
    const html = renderToStaticMarkup(
      <PreciosRevisarPanel token="" organizationId="org" onCambio={() => {}} />,
    );
    expect(html).toMatch(
      /role="switch" aria-checked="true" aria-label="Ajustar otras listas"/,
    );
    // El «?» va al lado del interruptor, no adentro: tocarlo no lo cambia.
    expect(html).toMatch(/<\/button><button[^>]*Ajustar otras listas/);
  });
});
