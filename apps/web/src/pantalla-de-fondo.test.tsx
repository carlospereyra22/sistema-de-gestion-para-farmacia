import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { sigueQuieta } from "./lib/pantalla-de-fondo";
import { PantallaDeFondo } from "./pantalla-de-fondo";

describe("pantallas de fondo (SISTEMA-180)", () => {
  it("sólo se saltea el dibujo mientras sigue oculta y es la misma", () => {
    const oculta = { activa: false, clave: "ventas:org:central" };
    expect(sigueQuieta(oculta, { ...oculta })).toBe(true);
    // Al mostrarse, al ocultarse y con otra sucursal se dibuja.
    expect(sigueQuieta(oculta, { ...oculta, activa: true })).toBe(false);
    expect(sigueQuieta({ ...oculta, activa: true }, oculta)).toBe(false);
    expect(sigueQuieta(oculta, { ...oculta, clave: "ventas:org:norte" })).toBe(
      false,
    );
  });

  it("muestra la pantalla tal cual", () => {
    expect(
      renderToStaticMarkup(
        <PantallaDeFondo activa clave="inicio">
          <p>Inicio</p>
        </PantallaDeFondo>,
      ),
    ).toBe("<p>Inicio</p>");
  });
});
