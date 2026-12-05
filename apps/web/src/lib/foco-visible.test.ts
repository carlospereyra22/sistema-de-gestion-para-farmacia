import { describe, expect, it } from "vitest";
import { focoVisible } from "./foco-visible";

const elemento = (matches: (selector: string) => boolean) =>
  ({ matches }) as unknown as Element;

describe("foco visible (SISTEMA-133: avisos que quedaban abiertos)", () => {
  it("con foco de teclado se muestra el aviso", () => {
    expect(focoVisible(elemento(() => true))).toBe(true);
  });

  it("con el foco que devuelve el navegador (sin teclado) no", () => {
    expect(focoVisible(elemento(() => false))).toBe(false);
  });

  it("un navegador que no conoce :focus-visible lo muestra como antes", () => {
    expect(
      focoVisible(
        elemento(() => {
          throw new SyntaxError("selector desconocido");
        }),
      ),
    ).toBe(true);
  });
});
