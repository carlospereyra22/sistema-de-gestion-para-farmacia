import { describe, expect, it } from "vitest";
import type { DisenoCatalogo } from "@gestion/contracts";

import {
  avisosDelDiseno,
  destinoNuevo,
  disenoDeBase,
  disenoDeEjemplo,
  duplicarSeccion,
  enlacesOcultosDe,
  esEnlaceSeguro,
  faltaEnDestino,
  mostrarEnlaceFijo,
  mover,
  nuevaSeccion,
  paraGuardar,
  tipoDeDestino,
} from "./catalogo-diseno";
import { medidaAchicada, pesoDeDataUrl } from "./prepare-diseno-image";

let n = 0;
const nuevoId = () => `id-${++n}`;

const vacio = (): DisenoCatalogo => ({
  version: 1,
  estilo: {
    esquinas: "SUAVES",
    tipografia: "INTER",
    tipografiaTitulos: "INTER",
    fondo: "GRIS",
    tarjetas: "BORDE",
    titulos: "SIMPLE",
    alineacionTitulos: "IZQUIERDA",
    anchoContenido: "MEDIO",
    margenes: "NORMALES",
    colores: null,
  },
  encabezado: {
    disposicion: "CLASICA",
    mostrarNombre: true,
    menu: [],
    fondoMenu: "BLANCO",
    alineacionMenu: "IZQUIERDA",
    lugarMenu: "BARRA",
    enlacesDeSiempre: true,
  },
  secciones: [],
  paginaCatalogo: {
    carrusel: true,
    filtros: true,
    destacadas: true,
    altoCarrusel: "MEDIO",
    titulo: "",
    subtitulo: "",
    textoBuscador: "",
    tarjetas: "NORMALES",
  },
  avisos: {
    visible: true,
    color: "MARCA",
    velocidad: "NORMAL",
    tamano: "NORMAL",
  },
});

describe("editor del diseño del catálogo (SISTEMA-139)", () => {
  it("cada tipo de sección nueva viene lista para completar", () => {
    const productos = nuevaSeccion("PRODUCTOS", "p");
    expect(productos).toMatchObject({
      id: "p",
      tipo: "PRODUCTOS",
      origen: { tipo: "ALL_OFFERS" },
      visible: true,
      grupos: [],
    });
    expect(nuevaSeccion("ACCESOS", "a")).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ titulo: "Envíos" }),
      ]),
    });
  });

  it("duplicar copia todo con otro id, sin compartir los elementos", () => {
    const original = nuevaSeccion("ACCESOS", "a");
    const copia = duplicarSeccion(original, "b");
    expect(copia.id).toBe("b");
    if (copia.tipo === "ACCESOS" && original.tipo === "ACCESOS") {
      copia.items[0]!.titulo = "Otro";
      expect(original.items[0]!.titulo).toBe("Envíos");
    }
  });

  it("mueve una sección sin salirse de la lista", () => {
    expect(mover(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(mover(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
  });

  it("no manda lo que está a medio completar", () => {
    const diseno = vacio();
    diseno.encabezado.menu = [
      {
        texto: "",
        destino: null,
        destacado: false,
        icono: null,
        imagenIcono: null,
      },
      {
        texto: "Web",
        destino: { tipo: "ENLACE", url: "http://inseguro.com" },
        destacado: false,
        icono: null,
        imagenIcono: null,
      },
    ];
    diseno.secciones = [
      {
        ...nuevaSeccion("BANNERS", "b"),
        tipo: "BANNERS",
        columnas: 2,
        proporcion: "APAISADA",
        items: [
          { imagen: "", titulo: "Sin foto", destino: null },
          {
            imagen: "img",
            titulo: "Con foto",
            destino: { tipo: "CATEGORY", valores: [] },
          },
        ],
      },
    ];
    const limpio = paraGuardar(diseno);
    expect(limpio.encabezado.menu).toEqual([
      {
        texto: "Web",
        destino: null,
        destacado: false,
        icono: null,
        imagenIcono: null,
      },
    ]);
    const banners = limpio.secciones[0];
    expect(banners?.tipo === "BANNERS" && banners.items).toEqual([
      // Con título va sobre un color, sin foto (SISTEMA-189).
      { imagen: "", titulo: "Sin foto", destino: null },
      { imagen: "img", titulo: "Con foto", destino: null },
    ]);
    // Lo de la pantalla no se toca.
    expect(diseno.encabezado.menu).toHaveLength(2);
  });

  it("avisa lo que no se va a ver", () => {
    const diseno = vacio();
    diseno.secciones = [
      { ...nuevaSeccion("MOSAICO", "m") },
      { ...nuevaSeccion("TEXTO", "t") },
      {
        ...nuevaSeccion("PRODUCTOS", "p"),
        tipo: "PRODUCTOS",
        origen: { tipo: "SEARCH", texto: " " },
        cantidad: 8,
        modo: "GRILLA",
        pasaSola: "NO",
        verTodos: false,
      },
      { ...nuevaSeccion("ACCESOS", "a") },
    ];
    // Cada aviso sabe a qué sección llevar.
    expect(avisosDelDiseno(diseno)).toEqual([
      {
        titulo: "1. Categorías",
        detalle: "No tiene elementos completos.",
        seccionId: diseno.secciones[0]?.id,
      },
      {
        titulo: "2. Texto",
        detalle: "Está vacía.",
        seccionId: diseno.secciones[1]?.id,
      },
      {
        titulo: "3. Ofertas de la semana",
        detalle: "Elegí de dónde salen los productos.",
        seccionId: diseno.secciones[2]?.id,
      },
    ]);
  });

  it("los destinos se eligen, se completan y se validan", () => {
    expect(tipoDeDestino({ tipo: "OFFER", valores: ["o"] })).toBe("OFERTAS");
    expect(tipoDeDestino(null)).toBe("");
    expect(destinoNuevo("OFERTAS")).toEqual({ tipo: "ALL_OFFERS" });
    expect(destinoNuevo("CATEGORY")).toEqual({ tipo: "CATEGORY", valores: [] });
    expect(faltaEnDestino({ tipo: "CATEGORY", valores: [] })).not.toBe("");
    expect(
      faltaEnDestino({ tipo: "TEXTO", titulo: "Envíos", texto: "" }),
    ).not.toBe("");
    expect(faltaEnDestino({ tipo: "PAGINA", pagina: "OFERTAS" })).toBe("");
    expect(esEnlaceSeguro("https://wa.me/54911")).toBe(true);
    expect(esEnlaceSeguro("http://wa.me")).toBe(false);
    expect(esEnlaceSeguro("javascript:alert(1)")).toBe(false);
  });

  it("el ejemplo arma un inicio completo y deja el menú propio", () => {
    const base = vacio();
    base.encabezado.menu = [
      {
        texto: "Mío",
        destino: null,
        destacado: false,
        icono: null,
        imagenIcono: null,
      },
    ];
    const ejemplo = disenoDeEjemplo(base, nuevoId);
    expect(ejemplo.secciones.map((s) => s.tipo)).toEqual([
      "CARRUSEL",
      "ACCESOS",
      "MOSAICO",
      "MARCAS",
      "MOSAICO",
      "PRODUCTOS",
      "MOSAICO",
      "PRODUCTOS",
      "PRODUCTOS",
    ]);
    expect(ejemplo.encabezado.menu).toEqual(base.encabezado.menu);
    expect(new Set(ejemplo.secciones.map((s) => s.id)).size).toBe(9);
    // Es todo el diseño: estilo, encabezado, franja y página Catálogo.
    expect(ejemplo.estilo.anchoContenido).toBe("ANCHO");
    expect(ejemplo.encabezado.disposicion).toBe("BUSCADOR");
    expect(ejemplo.paginaCatalogo.destacadas).toBe(false);
    expect(ejemplo.secciones[3]).toMatchObject({
      tipo: "MARCAS",
      pasaSola: "LENTO",
    });
    // Todo lo del ejemplo se puede guardar tal cual.
    expect(paraGuardar(ejemplo)).toEqual(ejemplo);
    // Y se ve todo: nada a medio armar.
    expect(avisosDelDiseno(ejemplo)).toEqual([]);
  });

  it("«Ofertas» no sale dos veces en el menú, pero nunca falta (SISTEMA-194)", () => {
    const ocultos = (menu: DisenoCatalogo["encabezado"]["menu"]) =>
      disenoDeBase(
        "EJEMPLO",
        { ...vacio(), encabezado: { ...vacio().encabezado, menu } },
        nuevoId,
      ).encabezado.enlacesOcultos;
    // El menú del diseño ya lleva a Ofertas: el enlace fijo se esconde.
    expect(ocultos([])).toEqual(["OFERTAS"]);
    // Con un menú propio que no la tiene, el fijo sigue.
    expect(
      ocultos([
        {
          texto: "Bebés",
          destino: { tipo: "SEARCH", texto: "bebe" },
          destacado: false,
          icono: null,
          imagenIcono: null,
        },
      ]),
    ).toEqual([]);
  });

  it("arma el diseño Básico: el catálogo de siempre, con el menú propio", () => {
    const base = vacio();
    const basico = disenoDeBase("SIEMPRE", base, nuevoId);
    expect(basico.secciones.map((s) => s.tipo)).toEqual([
      "CARRUSEL",
      "CATALOGO",
    ]);
    expect(basico.secciones[1]).toMatchObject({
      filtros: true,
      destacadas: true,
    });
    expect(basico.encabezado.disposicion).toBe("CLASICA");
    expect(paraGuardar(basico)).toEqual(basico);
    expect(avisosDelDiseno(basico)).toEqual([]);
    // Las secciones no comparten la lista de grupos.
    basico.secciones[0]!.grupos.push("g");
    expect(basico.secciones[1]!.grupos).toEqual([]);
    expect(disenoDeBase("SIEMPRE", base, nuevoId).secciones[0]!.grupos).toEqual(
      [],
    );
  });

  it("arma el diseño Moderno completo, con ids nuevos y el menú propio", () => {
    const base = vacio();
    const sinMenu = disenoDeBase("BIENESTAR", base, nuevoId);
    expect(sinMenu.secciones.map((s) => s.tipo)).toEqual([
      "CARRUSEL",
      "IMAGEN_TEXTO",
      "ACCESOS",
      "MOSAICO",
      "PRODUCTOS",
      "MOSAICO",
      "PRODUCTOS",
      "MARCAS",
      "TEXTO",
    ]);
    expect(new Set(sinMenu.secciones.map((s) => s.id)).size).toBe(9);
    // Sin menú propio, trae el suyo.
    expect(sinMenu.encabezado.menu.map((m) => m.texto)).toEqual([
      "Ofertas",
      "Cuidado de la piel",
      "Mamá y bebé",
      "Vitaminas",
    ]);
    expect(sinMenu.estilo).toMatchObject({
      tipografiaTitulos: "PLAYFAIR",
      esquinas: "REDONDEADAS",
    });
    // Se puede guardar tal cual y se ve todo.
    expect(paraGuardar(sinMenu)).toEqual(sinMenu);
    expect(avisosDelDiseno(sinMenu)).toEqual([]);

    // Usarlo dos veces no comparte nada entre las copias.
    const otra = disenoDeBase("BIENESTAR", base, nuevoId);
    otra.encabezado.menu[0]!.texto = "Cambiado";
    expect(sinMenu.encabezado.menu[0]!.texto).toBe("Ofertas");
    expect(
      disenoDeBase("BIENESTAR", base, nuevoId).encabezado.menu[0]!.texto,
    ).toBe("Ofertas");
  });

  it("achica las imágenes y mide lo que pesan", () => {
    expect(medidaAchicada(3200, 1600, 1600)).toEqual({
      ancho: 1600,
      alto: 800,
    });
    expect(medidaAchicada(800, 600, 1600)).toEqual({ ancho: 800, alto: 600 });
    expect(medidaAchicada(1000, 4000, 1600)).toEqual({
      ancho: 400,
      alto: 1600,
    });
    expect(pesoDeDataUrl("data:image/png;base64,AAAA")).toBe(3);
    expect(pesoDeDataUrl("data:image/png;base64,AAA=")).toBe(2);
  });
});

describe("enlaces del catálogo en la barra (SISTEMA-143)", () => {
  it("los diseños de antes los toman de la llave «Enlaces de siempre»", () => {
    expect(enlacesOcultosDe({ enlacesDeSiempre: true })).toEqual([]);
    expect(enlacesOcultosDe({ enlacesDeSiempre: false })).toEqual([
      "INICIO",
      "CATALOGO",
      "PRODUCTOS",
      "OFERTAS",
      "JUEGOS",
    ]);
  });

  it("saca y vuelve a poner uno por uno, en el orden de la barra", () => {
    const sinCuenta = mostrarEnlaceFijo(
      { enlacesDeSiempre: true },
      "CUENTA",
      false,
    );
    expect(sinCuenta).toEqual({
      enlacesOcultos: ["CUENTA"],
      enlacesDeSiempre: true,
    });
    const sinPedidos = mostrarEnlaceFijo(sinCuenta, "PEDIDOS", false);
    expect(sinPedidos.enlacesOcultos).toEqual(["PEDIDOS", "CUENTA"]);
    expect(
      mostrarEnlaceFijo(sinPedidos, "CUENTA", true).enlacesOcultos,
    ).toEqual(["PEDIDOS"]);
  });

  it("desde la llave apagada, prender Inicio deja ocultos los otros cuatro", () => {
    const conInicio = mostrarEnlaceFijo(
      { enlacesDeSiempre: false },
      "INICIO",
      true,
    );
    expect(conInicio).toEqual({
      enlacesOcultos: ["CATALOGO", "PRODUCTOS", "OFERTAS", "JUEGOS"],
      enlacesDeSiempre: true,
    });
  });
});
