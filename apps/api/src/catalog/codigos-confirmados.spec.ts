import { CODIGOS_CONFIRMADOS } from "./codigos-confirmados";
import { nameKey } from "./medicine-catalog";
import { gtinOf } from "./medicine-reference-snapshot";

describe("códigos de barras confirmados (SISTEMA-174)", () => {
  it("todos son válidos y ninguno se repite", () => {
    const codigos = CODIGOS_CONFIRMADOS.map(({ codigo }) => gtinOf(codigo));
    expect(codigos).not.toContain(null);
    expect(new Set(codigos).size).toBe(CODIGOS_CONFIRMADOS.length);
    const fichas = CODIGOS_CONFIRMADOS.map(({ nombre, presentacion }) =>
      nameKey(nombre, presentacion),
    );
    expect(new Set(fichas).size).toBe(CODIGOS_CONFIRMADOS.length);
  });

  it("los que se reemplazan eran inválidos", () => {
    for (const { reemplaza } of CODIGOS_CONFIRMADOS)
      if (reemplaza) expect(gtinOf(reemplaza)).toBeNull();
  });
});
