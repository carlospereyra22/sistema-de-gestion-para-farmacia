import type { ProductoDeDestino, ProductoPorRecibir } from "@gestion/contracts";
import { describe, expect, it } from "vitest";

import {
  candidatos,
  eleccionInicial,
  loQueFalta,
  lotesPorCargar,
  motivoParaNoCrear,
  NUEVO,
  paraEnviar,
  pasaAlPvp,
  pideVencimiento,
  resumenDe,
  unidadesDe,
} from "./recepcion-entre-empresas";

const TODO = { puedeCrear: true, puedeCambiarPrecios: true };

const deAca = (
  id: string,
  cambios: Partial<ProductoDeDestino> = {},
): ProductoDeDestino => ({
  id,
  name: `Producto ${id}`,
  marca: null,
  codigo: null,
  precioMinor: "50000",
  pvp: { estado: "SIN_PVP", precioMinor: null, motivo: null },
  llevaLote: true,
  llevaVencimiento: true,
  motivo: null,
  ...cambios,
});

const sePuede = {
  estado: "SE_PUEDE",
  precioMinor: "61250",
  motivo: null,
} as const;

function llega(
  cambios: Partial<Omit<ProductoPorRecibir, "nuevo">> & {
    nuevo?: Partial<ProductoPorRecibir["nuevo"]>;
  } = {},
): ProductoPorRecibir {
  return {
    id: "origen",
    name: "Pañal XG x 40",
    marca: null,
    codigo: null,
    bajoReceta: false,
    lotes: [
      {
        itemId: "i1",
        numero: "A1",
        vence: "2027-05-31",
        unidades: 4,
        costoMinor: "30000",
      },
    ],
    reconocido: null,
    parecidos: [],
    ...cambios,
    nuevo: {
      precioMinor: "123450",
      siguePvp: false,
      categoryId: null,
      llevaLote: true,
      llevaVencimiento: true,
      motivo: null,
      ...cambios.nuevo,
    },
  };
}

describe("cómo arranca cada producto que llega de otra empresa", () => {
  it("el reconocido viene elegido", () => {
    const producto = llega({
      reconocido: { como: "CODIGO", producto: deAca("a") },
      parecidos: [deAca("b")],
    });
    expect(eleccionInicial(producto, TODO).entraEn).toBe("a");
  });

  it("si el reconocido está archivado no se elige nada: lo resuelve la persona", () => {
    const producto = llega({
      reconocido: {
        como: "CODIGO",
        producto: deAca("a", { motivo: "Está archivado en esta sucursal." }),
      },
      nuevo: { motivo: "«Producto a» ya tiene ese código de barras." },
    });
    const inicial = eleccionInicial(producto, TODO);
    expect(inicial.entraEn).toBe("");
    expect(loQueFalta(producto, inicial, TODO)).toBe(
      "Elegí a qué producto entra.",
    );
  });

  it("con parecidos por el nombre obliga a elegir", () => {
    const producto = llega({ parecidos: [deAca("b"), deAca("c")] });
    expect(eleccionInicial(producto, TODO).entraEn).toBe("");
  });

  it("sin nada parecido se crea, con el nombre y el precio de quien envía", () => {
    const inicial = eleccionInicial(
      llega({ nuevo: { categoryId: "cat" } }),
      TODO,
    );
    expect(inicial).toMatchObject({
      entraEn: NUEVO,
      nombre: "Pañal XG x 40",
      precio: "1.234,50",
      categoria: "cat",
    });
  });

  it("sin permiso de catálogo no ofrece crear y dice por qué", () => {
    const permisos = { ...TODO, puedeCrear: false };
    expect(eleccionInicial(llega(), permisos).entraEn).toBe("");
    expect(motivoParaNoCrear(llega(), permisos)).toContain("permiso");
    expect(motivoParaNoCrear(llega(), TODO)).toBeNull();
  });
});

describe("entre qué productos se elige", () => {
  it("primero el reconocido y sin repetir el buscado", () => {
    const producto = llega({
      reconocido: { como: "PVP", producto: deAca("a") },
      parecidos: [deAca("b")],
    });
    expect(candidatos(producto, deAca("b")).map(({ id }) => id)).toEqual([
      "a",
      "b",
    ]);
    expect(candidatos(producto, deAca("z")).map(({ id }) => id)).toEqual([
      "a",
      "b",
      "z",
    ]);
  });
});

describe("el PVP en uno que ya existe", () => {
  const producto = llega({
    reconocido: { como: "CODIGO", producto: deAca("a", { pvp: sePuede }) },
  });

  it("viene marcado y se manda", () => {
    const inicial = eleccionInicial(producto, TODO);
    expect(pasaAlPvp(producto, inicial, TODO)).toBe(true);
    expect(paraEnviar([producto], { origen: inicial }, TODO)).toEqual([
      { productId: "origen", entraEn: "a", seguirPvp: true },
    ]);
  });

  it("desmarcado, o sin permiso de precios, entra sin tocar el precio", () => {
    const inicial = eleccionInicial(producto, TODO);
    const sinPvp = [{ productId: "origen", entraEn: "a" }];
    expect(
      paraEnviar(
        [producto],
        { origen: { ...inicial, seguirPvp: false } },
        TODO,
      ),
    ).toEqual(sinPvp);
    expect(
      paraEnviar(
        [producto],
        { origen: inicial },
        {
          ...TODO,
          puedeCambiarPrecios: false,
        },
      ),
    ).toEqual(sinPvp);
  });

  it("si allá ya lo sigue o el precio es a mano, no se manda nada del PVP", () => {
    for (const estado of ["YA_LO_SIGUE", "A_MANO", "NO_PUEDE"] as const) {
      const otro = llega({
        reconocido: {
          como: "ANTES",
          producto: deAca("a", {
            pvp: { estado, precioMinor: null, motivo: null },
          }),
        },
      });
      expect(pasaAlPvp(otro, eleccionInicial(otro, TODO), TODO)).toBe(false);
    }
  });
});

describe("crear el producto", () => {
  it("sin PVP manda el precio en centavos y la categoría si hay", () => {
    const producto = llega();
    const eleccion = {
      ...eleccionInicial(producto, TODO),
      nombre: "  Pañal XG  ",
      precio: "2.000",
      categoria: "cat",
    };
    expect(paraEnviar([producto], { origen: eleccion }, TODO)).toEqual([
      {
        productId: "origen",
        nuevo: { name: "Pañal XG", categoryId: "cat", priceMinor: 200000 },
      },
    ]);
  });

  it("con PVP no manda precio: sale del PVP", () => {
    const producto = llega({ nuevo: { siguePvp: true } });
    const eleccion = { ...eleccionInicial(producto, TODO), precio: "" };
    expect(loQueFalta(producto, eleccion, TODO)).toBe("");
    expect(paraEnviar([producto], { origen: eleccion }, TODO)).toEqual([
      { productId: "origen", nuevo: { name: "Pañal XG x 40" } },
    ]);
  });

  it("pide el nombre y el precio", () => {
    const producto = llega();
    const inicial = eleccionInicial(producto, TODO);
    expect(loQueFalta(producto, { ...inicial, nombre: " " }, TODO)).toContain(
      "nombre",
    );
    expect(loQueFalta(producto, { ...inicial, precio: "" }, TODO)).toContain(
      "precio",
    );
  });
});

describe("lo que llega sin número de lote", () => {
  const lotes = [
    {
      itemId: "i1",
      numero: null,
      vence: null,
      unidades: 3,
      costoMinor: null,
    },
    {
      itemId: "i2",
      numero: "B2",
      vence: null,
      unidades: 2,
      costoMinor: null,
    },
  ];

  it("se carga sólo si acá lleva lote, y el vencimiento es opcional", () => {
    const producto = llega({
      lotes,
      reconocido: { como: "CODIGO", producto: deAca("a") },
    });
    const inicial = eleccionInicial(producto, TODO);
    expect(
      lotesPorCargar(producto, inicial, TODO).map(({ itemId }) => itemId),
    ).toEqual(["i1"]);
    expect(loQueFalta(producto, inicial, TODO)).toBe(
      "Escribí el número de lote.",
    );
    const cargado = {
      ...inicial,
      lotes: { i1: { numero: " L9 ", vence: "" } },
    };
    expect(loQueFalta(producto, cargado, TODO)).toBe("");
    expect(paraEnviar([producto], { origen: cargado }, TODO)).toEqual([
      {
        productId: "origen",
        entraEn: "a",
        lotes: [{ itemId: "i1", numero: "L9" }],
      },
    ]);
  });

  it("si acá tampoco lleva lote no pide nada", () => {
    const producto = llega({
      lotes,
      reconocido: {
        como: "CODIGO",
        producto: deAca("a", { llevaLote: false }),
      },
    });
    const inicial = eleccionInicial(producto, TODO);
    expect(lotesPorCargar(producto, inicial, TODO)).toEqual([]);
    expect(loQueFalta(producto, inicial, TODO)).toBe("");
  });

  it("si empieza a seguir el PVP pasa a ser medicamento y lo pide", () => {
    const producto = llega({
      lotes,
      reconocido: {
        como: "CODIGO",
        producto: deAca("a", { llevaLote: false, pvp: sePuede }),
      },
    });
    const inicial = eleccionInicial(producto, TODO);
    expect(lotesPorCargar(producto, inicial, TODO)).toHaveLength(1);
    expect(
      lotesPorCargar(producto, { ...inicial, seguirPvp: false }, TODO),
    ).toEqual([]);
  });

  it("ofrece el vencimiento sólo si donde entra lo lleva", () => {
    const enUnoSinVencimiento = llega({
      lotes,
      reconocido: {
        como: "CODIGO",
        producto: deAca("a", { llevaVencimiento: false, pvp: sePuede }),
      },
      nuevo: { llevaVencimiento: true },
    });
    const inicial = eleccionInicial(enUnoSinVencimiento, TODO);
    // Al seguir el PVP pasa a ser medicamento, y ésos llevan vencimiento.
    expect(pideVencimiento(enUnoSinVencimiento, inicial, TODO)).toBe(true);
    expect(
      pideVencimiento(
        enUnoSinVencimiento,
        { ...inicial, seguirPvp: false },
        TODO,
      ),
    ).toBe(false);
    expect(
      pideVencimiento(
        enUnoSinVencimiento,
        { ...inicial, entraEn: NUEVO },
        TODO,
      ),
    ).toBe(true);
  });

  it("suma las unidades de todos sus lotes", () => {
    expect(unidadesDe({ lotes })).toBe(5);
  });
});

describe("el resumen de cada producto, para controlar muchos", () => {
  const resumen = (
    producto: ProductoPorRecibir,
    cambios: Partial<ReturnType<typeof eleccionInicial>> = {},
    permisos = TODO,
    categoria?: string,
  ) =>
    resumenDe(
      producto,
      { ...eleccionInicial(producto, permisos), ...cambios },
      permisos,
      categoria,
    );

  it("del nuevo dice cómo se crea, en qué categoría y a cuánto se vende", () => {
    expect(resumen(llega())).toEqual({
      donde: "Se crea nuevo, sin categoría",
      precio: "Se vende a $ 1.234,50",
    });
    expect(
      resumen(
        llega({ nuevo: { siguePvp: true } }),
        { nombre: "Pañal XG" },
        TODO,
        "Pañales",
      ),
    ).toEqual({
      donde: "Se crea como Pañal XG, en Pañales",
      precio: "Se vende a $ 1.234,50 y sigue el PVP",
    });
  });

  it("del que ya existe dice si le cambia el precio", () => {
    const producto = llega({
      reconocido: { producto: deAca("a", { pvp: sePuede }), como: "CODIGO" },
    });
    expect(resumen(producto)).toEqual({
      donde: "Entra a Producto a",
      precio: "Su precio pasa de $ 500,00 a $ 612,50 y sigue el PVP",
    });
    const noCambia = "Su precio no cambia: $ 500,00";
    expect(resumen(producto, { seguirPvp: false }).precio).toBe(noCambia);
    // Sin permiso de precios se recibe igual, sin tocarlo.
    expect(
      resumen(producto, {}, { ...TODO, puedeCambiarPrecios: false }).precio,
    ).toBe(noCambia);
  });
});
