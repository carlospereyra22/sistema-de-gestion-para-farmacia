import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Dibujo } from "../dibujos";
import { dibujoDeTema, NOMBRES_DE_DIBUJO } from "./dibujo-de-tema";

const farmacia = (titulo: string) => dibujoDeTema(titulo, null, "FARMACIA");

describe("ilustración de cada tarjeta sin foto (SISTEMA-204)", () => {
  it("sale de lo que dice el título, con acentos y en mayúsculas", () => {
    expect(farmacia("Protección solar")).toBe("SOL");
    expect(farmacia("DERMOCOSMÉTICA")).toBe("CUIDADO");
    expect(farmacia("Cuidado de la piel")).toBe("CREMA");
    expect(farmacia("Cuidado personal")).toBe("CABELLO");
    expect(farmacia("Mamá y bebé")).toBe("BEBE");
    expect(farmacia("Cuidado del cabello")).toBe("CABELLO");
    expect(farmacia("Rutina de noche")).toBe("NOCHE");
    expect(farmacia("Dolor y fiebre")).toBe("REMEDIOS");
    expect(farmacia("Perfumes y fragancias")).toBe("PERFUME");
    expect(farmacia("Cuidado del adulto")).toBe("BOTIQUIN");
  });

  it("los datos del negocio tienen el suyo", () => {
    expect(farmacia("Medios de pago")).toBe("TARJETA");
    expect(farmacia("Efectivo")).toBe("EFECTIVO");
    expect(farmacia("Transferencia")).toBe("BANCO");
    expect(farmacia("Débito")).toBe("TARJETA");
    expect(farmacia("Código QR")).toBe("QR");
    expect(farmacia("Envíos a domicilio")).toBe("ENVIO");
    expect(farmacia("Pedidos con receta")).toBe("RECETA");
    expect(farmacia("Nuestra farmacia")).toBe("LOCAL");
    expect(farmacia("Pedí desde tu casa")).toBe("CELULAR");
    expect(farmacia("Ofertas de la semana")).toBe("OFERTAS");
  });

  it("cada rubro ve lo suyo", () => {
    const panalera = (t: string) => dibujoDeTema(t, null, "PANALERA");
    expect(panalera("Pañales")).toBe("PANAL");
    expect(panalera("Mamaderas y chupetes")).toBe("MAMADERA");
    expect(panalera("Leches y papillas")).toBe("LECHE");
    expect(panalera("Juguetes")).toBe("JUGUETES");
    const veterinaria = (t: string) => dibujoDeTema(t, null, "VETERINARIA");
    expect(veterinaria("Alimento para gatos")).toBe("ALIMENTO");
    expect(veterinaria("Pipetas y antipulgas")).toBe("MASCOTA");
    expect(veterinaria("Juguetes")).toBe("HUESO");
    expect(veterinaria("Camas y cuchas")).toBe("CUCHA");
  });

  it("si el título no dice nada, mira qué busca; y si no, el rubro", () => {
    expect(
      dibujoDeTema(
        "Lo nuevo",
        { tipo: "SEARCH", valor: "perfume", valores: [], etiqueta: "perfume" },
        "FARMACIA",
      ),
    ).toBe("PERFUME");
    expect(dibujoDeTema("Lo nuevo", null, "COMERCIO")).toBe("BOLSA");
    expect(dibujoDeTema("", null, "PANALERA")).toBe("BEBE");
  });

  it("todos los nombres tienen su dibujo", () => {
    for (const nombre of NOMBRES_DE_DIBUJO)
      expect(
        renderToStaticMarkup(createElement(Dibujo, { nombre })).length,
      ).toBeGreaterThan(150);
  });
});
