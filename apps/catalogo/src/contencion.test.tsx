import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Contencion } from "./contencion";

describe("una parte que falla no deja el catálogo en blanco (SISTEMA-216)", () => {
  it("sin fallas muestra lo de adentro tal cual", () => {
    expect(
      renderToStaticMarkup(
        <Contencion>
          <p>Carrito</p>
        </Contencion>,
      ),
    ).toBe("<p>Carrito</p>");
  });

  it("si falla lo recuerda hasta que se va a otra página", () => {
    expect(Contencion.getDerivedStateFromError()).toEqual({ fallo: true });
    const estado = { fallo: true, clave: "/a/carrito" };
    const props = { children: null, clave: "/a/carrito" };
    expect(Contencion.getDerivedStateFromProps(props, estado)).toBeNull();
    expect(
      Contencion.getDerivedStateFromProps({ ...props, clave: "/a" }, estado),
    ).toEqual({ fallo: false, clave: "/a" });
  });
});
