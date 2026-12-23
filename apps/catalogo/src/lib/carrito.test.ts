import { describe, expect, it } from "vitest";

import {
  actualizarPrecios,
  agregarAlCarrito,
  avanceAlMinimo,
  minimoParaEntrega,
  cambiarCantidad,
  conLoVigente,
  estadoDelCarrito,
  guardarCarrito,
  iniciales,
  leerCarrito,
  totalEstimado,
  unidadesEnCarrito,
  type RenglonCarrito,
} from "./carrito";

const agua = {
  productId: "a",
  name: "Agua 2 L",
  priceMinor: "55600",
  hasImage: false,
  presentation: null,
};

describe("catálogo online: carrito", () => {
  it("agrega un producto y suma si ya estaba", () => {
    const uno = agregarAlCarrito([], agua);
    expect(uno).toEqual([{ ...agua, quantity: 1 }]);
    expect(agregarAlCarrito(uno, agua, 2)[0]?.quantity).toBe(3);
  });

  it("en cero el producto sale del carrito y no pasa del máximo", () => {
    const carrito = agregarAlCarrito([], agua, 2);
    expect(cambiarCantidad(carrito, "a", 0)).toEqual([]);
    expect(cambiarCantidad(carrito, "a", 5000)[0]?.quantity).toBe(999);
  });

  it("calcula unidades y total estimado en centavos", () => {
    const carrito = agregarAlCarrito(agregarAlCarrito([], agua, 2), {
      ...agua,
      productId: "b",
      priceMinor: "100",
    });
    expect(unidadesEnCarrito(carrito)).toBe(3);
    expect(totalEstimado(carrito)).toBe("111300");
  });

  it("sin precio visible no hay total estimado", () => {
    expect(totalEstimado([{ ...agua, priceMinor: null, quantity: 1 }])).toBe(
      null,
    );
  });

  it("actualiza los precios con los de la API", () => {
    const carrito = agregarAlCarrito([], agua);
    expect(
      actualizarPrecios(carrito, new Map([["a", "60000"]]))[0]?.priceMinor,
    ).toBe("60000");
  });

  it("guarda y lee el carrito por catálogo, descartando datos rotos", () => {
    const datos = new Map<string, string>();
    const almacen = {
      getItem: (k: string) => datos.get(k) ?? null,
      setItem: (k: string, v: string) => void datos.set(k, v),
      removeItem: (k: string) => void datos.delete(k),
    };
    const carrito: RenglonCarrito[] = [{ ...agua, quantity: 2 }];
    guardarCarrito("farmacia-uno", carrito, almacen);
    expect(leerCarrito("farmacia-uno", almacen)).toEqual(carrito);
    expect(leerCarrito("farmacia-dos", almacen)).toEqual([]);
    datos.set("catalogo-carrito:farmacia-uno", "{roto");
    expect(leerCarrito("farmacia-uno", almacen)).toEqual([]);
    guardarCarrito("farmacia-uno", [], almacen);
    expect(datos.size).toBe(0);
  });

  it("arma las iniciales de un producto sin foto", () => {
    expect(iniciales("Alcohol en gel 500 ml")).toBe("AE");
    expect(iniciales("Óleo calcáreo")).toBe("OC");
    expect(iniciales("x 1")).toBe("?");
  });
});

describe("pedido mínimo (SISTEMA-124)", () => {
  it("sólo para envío: el retiro no tiene mínimo (SISTEMA-125)", () => {
    expect(minimoParaEntrega("5000", "ALL", "PICKUP")).toBe("5000");
    expect(minimoParaEntrega("5000", undefined, "")).toBe("5000");
    expect(minimoParaEntrega("5000", "DELIVERY", "PICKUP")).toBeNull();
    expect(minimoParaEntrega("5000", "DELIVERY", "")).toBeNull();
    expect(minimoParaEntrega("5000", "DELIVERY", "DELIVERY")).toBe("5000");
    expect(minimoParaEntrega(null, "ALL", "DELIVERY")).toBeNull();
  });

  it("sin mínimo no hay barra", () => {
    expect(avanceAlMinimo("1000", null)).toBeNull();
    expect(avanceAlMinimo("1000", "0")).toBeNull();
    expect(avanceAlMinimo("1000", "")).toBeNull();
  });

  it("dice cuánto falta y cuánto lleva", () => {
    expect(avanceAlMinimo("1500000", "5000000")).toEqual({
      porcentaje: 30,
      faltaMinor: "3500000",
      alcanzado: false,
    });
    expect(avanceAlMinimo(null, "5000000")).toEqual({
      porcentaje: 0,
      faltaMinor: "5000000",
      alcanzado: false,
    });
  });

  it("al llegar, la barra queda llena", () => {
    expect(avanceAlMinimo("5000000", "5000000")).toEqual({
      porcentaje: 100,
      faltaMinor: "0",
      alcanzado: true,
    });
    expect(avanceAlMinimo("9000000", "5000000")?.alcanzado).toBe(true);
  });
});

describe("lo que se avisa de cada producto del carrito (SISTEMA-194)", () => {
  const vigente = (id: string, datos: object = {}) => ({
    id,
    priceMinor: "150000",
    inStock: true,
    hasImage: true,
    imageVersion: "2",
    ...datos,
  });

  it("separa los que ya no están, sin stock, con receta y con tope", () => {
    const estado = estadoDelCarrito(
      ["a", "b", "c", "d"],
      [
        vigente("a"),
        vigente("b", { inStock: false, disponible: 0 }),
        vigente("c", { receta: true, disponible: 4 }),
      ],
    );
    expect([...estado.noDisponibles]).toEqual(["d"]);
    expect([...estado.sinStock]).toEqual(["b"]);
    expect([...estado.conReceta]).toEqual(["c"]);
    expect([...estado.maximos]).toEqual([
      ["b", 0],
      ["c", 4],
    ]);
  });

  it("pone el precio y la foto de ahora, sin tocar la cantidad", () => {
    const renglon = {
      productId: "a",
      name: "Pañales",
      priceMinor: "100000",
      quantity: 3,
      hasImage: false,
      presentation: null,
    };
    expect(
      conLoVigente([renglon, { ...renglon, productId: "z" }], [vigente("a")]),
    ).toEqual([
      { ...renglon, priceMinor: "150000", hasImage: true, imageVersion: "2" },
      { ...renglon, productId: "z" },
    ]);
  });
});
