import { describe, expect, it, vi } from "vitest";
import { soltarNumeroConRueda } from "./rueda-en-numeros";

describe("la rueda no cambia los campos numéricos (SISTEMA-161)", () => {
  it("suelta el campo numérico con foco cuando la rueda gira encima", () => {
    const campo = { tagName: "INPUT", type: "number", blur: vi.fn() };
    soltarNumeroConRueda(campo, campo);
    expect(campo.blur).toHaveBeenCalledOnce();
  });

  it("no toca otros campos ni un numérico sin foco", () => {
    const texto = { tagName: "INPUT", type: "text", blur: vi.fn() };
    soltarNumeroConRueda(texto, texto);
    const numero = { tagName: "INPUT", type: "number", blur: vi.fn() };
    soltarNumeroConRueda(numero, texto);
    expect(texto.blur).not.toHaveBeenCalled();
    expect(numero.blur).not.toHaveBeenCalled();
  });
});
