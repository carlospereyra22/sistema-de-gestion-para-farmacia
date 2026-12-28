import { afterEach, describe, expect, it, vi } from "vitest";
import { aplicarCampoEnEdicion } from "./campo-en-edicion";

class Campo {
  blur = vi.fn();
}

describe("aplicarCampoEnEdicion", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sale del campo que se está escribiendo, así se aplica antes de cobrar", () => {
    const campo = new Campo();
    vi.stubGlobal("HTMLInputElement", Campo);
    vi.stubGlobal("document", { activeElement: campo });
    aplicarCampoEnEdicion();
    expect(campo.blur).toHaveBeenCalledOnce();
  });

  it("sin un campo en edición no hace nada", () => {
    vi.stubGlobal("HTMLInputElement", Campo);
    vi.stubGlobal("document", { activeElement: null });
    expect(() => aplicarCampoEnEdicion()).not.toThrow();
  });
});
