import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AvisoDeFalla, Contencion } from "./contencion";
import { esDeOtraVersion } from "./lib/falla-de-pantalla";

describe("una pantalla que falla no deja todo en blanco (SISTEMA-216)", () => {
  it("sin fallas muestra lo de adentro tal cual", () => {
    expect(
      renderToStaticMarkup(
        <Contencion>
          <p>Ventas</p>
        </Contencion>,
      ),
    ).toBe("<p>Ventas</p>");
  });

  it("guarda la falla, y al cambiar la clave prueba de nuevo", () => {
    const falla = new Error("x");
    expect(Contencion.getDerivedStateFromError(falla)).toEqual({
      causa: falla,
    });
    // `throw undefined` también es una falla.
    expect(Contencion.getDerivedStateFromError(undefined).causa).toBeTruthy();
    const estado = { causa: falla, clave: "centro", reintentos: 1 };
    const props = { children: null, clave: "centro" };
    expect(Contencion.getDerivedStateFromProps(props, estado)).toBeNull();
    expect(
      Contencion.getDerivedStateFromProps({ ...props, clave: "norte" }, estado),
    ).toEqual({ causa: undefined, clave: "norte", reintentos: 0 });
  });

  it("todas las pantallas del sistema están contenidas", () => {
    const shell = readFileSync(
      new URL("./workspace-shell.tsx", import.meta.url),
      "utf8",
    ).replace(/\r\n/g, "\n");
    const bloques = [
      ...shell.matchAll(/^ {12}\{ready &&[\s\S]*?^ {12}\) : null\}$/gm),
    ]
      .map(([bloque]) => bloque)
      .filter((bloque) => !bloque.includes("<AvisoFiscal"));
    expect(bloques.length).toBeGreaterThan(20);
    for (const bloque of bloques)
      expect(bloque).toMatch(/<(Contencion|PantallaDeFondo)\b/);
  });

  it("dice qué pasó y ofrece reintentar", () => {
    const html = renderToStaticMarkup(<AvisoDeFalla onReintentar={() => {}} />);
    expect(html).toContain("No se pudo mostrar esta pantalla");
    expect(html).toContain("Reintentar");
  });

  it("reconoce una pestaña de la versión anterior en los tres navegadores", () => {
    for (const texto of [
      "Failed to fetch dynamically imported module: https://x/assets/a.js",
      "error loading dynamically imported module: https://x/assets/a.js",
      "Importing a module script failed.",
    ])
      expect(esDeOtraVersion(new TypeError(texto))).toBe(true);
    expect(esDeOtraVersion(new TypeError("Failed to fetch"))).toBe(false);
  });
});
