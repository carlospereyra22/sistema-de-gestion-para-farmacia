import { describe, expect, it } from "vitest";

import {
  agruparPorModelo,
  alternarFuera,
  armarCombinaciones,
  borradorDeModelo,
  combinacionesNuevas,
  conCelda,
  conColor,
  conPropuestas,
  conTalle,
  MODELO_VACIO,
  fotosDe,
  sinPropuesta,
  unidadesDe,
  type BorradorDeModelo,
} from "./modelos";

const con = (talles: string[], colores: string[]): BorradorDeModelo =>
  colores.reduce(conColor, talles.reduce(conTalle, MODELO_VACIO));

describe("grilla de talles y colores", () => {
  it("ordena los talles de más chico a más grande y no repite", () => {
    expect(
      con(["10", "3-6 meses", "2", "RN", " rn ", "XL", "S"], []).talles,
    ).toEqual(["RN", "3-6 meses", "2", "S", "XL", "10"]);
    expect(con([], ["Rosa", "rosa", " "]).colores).toEqual(["Rosa"]);
  });

  it("combina cada talle con cada color, sin las que no hay", () => {
    let b = con(["1", "2"], ["Rosa", "Blanco"]);
    expect(combinacionesNuevas(b)).toHaveLength(4);
    b = alternarFuera(b, { talle: "2", color: "Rosa" });
    expect(combinacionesNuevas(b)).toHaveLength(3);
    expect(
      combinacionesNuevas(alternarFuera(b, { talle: "2", color: "Rosa" })),
    ).toHaveLength(4);
    // Sólo talles o sólo colores también sirve; sin nada, nada.
    expect(combinacionesNuevas(con(["1"], []))).toEqual([
      { talle: "1", color: "" },
    ]);
    expect(combinacionesNuevas(MODELO_VACIO)).toEqual([]);
  });

  it("cargando stock, se crean sólo las que tienen (SISTEMA-209)", () => {
    const rosa = { talle: "1", color: "Rosa" };
    const blanco = { talle: "1", color: "Blanco" };
    let b = { ...con(["1", "2"], ["Rosa", "Blanco"]), soloConStock: true };
    expect(armarCombinaciones(b)).toEqual([]);
    b = conCelda(b, rosa, { cantidad: "2" });
    b = conCelda(b, blanco, { cantidad: "0", precio: "100" });
    expect(armarCombinaciones(b)).toEqual([{ ...rosa, quantity: 2 }]);
    // En un modelo guardado lo que no había también se carga por su stock.
    b = alternarFuera(conCelda(b, blanco, { cantidad: "3" }), blanco);
    expect(armarCombinaciones(b).map((c) => c.quantity)).toEqual([2, 3]);
  });

  it("la foto de un color vale para sus otros talles, salvo que tengan una", () => {
    let b = con(["1", "2"], ["Rosa", "Blanco"]);
    const rosa = [{ dataUrl: "rosa" }];
    const otra = [{ dataUrl: "otra" }];
    b = conCelda(b, { talle: "1", color: "Rosa" }, { fotos: rosa });
    expect(fotosDe(b, { talle: "2", color: "Rosa" })).toBe(rosa);
    expect(fotosDe(b, { talle: "2", color: "Blanco" })).toEqual([]);
    b = conCelda(b, { talle: "2", color: "Rosa" }, { fotos: otra });
    expect(fotosDe(b, { talle: "2", color: "Rosa" })).toBe(otra);
  });

  it("arma lo que se manda y avisa qué combinación está mal", () => {
    const rosa = { talle: "1", color: "Rosa" };
    const blanco = { talle: "1", color: "Blanco" };
    let b = con(["1"], ["Rosa", "Blanco"]);
    b = conCelda(b, rosa, {
      cantidad: "5",
      precio: "9.500,50",
      costo: "4.000",
      codigo: "77",
    });
    expect(armarCombinaciones(b)).toEqual([
      {
        talle: "1",
        color: "Rosa",
        quantity: 5,
        priceMinor: 950050,
        costMinor: 400000,
        barcode: "77",
      },
      { talle: "1", color: "Blanco" },
    ]);
    expect(unidadesDe(combinacionesNuevas(b), b)).toBe(5);
    // Se guarda con el mismo código interno que se vio.
    expect(sinPropuesta(combinacionesNuevas(b), b)).toHaveLength(2);
    const vistos = conPropuestas(b, {
      "1|rosa": { productId: "r", code: "SG1" },
      "1|blanco": { productId: "b", code: "SG2" },
    });
    expect(sinPropuesta(combinacionesNuevas(vistos), vistos)).toEqual([]);
    expect(armarCombinaciones(vistos).map((c) => c.productId)).toEqual([
      undefined,
      "b",
    ]);
    expect(() =>
      armarCombinaciones(conCelda(b, blanco, { codigo: "77" })),
    ).toThrow("dos combinaciones");
    expect(() =>
      armarCombinaciones(conCelda(b, blanco, { cantidad: "1.5" })),
    ).toThrow("Talle 1 · Blanco");
    const muchos = con(
      Array.from({ length: 13 }, (_, i) => `T${i}`),
      Array.from({ length: 10 }, (_, i) => `C${i}`),
    );
    expect(() => armarCombinaciones(muchos)).toThrow("hasta 120");
  });

  it("de un modelo guardado, lo que no tiene no se crea solo", () => {
    const guardada = (talle: string, color: string) => ({
      productId: talle + color,
      talle,
      color,
      activo: true,
      priceMinor: "100",
      barcode: null,
      disponible: 1,
    });
    const b = borradorDeModelo({
      id: "m",
      nombre: "Body",
      categoryId: null,
      laboratoryId: null,
      combinaciones: [guardada("1", "Rosa"), guardada("2", "Blanco")],
    });
    const ya = new Set(["1|rosa", "2|blanco"]);
    expect(armarCombinaciones(b, ya)).toEqual([]);
    expect(armarCombinaciones(conTalle(b, "3"), ya)).toEqual([
      { talle: "3", color: "Rosa" },
      { talle: "3", color: "Blanco" },
    ]);
  });
});

describe("un renglón por modelo en Ventas", () => {
  const p = (id: string, modeloId?: string, precio = "100", active = true) => ({
    id,
    active,
    modeloId,
    modelo: modeloId ? { nombre: "Body" } : null,
    prices: [{ amountMinor: precio }],
  });
  const catalogo = [
    p("a", "m"),
    p("b", "m"),
    p("x"),
    p("c", "m", "150"),
    p("d", "m", "900", false),
  ];

  it("junta las encontradas y suma las activas de todo el modelo", () => {
    const { filas, grupos } = agruparPorModelo(
      catalogo.slice(0, 3),
      catalogo,
      () => 2,
    );
    expect(filas.map(({ id }) => id)).toEqual(["a", "x"]);
    expect(grupos).toEqual([
      {
        productId: "a",
        modeloId: "m",
        nombre: "Body",
        combinaciones: 3,
        disponible: 6,
        variosPrecios: true,
      },
    ]);
  });

  it("con una sola encontrada muestra ésa, sin agrupar", () => {
    const { filas, grupos } = agruparPorModelo(
      [catalogo[1]!, catalogo[2]!],
      catalogo,
      () => 1,
    );
    expect(filas).toHaveLength(2);
    expect(grupos).toEqual([]);
  });
});
