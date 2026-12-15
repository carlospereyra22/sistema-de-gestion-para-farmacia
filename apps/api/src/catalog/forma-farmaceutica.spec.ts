import { formaFarmaceutica } from "./forma-farmaceutica";

describe("forma farmacéutica con un solo nombre", () => {
  it("guarda igual las abreviaturas y variantes de la misma forma", () => {
    for (const texto of ["comp", "COMP.", "Comprimido", "comprimidos", "Compr"])
      expect(formaFarmaceutica(texto)).toBe("Comprimidos");
    for (const texto of ["cap", "CAPS", "capsula", "Cápsulas", " capsulas "])
      expect(formaFarmaceutica(texto)).toBe("Cápsulas");
    expect(formaFarmaceutica("JBE")).toBe("Jarabe");
    expect(formaFarmaceutica("suspension")).toBe("Suspensión");
    expect(formaFarmaceutica("OVULOS")).toBe("Óvulos");
  });

  it("deja como vino lo que no reconoce, incluidas las formas del padrón", () => {
    expect(formaFarmaceutica("Cápsulas/Softgels")).toBe("Cápsulas/Softgels");
    expect(formaFarmaceutica("Parches  transdérmicos")).toBe(
      "Parches transdérmicos",
    );
    expect(formaFarmaceutica("   ")).toBe("");
  });
});
