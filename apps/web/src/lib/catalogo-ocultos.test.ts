import { describe, expect, it } from "vitest";

import {
  blisteresDe,
  categoriasOcultas,
  coincide,
  enOrdenDeArbol,
  firmaDeOcultos,
  motivoOculto,
  productosPorCategoria,
  resumenDeOcultos,
  subarbol,
  sumarPorArbol,
  textoDelProducto,
  type ElegidosOcultos,
} from "./catalogo-ocultos";

const nada: ElegidosOcultos = {
  productos: [],
  categorias: [],
  laboratorios: [],
  blisteres: false,
};

describe("productos ocultos del catálogo (SISTEMA-163)", () => {
  it("sin nada oculto dice que se muestra todo", () => {
    expect(resumenDeOcultos(nada, 12)).toBe("Se muestran todos los productos.");
    // Prendido pero sin blísteres en el catálogo, no hay nada que contar.
    expect(resumenDeOcultos({ ...nada, blisteres: true }, 0)).toBe(
      "Se muestran todos los productos.",
    );
  });

  it("cuenta lo oculto en singular y plural", () => {
    expect(
      resumenDeOcultos(
        {
          productos: [{ id: "p", nombre: "Actron" }],
          categorias: [
            { id: "a", nombre: "Antibióticos" },
            { id: "b", nombre: "Bebés" },
          ],
          laboratorios: [],
          blisteres: true,
        },
        1240,
      ),
    ).toBe(
      "Ocultás 2 categorías, 1 producto y 1.240 blísteres de cajas abiertas.",
    );
    expect(
      resumenDeOcultos(
        { ...nada, laboratorios: [{ id: "l", nombre: "Bagó" }] },
        0,
      ),
    ).toBe("Ocultás 1 laboratorio.");
  });

  const arbol = [
    { id: "med", name: "Medicamentos", parentId: null },
    { id: "anal", name: "Analgésicos", parentId: "med" },
    { id: "infantil", name: "Infantiles", parentId: "anal" },
    { id: "belleza", name: "Belleza", parentId: null },
  ];
  const producto = (
    id: string,
    categoria: string | null,
    extra: { laboratorio?: string; caja?: string } = {},
  ) => ({
    id,
    name: `Producto ${id}`,
    presentation: "x 10",
    barcodes: [{ code: `779${id}` }],
    category: categoria ? { id: categoria, name: categoria } : null,
    laboratory: extra.laboratorio
      ? { id: extra.laboratorio, name: "Bagó" }
      : null,
    splitTargetProductId: extra.caja ?? null,
  });

  it("una categoría oculta se lleva a sus subcategorías, como en la API", () => {
    const ocultas = categoriasOcultas(arbol, [
      { id: "med", nombre: "Medicamentos" },
    ]);
    expect([...ocultas.keys()].sort()).toEqual(["anal", "infantil", "med"]);
    expect(ocultas.get("infantil")).toBe("Medicamentos");
    expect([...subarbol(arbol, "anal")].sort()).toEqual(["anal", "infantil"]);
  });

  it("ordena las categorías como árbol, con su nivel", () => {
    expect(
      enOrdenDeArbol(arbol).map(({ categoria, nivel }) => [
        categoria.id,
        nivel,
      ]),
    ).toEqual([
      ["belleza", 0],
      ["med", 0],
      ["anal", 1],
      ["infantil", 2],
    ]);
  });

  it("cuenta los productos de cada categoría con sus subcategorías", () => {
    const cuenta = productosPorCategoria(arbol, [
      producto("1", "infantil"),
      producto("2", "anal"),
      producto("3", "belleza"),
      producto("4", null),
    ]);
    expect(cuenta.get("med")).toBe(2);
    expect(cuenta.get("anal")).toBe(2);
    expect(cuenta.get("infantil")).toBe(1);
    expect(cuenta.get("belleza")).toBe(1);
  });

  it("suma a cada categoría lo de sus subcategorías con los conteos del servidor (SISTEMA-180)", () => {
    const cuenta = sumarPorArbol(
      arbol,
      new Map([
        ["infantil", 3],
        ["anal", 2],
        ["belleza", 5],
      ]),
    );
    expect(cuenta.get("med")).toBe(5);
    expect(cuenta.get("anal")).toBe(5);
    expect(cuenta.get("infantil")).toBe(3);
    expect(cuenta.get("belleza")).toBe(5);
    // Lo mismo que contar los productos uno por uno.
    expect(
      productosPorCategoria(arbol, [
        producto("1", "infantil"),
        producto("2", "anal"),
      ]),
    ).toEqual(
      sumarPorArbol(
        arbol,
        new Map([
          ["infantil", 1],
          ["anal", 1],
        ]),
      ),
    );
  });

  it("explica por qué cada producto no se ve", () => {
    const caja = producto("caja", "belleza", { caja: "blister" });
    const productos = [
      producto("suelto", "belleza"),
      producto("nieto", "infantil"),
      producto("lab", "belleza", { laboratorio: "bago" }),
      producto("blister", "belleza"),
      caja,
    ];
    const reglas = {
      productos: new Set(["suelto"]),
      categorias: categoriasOcultas(arbol, [
        { id: "med", nombre: "Medicamentos" },
      ]),
      laboratorios: new Map([["bago", "Bagó"]]),
      blisteres: blisteresDe(productos),
    };
    expect(
      productos.map((item) => [item.id, motivoOculto(item, reglas)]),
    ).toEqual([
      ["suelto", "Oculto"],
      ["nieto", "Oculto por la categoría Medicamentos"],
      ["lab", "Oculto por el laboratorio Bagó"],
      ["blister", "Blíster de caja abierta"],
      ["caja", null],
    ]);
    // Otro rubro: cambia la palabra, no el nombre que cargaron (SISTEMA-216).
    expect(
      motivoOculto(productos[2]!, reglas, () => "Oculto por la marca"),
    ).toBe("Oculto por la marca Bagó");
  });

  it("busca por palabras sin acentos, también por código", () => {
    const item = producto("1", null, { laboratorio: "bago" });
    expect(coincide("bago 10", textoDelProducto(item))).toBe(true);
    expect(coincide("7791", textoDelProducto(item))).toBe(true);
    expect(coincide("actron", textoDelProducto(item))).toBe(false);
    expect(coincide("  ", ["lo que sea"])).toBe(true);
  });

  it("la firma no depende del orden: sólo cambia si cambia lo elegido", () => {
    const uno = {
      ...nada,
      productos: [
        { id: "1", nombre: "x" },
        { id: "2", nombre: "y" },
      ],
    };
    const otroOrden = { ...uno, productos: [...uno.productos].reverse() };
    expect(firmaDeOcultos(uno)).toBe(firmaDeOcultos(otroOrden));
    expect(firmaDeOcultos(uno)).not.toBe(
      firmaDeOcultos({ ...uno, blisteres: true }),
    );
  });
});
