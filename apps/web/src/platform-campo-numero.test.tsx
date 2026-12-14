import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { textoDeNumero } from "./lib/platform-numero";
import { CampoNumero } from "./platform-campo-numero";

describe("CampoNumero", () => {
  it("no deja ceros adelante: escribir 30 después de un 0 queda 30", () => {
    expect(textoDeNumero("030", 90)).toBe("30");
    expect(textoDeNumero("0", 90)).toBe("0");
  });

  it("borrar deja el campo vacío, no un 0", () => {
    expect(textoDeNumero("", 90)).toBe("");
  });

  it("descarta lo que no es dígito y respeta el tope", () => {
    expect(textoDeNumero("5a0", 100)).toBe("50");
    expect(textoDeNumero("150", 100)).toBe("100");
  });

  it("es un campo de texto numérico, sin flechas", () => {
    const html = renderToStaticMarkup(
      <CampoNumero
        value={30}
        max={90}
        ariaLabel="Días de prueba gratis"
        onChange={() => undefined}
      />,
    );
    expect(html).toContain('type="text"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('value="30"');
  });
});
