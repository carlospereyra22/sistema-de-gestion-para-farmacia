import type { SeccionPublicaDiseno } from "@gestion/contracts";
import { describe, expect, it } from "vitest";

import {
  accesosEnCelular,
  accesosEnTableta,
  accionDeDestino,
  colorDelDibujo,
  colorDeTarjeta,
  tonoIntenso,
  COLUMNAS_PRODUCTOS,
  ENCUADRE_IMAGEN,
  enlacesOcultos,
  fondoDeMenu,
  fondoDeSeccion,
  paletaDelCatalogo,
  filtrosDeOrigen,
  parrafos,
  pasaSolaEnCelular,
  rutaConFiltros,
  rutaDePagina,
  variablesDeEstilo,
  vidrieraSinOfertas,
} from "./diseno";
import { SIN_FILTROS } from "./filtros";

describe("vidriera de ofertas sin productos para mostrar (SISTEMA-204)", () => {
  const vidriera = (id: string) =>
    ({
      id,
      tipo: "PRODUCTOS",
      titulo: "Ofertas de la semana",
      origen: { tipo: "ALL_OFFERS" },
    }) as SeccionPublicaDiseno & { tipo: "PRODUCTOS" };
  const secciones = [vidriera("a"), vidriera("b")];

  it("la primera muestra todos los productos", () => {
    const otra = vidrieraSinOfertas(secciones[0]!, {
      conCatalogo: false,
      secciones,
    });
    expect(otra?.titulo).toBe("Nuestros productos");
    expect(otra && filtrosDeOrigen(otra.origen)).toEqual({
      filtros: SIN_FILTROS,
      soloOfertas: false,
    });
  });

  it("no se repite, ni se agrega si el catálogo está en el inicio", () => {
    expect(
      vidrieraSinOfertas(secciones[1]!, { conCatalogo: false, secciones }),
    ).toBeNull();
    expect(
      vidrieraSinOfertas(secciones[0]!, { conCatalogo: true, secciones }),
    ).toBeNull();
  });

  it("con el catálogo en el inicio, un enlace al catálogo baja hasta él", () => {
    expect(
      accionDeDestino(
        "gio",
        { tipo: "PAGINA", pagina: "CATALOGO", etiqueta: "Catálogo" },
        true,
      ),
    ).toEqual({ tipo: "FILTRAR", filtros: SIN_FILTROS });
  });
});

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
      colores: null,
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

  it("con colores propios, el catálogo los pone encima de los de la farmacia (SISTEMA-140)", () => {
    const deLaFarmacia = {
      principal: "#0f766e",
      degrade1: "#115e59",
      degrade2: "#0d9488",
      degrade3: "#5eead4",
      acento: "#e11d48",
      grafico1: "#111111",
      grafico2: "#222222",
      grafico3: "#333333",
      grafico4: "#444444",
      grafico5: "#555555",
    };
    const propios = {
      principal: "#1d4ed8",
      degrade1: "#1e3a8a",
      degrade2: "#2563eb",
      degrade3: "#93c5fd",
      acento: "#c2410c",
    } as const;
    // Sin colores propios, los de la farmacia (o ninguno: los de siempre).
    expect(paletaDelCatalogo(deLaFarmacia, null)).toEqual(deLaFarmacia);
    expect(paletaDelCatalogo(null, null)).toBeNull();
    // Con colores propios: ésos encima, los gráficos de la farmacia.
    expect(paletaDelCatalogo(deLaFarmacia, propios)).toEqual({
      ...deLaFarmacia,
      ...propios,
    });
    // Sin paleta de la farmacia: el resto se sugiere del principal propio.
    const sola = paletaDelCatalogo(null, propios);
    expect(sola).toMatchObject(propios);
    expect(sola?.grafico1).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("un color propio pinta el fondo y elige el texto que mejor se lee", () => {
    expect(fondoDeSeccion("#111827")).toEqual({
      clase: "text-white",
      oscuro: true,
      estilo: { backgroundColor: "#111827" },
    });
    expect(fondoDeSeccion("#fef3c7")).toMatchObject({
      clase: "text-slate-900",
      oscuro: false,
    });
    // Los de la paleta siguen con sus clases.
    expect(fondoDeSeccion("MARCA")).toEqual({
      clase: "bg-teal-700 text-white",
      oscuro: true,
    });
    // El dibujo sobre claro toma el color de la tarjeta o el de la marca, nunca
    // el casi negro del texto (SISTEMA-205).
    expect(tonoIntenso("#dd9bc6")).toBe("hsl(321 55% 38%)");
    expect(tonoIntenso("#f1f1f1")).toBeNull();
    expect(colorDelDibujo("#dd9bc6").estilo).toEqual({
      color: "hsl(321 55% 38%)",
    });
    expect(colorDelDibujo("BLANCO").clase).toContain("text-teal-700");
    // Sobre un color pleno va en blanco, con los detalles de ese color.
    expect(colorDelDibujo("MARCA")).toEqual({ clase: "dibujo-en-marca" });
    expect(colorDelDibujo("#7e22ce").estilo).toEqual({
      "--detalle-del-dibujo": "#7e22ce",
    });
    expect(colorDelDibujo("MARCA", true).clase).toContain("text-teal-700");
    expect(colorDeTarjeta("MARCA_CLARO").oscuro).toBe(false);
    expect(colorDeTarjeta("#7e22ce")).toMatchObject({ oscuro: true });
    expect(fondoDeMenu("#ffffff")).toMatchObject({
      clase: "border-transparent",
      oscuro: false,
      estilo: { backgroundColor: "#ffffff" },
    });
  });

  it("el encuadre de la foto de una tarjeta: recorta dejando una parte o la muestra entera", () => {
    expect(ENCUADRE_IMAGEN.ARRIBA).toContain("object-top");
    expect(ENCUADRE_IMAGEN.ABAJO).toContain("object-bottom");
    expect(ENCUADRE_IMAGEN.CENTRO).toContain("object-cover");
    expect(ENCUADRE_IMAGEN.ENTERA).toBe("object-contain");
  });

  it("los enlaces fijos que se sacan de la barra (SISTEMA-143)", () => {
    // Sin diseño propio, todos.
    expect(enlacesOcultos(undefined).size).toBe(0);
    // Diseños de antes: la llave "Enlaces de siempre".
    expect([...enlacesOcultos({ enlacesDeSiempre: false })]).toEqual([
      "INICIO",
      "CATALOGO",
      "PRODUCTOS",
      "OFERTAS",
      "JUEGOS",
    ]);
    // Uno por uno: manda la lista.
    expect([
      ...enlacesOcultos({
        enlacesDeSiempre: true,
        enlacesOcultos: ["PEDIDOS", "CUENTA"],
      }),
    ]).toEqual(["PEDIDOS", "CUENTA"]);
  });
});

describe("accesos en la tableta (SISTEMA-194)", () => {
  const porFila = (cuantos: number, enTarjeta: boolean) =>
    Number(/\/(\d)\)\]$/.exec(accesosEnTableta(cuantos, enTarjeta))?.[1]);

  it("cinco íconos entran en una fila; en tarjeta, de a tres y centrados", () => {
    expect(porFila(5, false)).toBe(5);
    expect(porFila(5, true)).toBe(3);
    expect(accesosEnTableta(5, true)).toContain("justify-center");
  });

  it("cuatro no dejan uno solo abajo", () => {
    expect(porFila(4, false)).toBe(4);
    expect(porFila(4, true)).toBe(2);
    expect(porFila(8, false)).toBe(4);
    expect(porFila(6, false)).toBe(3);
  });
});

describe("mejoras para el celular (SISTEMA-201)", () => {
  it("la fila de banners pasa sola salvo que la farmacia la frene", () => {
    expect(pasaSolaEnCelular({})).toBe("NORMAL");
    expect(pasaSolaEnCelular({ pasaSola: "NO" })).toBe("NORMAL");
    expect(pasaSolaEnCelular({ pasaSola: "LENTO" })).toBe("LENTO");
    expect(
      pasaSolaEnCelular({ pasaSola: "RAPIDO", pasaSolaCelular: "NO" }),
    ).toBe("NO");
  });

  it("los accesos van de a tres; dos, cuatro o en tarjeta, de a dos", () => {
    expect(accesosEnCelular(5, false)).toContain("/3)");
    expect(accesosEnCelular(4, false)).not.toContain("/3)");
    expect(accesosEnCelular(5, true)).not.toContain("/3)");
  });
});
