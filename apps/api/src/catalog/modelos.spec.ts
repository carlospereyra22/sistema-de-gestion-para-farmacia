import {
  claveDeCombinacion,
  COMBINACIONES_MAXIMAS,
  nombreDeCombinacion,
  ordenarCombinaciones,
  problemaDeCombinaciones,
} from "./modelos";

describe("talles y colores", () => {
  it("arma el nombre con lo que lleva la combinación", () => {
    expect(
      nombreDeCombinacion(" Body  manga larga ", "3-6 meses", "Rosa"),
    ).toBe("Body manga larga · Talle 3-6 meses · Rosa");
    expect(nombreDeCombinacion("Gorro", null, "Celeste")).toBe(
      "Gorro · Celeste",
    );
    expect(nombreDeCombinacion("Media", "RN", null)).toBe("Media · Talle RN");
  });

  it("limpia lo escrito y descarta lo vacío", () => {
    expect(
      ordenarCombinaciones([
        { talle: " 3-6  meses ", color: " ", barcode: " " },
      ]),
    ).toEqual([
      {
        talle: "3-6 meses",
        color: null,
        priceMinor: undefined,
        costMinor: undefined,
        productId: undefined,
        barcode: undefined,
        quantity: 0,
      },
    ]);
  });

  it("no acepta repetidas, vacías, códigos repetidos ni más del tope", () => {
    const revisar = (
      nuevas: Parameters<typeof ordenarCombinaciones>[0],
      ya?: Set<string>,
    ) => problemaDeCombinaciones(ordenarCombinaciones(nuevas), ya);
    expect(revisar([{ talle: "1" }, { talle: "2" }])).toBeUndefined();
    expect(revisar([{}])).toContain("lleva talle, color");
    expect(
      revisar([
        { talle: "1", color: "Rosa" },
        { talle: "1", color: "rosa " },
      ]),
    ).toContain("talle 1, rosa ya está");
    expect(
      revisar([{ talle: "RN" }], new Set([claveDeCombinacion("rn", null)])),
    ).toContain("ya está");
    expect(
      revisar([
        { talle: "1", barcode: "779" },
        { talle: "2", barcode: "779" },
      ]),
    ).toContain("779 está repetido");
    expect(
      revisar(
        Array.from({ length: COMBINACIONES_MAXIMAS + 1 }, (_, i) => ({
          talle: String(i),
        })),
      ),
    ).toContain("hasta 120");
  });
});
