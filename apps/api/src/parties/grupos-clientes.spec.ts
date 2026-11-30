import {
  MAX_GRUPOS,
  gruposElegidos,
  leTocaAlGrupo,
  nombreDeGrupo,
} from "./grupos-clientes";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("grupos de clientes (SISTEMA-127)", () => {
  it("un banner sin grupos lo ven todos; con grupos, sólo esos", () => {
    expect(leTocaAlGrupo([], null)).toBe(true);
    expect(leTocaAlGrupo([], A)).toBe(true);
    expect(leTocaAlGrupo([A], A)).toBe(true);
    expect(leTocaAlGrupo([A], B)).toBe(false);
    expect(leTocaAlGrupo([A], null)).toBe(false);
  });

  it("normaliza los grupos elegidos y rechaza ids raros o de más", () => {
    expect(gruposElegidos([A.toUpperCase(), A, ` ${B} `])).toEqual([A, B]);
    expect(gruposElegidos(undefined)).toEqual([]);
    expect(() => gruposElegidos(["no-es-un-id"])).toThrow(/de la lista/);
    const muchos = Array.from(
      { length: MAX_GRUPOS + 1 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    expect(() => gruposElegidos(muchos)).toThrow(/hasta 50/);
  });

  it("limpia el nombre y exige uno con sentido", () => {
    expect(nombreDeGrupo("  Clientes   del barrio ")).toBe(
      "Clientes del barrio",
    );
    expect(() => nombreDeGrupo(" a ")).toThrow(/nombre/);
    expect(() => nombreDeGrupo("x".repeat(81))).toThrow(/80/);
  });
});
