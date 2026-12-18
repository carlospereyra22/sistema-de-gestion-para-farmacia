import type { MedicineReference } from "../catalog/medicine-reference.service";
import { textoDelPadron } from "./padron";

const lutrate = (
  presentacion: string,
  precio: number | null,
): MedicineReference => ({
  source: "alfabeta",
  name: "LUTRATE 3.75",
  presentation: presentacion,
  laboratory: "Gemabiotech",
  activeIngredient: "leuprolida",
  barcode: "",
  troquel: "",
  priceMinor: precio,
  pamiPriceMinor: null,
  updatedAt: null,
  saleType: "Venta bajo receta",
  prescriptionRequired: true,
});

describe("precio desde el padrón de medicamentos (SISTEMA-163)", () => {
  it("da el PVP del padrón cuando la farmacia no lo tiene cargado", () => {
    const texto = textoDelPadron("lutrate", [
      lutrate("3.75 mg fco amp.x 1+solv", 122318031),
    ]);
    expect(texto.replace(/\u00a0/g, " ")).toBe(
      "«lutrate» no está cargado en la farmacia. En el padrón de medicamentos:\n" +
        "• LUTRATE 3.75 3.75 mg fco amp.x 1+solv (Gemabiotech) PVP $ 1.223.180,31 bajo receta",
    );
  });

  it("muestra hasta 5 presentaciones y cuenta las demás", () => {
    const muchas = Array.from({ length: 7 }, (_, i) =>
      lutrate(`x ${i + 1}`, null),
    );
    const texto = textoDelPadron("lutrate", muchas);
    expect(texto.split("\n").filter((r) => r.startsWith("•"))).toHaveLength(5);
    expect(texto).toContain("sin precio");
    expect(texto).toMatch(/Hay 2 más\.$/);
  });

  it("si tampoco está en el padrón, lo dice", () => {
    expect(textoDelPadron("xyz", [])).toBe(
      "No encontré «xyz» en el catálogo ni en el padrón de medicamentos.",
    );
  });
});
