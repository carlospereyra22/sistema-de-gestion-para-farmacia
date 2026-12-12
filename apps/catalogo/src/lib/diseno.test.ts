import { describe, expect, it } from "vitest";

import {
  accionDeDestino,
  COLUMNAS_PRODUCTOS,
  filtrosDeOrigen,
  parrafos,
  rutaConFiltros,
  rutaDePagina,
  variablesDeEstilo,
} from "./diseno";
import { SIN_FILTROS } from "./filtros";

describe("diseño propio del catálogo (SISTEMA-139)", () => {
  it("el Catálogo va al inicio si lo tiene y si no a /buscar", () => {
    expect(rutaDePagina("gio", "CATALOGO", true)).toBe("/gio");
    expect(rutaDePagina("gio", "CATALOGO", false)).toBe("/gio/buscar");
    expect(rutaDePagina("gio", "OFERTAS", false)).toBe("/gio/ofertas");
    expect(rutaDePagina("gio", "INICIO", false)).toBe("/gio");
  });

  it("arma la dirección del catálogo con los filtros", () => {
    const filtros = { ...SIN_FILTROS, laboratorio: "l1,l2" };
    expect(rutaConFiltros("gio", filtros, true)).toBe(
      "/gio?laboratorio=l1%2Cl2",
    );
    expect(rutaConFiltros("gio", SIN_FILTROS, false)).toBe("/gio/buscar");
  });

  it("un producto solo abre su ficha; varios, la lista", () => {
    expect(
      accionDeDestino(
        "gio",
        { tipo: "PRODUCT", valor: "p1", valores: ["p1"], etiqueta: "Ibu" },
        true,
      ),
    ).toEqual({ tipo: "PRODUCTO", id: "p1", nombre: "Ibu" });
    expect(
      accionDeDestino(
        "gio",
        {
          tipo: "PRODUCT",
          valor: "p1",
          valores: ["p1", "p2"],
          etiqueta: "2 productos",
        },
        true,
      ),
    ).toEqual({
      tipo: "FILTRAR",
      filtros: { ...SIN_FILTROS, productos: "p1,p2" },
    });
  });

  it("resuelve páginas, textos, enlaces y todas las ofertas", () => {
    expect(
      accionDeDestino(
        "gio",
        { tipo: "PAGINA", pagina: "CATALOGO", etiqueta: "Catálogo" },
        false,
      ),
    ).toEqual({ tipo: "IR", ruta: "/gio/buscar" });
    expect(
      accionDeDestino(
        "gio",
        { tipo: "TEXTO", titulo: "Envíos", texto: "Gratis", etiqueta: "" },
        true,
      ),
    ).toEqual({ tipo: "TEXTO", titulo: "Envíos", texto: "Gratis" });
    expect(
      accionDeDestino(
        "gio",
        { tipo: "ENLACE", url: "https://x.com", etiqueta: "" },
        true,
      ),
    ).toEqual({ tipo: "ENLACE", url: "https://x.com" });
    expect(
      accionDeDestino(
        "gio",
        { tipo: "ALL_OFFERS", valor: null, valores: [], etiqueta: "" },
        true,
      ),
    ).toEqual({ tipo: "IR", ruta: "/gio/ofertas" });
    expect(accionDeDestino("gio", null, true)).toBeNull();
  });

  it("los productos de una sección salen de su origen", () => {
    expect(filtrosDeOrigen({ tipo: "ALL_OFFERS" })).toEqual({
      filtros: SIN_FILTROS,
      soloOfertas: true,
    });
    expect(filtrosDeOrigen({ tipo: "SEARCH", texto: "solar" })).toEqual({
      filtros: { ...SIN_FILTROS, q: "solar" },
      soloOfertas: false,
    });
    expect(
      filtrosDeOrigen({ tipo: "CATEGORY", valores: ["c1", "c2"] }).filtros
        .categoria,
    ).toBe("c1,c2");
  });

  it("separa los párrafos por renglones en blanco", () => {
    expect(parrafos("Uno\nsigue\n\n\nDos\n\n  ")).toEqual([
      "Uno\nsigue",
      "Dos",
    ]);
  });

  it("el estilo da las letras, el fondo y las esquinas", () => {
    const variables = variablesDeEstilo({
      esquinas: "RECTAS",
      tipografia: "POPPINS",
      tipografiaTitulos: "PLAYFAIR",
      fondo: "BLANCO",
      tarjetas: "SOMBRA",
      titulos: "BARRA",
      alineacionTitulos: "CENTRO",
      anchoContenido: "MEDIO",
      margenes: "NORMALES",
    });
    expect(variables["--font-sans"]).toContain("Poppins");
    expect(variables["--fuente-titulos"]).toContain("Playfair");
    expect(variables["--fondo-catalogo"]).toBe("var(--color-white)");
    expect(variables["--radius-2xl"]).toBe("0.5rem");
  });

  it("el tamaño de las tarjetas cambia cuántos productos entran por fila", () => {
    // Normales es la grilla de siempre: hasta 6 por fila.
    expect(COLUMNAS_PRODUCTOS.NORMALES).toContain("@min-[82rem]:grid-cols-6");
    expect(COLUMNAS_PRODUCTOS.CHICAS).toContain("grid-cols-7");
    expect(COLUMNAS_PRODUCTOS.GRANDES).not.toContain("grid-cols-6");
  });
});
