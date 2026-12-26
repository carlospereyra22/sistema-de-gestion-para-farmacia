import {
  disenoPublico,
  normalizarDiseno,
  type ContextoPublicoDiseno,
} from "./catalogo-diseno";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const contexto = (hayOfertas: boolean): ContextoPublicoDiseno => ({
  nombres: new Map(),
  hayOfertas,
  hayJuegos: false,
  productosHabilitado: true,
  grupo: null,
});
const OFERTAS = { tipo: "PAGINA", pagina: "OFERTAS" };
const AL_CATALOGO = {
  tipo: "PAGINA",
  pagina: "CATALOGO",
  etiqueta: "Catálogo",
};
const vidriera = (n: number, mas: object = {}) => ({
  id: id(n),
  tipo: "PRODUCTOS",
  titulo: "Ofertas de la semana",
  subtitulo: "Precios especiales por tiempo limitado",
  origen: { tipo: "ALL_OFFERS" },
  ...mas,
});

/** Un inicio como el de "Tienda": todo cuenta con que haya ofertas. */
const tienda = (secciones: object[] = []) =>
  normalizarDiseno({
    encabezado: {
      enlacesDeSiempre: false,
      enlacesOcultos: ["CATALOGO", "OFERTAS"],
      menu: [
        {
          texto: "Ofertas",
          destino: OFERTAS,
          destacado: true,
          icono: "porcentaje",
        },
        { texto: "Pañales", destino: { tipo: "SEARCH", texto: "pañal" } },
      ],
    },
    barraSuperior: {
      visible: true,
      promo: "Mirá las ofertas de la semana",
      destino: OFERTAS,
    },
    pie: {
      visible: true,
      columnas: [
        {
          titulo: "Tienda",
          enlaces: [
            { texto: "Ofertas", destino: OFERTAS },
            {
              texto: "Todos los productos",
              destino: { tipo: "PAGINA", pagina: "CATALOGO" },
            },
          ],
        },
      ],
    },
    secciones: [
      {
        id: id(1),
        tipo: "ACCESOS",
        items: [{ icono: "etiqueta", titulo: "OFERTAS", destino: OFERTAS }],
      },
      {
        id: id(2),
        tipo: "BANNERS",
        boton: { texto: "Ver más", destino: OFERTAS },
        items: [
          {
            imagen: "",
            titulo: "Ofertas de la semana",
            detalle: "Precios especiales en productos elegidos",
            destino: OFERTAS,
          },
          { imagen: id(40), titulo: "Semana Pampers", destino: OFERTAS },
          { imagen: "", titulo: "Pedí desde tu casa" },
        ],
      },
      vidriera(3, {
        banner: {
          imagen: id(41),
          titulo: "Aprovechá las ofertas",
          destino: OFERTAS,
          lado: "IZQUIERDA",
        },
      }),
      ...secciones,
    ],
  });

describe("diseño del catálogo sin ofertas vigentes (SISTEMA-204)", () => {
  it("la vidriera de ofertas muestra los productos del catálogo", () => {
    const { secciones } = disenoPublico(tienda(), contexto(false));
    expect(secciones.find((s) => s.tipo === "PRODUCTOS")).toMatchObject({
      id: id(3),
      titulo: "Nuestros productos",
      subtitulo: "",
      origen: { tipo: "SEARCH", texto: "" },
      banner: {
        imagen: null,
        titulo: "Conocé nuestros productos",
        destino: AL_CATALOGO,
      },
    });
  });

  it("lo que llevaba a Ofertas lleva al catálogo y no habla de ofertas", () => {
    const publico = disenoPublico(tienda(), contexto(false));
    const [accesos, banners] = publico.secciones;
    expect(accesos).toMatchObject({
      items: [{ titulo: "PRODUCTOS", destino: AL_CATALOGO }],
    });
    expect(banners).toMatchObject({
      boton: { texto: "Ver más", destino: AL_CATALOGO },
      items: [
        { titulo: "Nuestros productos", destino: AL_CATALOGO },
        // Lo que escribió la empresa y no habla de ofertas queda igual.
        { titulo: "Semana Pampers", imagen: id(40), destino: AL_CATALOGO },
        { titulo: "Pedí desde tu casa", destino: null },
      ],
    });
    expect(publico.encabezado.menu).toMatchObject([
      {
        texto: "Productos",
        destacado: false,
        icono: "etiqueta",
        destino: AL_CATALOGO,
      },
      { texto: "Pañales" },
    ]);
    expect(publico.barraSuperior).toMatchObject({
      promo: "Mirá todos nuestros productos",
      destino: AL_CATALOGO,
    });
    // En el pie ya había un enlace a todos los productos.
    expect(publico.pie?.columnas[0]?.enlaces.map((e) => e.texto)).toEqual([
      "Todos los productos",
    ]);
    // `enlacesOcultos` nombra la página, no es un texto.
    const { encabezado, ...resto } = publico;
    expect(JSON.stringify([encabezado.menu, resto])).not.toMatch(
      /ofertas|precios especiales/i,
    );
  });

  it("con ofertas queda como se armó, y el diseño guardado no se toca", () => {
    const diseno = tienda();
    const antes = JSON.stringify(diseno);
    disenoPublico(diseno, contexto(false));
    expect(JSON.stringify(diseno)).toBe(antes);

    const publico = disenoPublico(diseno, contexto(true));
    expect(publico.secciones[2]).toMatchObject({
      titulo: "Ofertas de la semana",
      origen: { tipo: "ALL_OFFERS" },
    });
    expect(publico.encabezado.menu[0]?.texto).toBe("Ofertas");
    expect(publico.barraSuperior?.promo).toBe("Mirá las ofertas de la semana");
  });

  it("no repite los productos: una sola vidriera, y ninguna con el catálogo en el inicio", () => {
    const deProductos = (secciones: object[]) =>
      disenoPublico(tienda(secciones), contexto(false))
        .secciones.filter((s) => s.tipo === "PRODUCTOS")
        .map((s) => s.id);
    expect(deProductos([vidriera(4)])).toEqual([id(3)]);
    expect(deProductos([{ id: id(5), tipo: "CATALOGO" }])).toEqual([]);
    // Un catálogo oculto no cuenta: el cliente no lo ve.
    expect(
      deProductos([{ id: id(5), tipo: "CATALOGO", visible: false }]),
    ).toEqual([id(3)]);
  });

  it("si el menú ya tiene el Catálogo de siempre, el enlace a Ofertas no sale", () => {
    const diseno = normalizarDiseno({
      encabezado: {
        enlacesDeSiempre: true,
        enlacesOcultos: ["OFERTAS"],
        menu: [{ texto: "Ofertas", destino: OFERTAS }],
      },
      secciones: [],
    });
    expect(disenoPublico(diseno, contexto(false)).encabezado.menu).toEqual([]);
  });
});
