import { destinoEnPanalera, ubicarEnPanalera } from "./categoria-de-panalera";
import type { CategoryNode } from "./category-tree";

const nodo = (
  id: string,
  name: string,
  parentId: string | null = null,
  active = true,
): CategoryNode => ({ id, name, parentId, active });

describe("categoría de un producto de la base en una pañalera (SISTEMA-194)", () => {
  // Fichas reales de la base.
  it.each([
    ["Bebés y maternidad", "Crema Pañal Weleda Caléndula", "Cremas y óleos"],
    [
      "Bebés y maternidad",
      "Pañal Adulto Tena Pants x8un",
      "Pañales para adultos",
    ],
    [
      "Adultos e incontinencia",
      "Pañales Pampers Deluxe Recién Nacido",
      "Pañales para bebé",
    ],
    [
      "Bebés y maternidad",
      "Bebefantitos Sacaleche Con Pezonera",
      "Mamaderas y chupetes",
    ],
    ["Bebés y maternidad", "Pampers Toallas Humedas X48", "Toallitas húmedas"],
    ["Bebés y maternidad", "Doncella Protector Mamario", "Mamá y maternidad"],
    [
      "Higiene corporal",
      "Jabon Liquido Johnson Baby x200ml",
      "Higiene del bebé",
    ],
    [
      "Nutrición infantil y especializada",
      "NAN Fórmula Láctea 400 Gr",
      "Leches y alimentación",
    ],
    ["Dermocosmética", "OFF Family Repelente Aer", "Higiene personal"],
    ["Dermocosmética", "Crema Facial Hidratante Nivea", "Cuidado de la piel"],
    ["Cabello", "Protector Solar Vichy SPF 50", "Protección solar"],
    ["Maquillaje y uñas", "Esmalte Vogue Verano Vital", "Maquillaje y uñas"],
    ["Maquillaje y uñas", "Cool Water Men EDT x75ml", "Perfumería"],
  ])("%s: %s → %s", (scope_group, name, esperado) => {
    expect(destinoEnPanalera({ scope_group, name })?.at(-1)).toBe(esperado);
  });

  it("lo que no es de una pañalera lo elige la persona", () => {
    expect(
      destinoEnPanalera({ scope_group: "Hogar y alimentos", name: "Pilas" }),
    ).toBeNull();
  });

  const destino = ["Perfumería", "Maquillaje y uñas"] as const;
  it("usa la que ya tiene, aunque se llame parecido o esté en otro lado", () => {
    const nodes = [nodo("p", "Perfumería"), nodo("m", "Maquillaje")];
    expect(ubicarEnPanalera(nodes, destino)).toEqual({ id: "m" });
  });

  it("sin ella, la suma adentro de la principal; nunca crea una principal", () => {
    expect(ubicarEnPanalera([nodo("p", "Perfumería")], destino)).toEqual({
      parentId: "p",
      crear: "Maquillaje y uñas",
    });
    expect(ubicarEnPanalera([nodo("x", "Otra")], destino)).toBeNull();
  });

  it("si la archivó no la vuelve a crear", () => {
    const nodes = [
      nodo("p", "Perfumería"),
      nodo("m", "Maquillaje y uñas", "p", false),
    ];
    expect(ubicarEnPanalera(nodes, destino)).toEqual({ id: "p" });
  });
});
