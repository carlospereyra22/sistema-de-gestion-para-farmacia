import { consultaDeBusqueda, leerBusqueda } from "./catalogo-busqueda";

describe("buscador del catálogo (SISTEMA-133)", () => {
  it("separa las palabras, sin tildes ni mayúsculas", () => {
    expect(leerBusqueda("  Ácido,  FÓLICO ").palabras).toEqual([
      "acido",
      "folico",
    ]);
    expect(leerBusqueda("0,5 mg").palabras).toEqual(["0.5", "mg"]);
  });

  it("reconoce un código de barras, pero no una dosis", () => {
    expect(leerBusqueda("779 1234-567890").codigo).toBe("7791234567890");
    expect(leerBusqueda("600").codigo).toBeNull();
    expect(leerBusqueda("ibuprofeno 600").codigo).toBeNull();
  });

  it("no busca nada con el texto vacío", () => {
    expect(consultaDeBusqueda("org", " , ")).toBeNull();
  });

  it("busca los comodines tal cual y la dosis pegada sin espacios", () => {
    const consulta = consultaDeBusqueda("org", "50% 600mg");
    expect(consulta?.values).toEqual(
      expect.arrayContaining(["%50\\%%", "%600mg%"]),
    );
    expect(consulta?.sql).toContain("replace(t.texto, ' ', '') LIKE");
  });
});
