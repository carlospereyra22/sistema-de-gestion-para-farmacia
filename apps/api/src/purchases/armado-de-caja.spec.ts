import {
  armadoControlado,
  armadoPorReglas,
  coincidenciasDeArmado,
  hablaDeBlisteres,
  leerArmadoDeIa,
  totalDeLaBase,
  totalDeLaFactura,
} from "./armado-de-caja";

const armado = (nombre: string, base: number | null = null) => {
  const a = armadoPorReglas(nombre, base);
  return a && `${a.blisteres} de ${a.porBlister}`;
};

describe("cómo viene armada la caja (SISTEMA-158)", () => {
  it("el número antes de BLIST es cuántos blísteres: 80 en 10 son 10 de 8", () => {
    expect(armado("AMOXICILINA 500MG X 80COMP (X10BLIST) -SAVANT.")).toBe(
      "10 de 8",
    );
    // Nunca 8 de 10, aunque también sume 80.
    expect(armado("AMOXICILINA 500MG X 80COMP (X10BLIST)")).not.toBe("8 de 10");
  });

  it("entiende las formas de escribir cuántos blísteres", () => {
    for (const nombre of [
      "AMOXICILINA 500MG X 80COMP (X10BLIST)",
      "AMOXICILINA 500MG X 80COMP X10 BLIST",
      "AMOXICILINA 500MG X 80COMP (10 BLISTERS)",
      "AMOXICILINA 500MG X 80COMP X 10 BLISTER",
      "AMOXICILINA 500MG X 80COMP 10BL",
      "AMOXICILINA 500MG X 80COMP C/10 BLIST",
      "AMOXICILINA 500MG X 80 COMPRIMIDOS (10 BLÍSTERES)",
      "amoxicilina 500 mg x 80 comp. 10 blist.",
    ])
      expect(armado(nombre)).toBe("10 de 8");
  });

  it("entiende cuántos trae cada blíster", () => {
    for (const nombre of [
      "IBUPROFENO 400 X 30 COMP BLIST X 10",
      "IBUPROFENO 400 X 30 COMP BLISTER DE 10",
      "IBUPROFENO 400 X 30 COMP BL X10",
      "IBUPROFENO 400 X 30 COMP BLIST/10",
    ])
      expect(armado(nombre)).toBe("3 de 10");
  });

  it("entiende los dos números juntos", () => {
    expect(armado("IBUPROFENO 400 X 30 COMP (3 BL X 10)")).toBe("3 de 10");
    expect(armado("AMOXICILINA 500 X 80 CAPS 10 BLISTERS DE 8")).toBe(
      "10 de 8",
    );
    expect(armado("OMEPRAZOL 20 X 30 CAPS 2 BLIST/15")).toBe("2 de 15");
    expect(armado("IBUPROFENO 400 X 100 COMP X10X10 BLISTER")).toBe("10 de 10");
  });

  it("sin el total en la factura usa el de la base", () => {
    expect(armado("AMOXICILINA 500 (X10BLIST) -SAVANT", 80)).toBe("10 de 8");
    expect(armado("AMOXICILINA 500 (X10BLIST) -SAVANT")).toBeNull();
  });

  it("no adivina: ambiguo, la cuenta no cierra o la base dice otra cosa", () => {
    // ¿10 de 8 u 8 de 10?
    expect(armado("AMOXICILINA 500 X 80 COMP X10X8 BL")).toBeNull();
    // 80 no se reparte en 7.
    expect(armado("AMOXICILINA 500MG X 80COMP (X7BLIST)")).toBeNull();
    // 3 de 10 no son 20.
    expect(armado("IBUPROFENO 400 X 20 COMP (3 BL X 10)")).toBeNull();
    // La factura dice 80 y la base 16: es otra presentación.
    expect(armado("AMOXICILINA 500MG X 80COMP (X10BLIST)", 16)).toBeNull();
    // Sin blísteres no hay armado.
    expect(armado("AMOXICILINA 500MG X 80COMP")).toBeNull();
    // Un blíster de 1 no es un blíster.
    expect(armado("AMOXICILINA 500MG X 10COMP (X10BLIST)")).toBeNull();
  });

  it("sabe si el renglón habla de blísteres y lee los totales", () => {
    expect(hablaDeBlisteres("AMOX X 80 (X10BLIST)")).toBe(true);
    expect(hablaDeBlisteres("BLANQUEADOR DENTAL X 1")).toBe(false);
    expect(totalDeLaFactura("AMOXICILINA 500MG X 80COMP")).toBe(80);
    expect(totalDeLaFactura("OMEPRAZOL 20 MG 28 CAPS")).toBe(28);
    // La concentración no es el total.
    expect(totalDeLaFactura("AMOXICILINA 500MG")).toBeNull();
    expect(totalDeLaBase("500 mg comp.x 80")).toBe(80);
  });

  it("controla lo que dice la IA con la cuenta", () => {
    const totales = { factura: 80, base: 80 };
    expect(armadoControlado(10, 8, totales, "ia")).toEqual({
      blisteres: 10,
      porBlister: 8,
      total: 80,
      como: "ia",
    });
    expect(armadoControlado(10, 7, totales, "ia")).toBeNull();
    // Sin ningún total no hay con qué controlarlo.
    expect(armadoControlado(10, 8, { factura: null, base: null }, "ia")).toBe(
      null,
    );
  });

  it("de la IA vale sólo lo que se preguntó y lo que coinciden los modelos", () => {
    const una = leerArmadoDeIa(
      {
        renglones: [
          { renglon: 1, blisteres: 10, porBlister: 8 },
          { renglon: 2, blisteres: "3", porBlister: "10" },
          { renglon: 3, blisteres: null, porBlister: null },
          { renglon: 9, blisteres: 2, porBlister: 2 },
        ],
      },
      new Set([1, 2, 3]),
    )!;
    expect([...una]).toEqual([
      [1, { blisteres: 10, porBlister: 8 }],
      [2, { blisteres: 3, porBlister: 10 }],
    ]);
    expect(leerArmadoDeIa({ texto: "no sé" }, new Set([1]))).toBeNull();
    const otra = new Map([
      // Al revés: no coinciden, no vale.
      [1, { blisteres: 8, porBlister: 10 }],
      [2, { blisteres: 3, porBlister: 10 }],
    ]);
    expect([...coincidenciasDeArmado([una, otra])]).toEqual([
      [2, { blisteres: 3, porBlister: 10 }],
    ]);
    expect(coincidenciasDeArmado([una]).get(1)).toEqual({
      blisteres: 10,
      porBlister: 8,
    });
  });
});
