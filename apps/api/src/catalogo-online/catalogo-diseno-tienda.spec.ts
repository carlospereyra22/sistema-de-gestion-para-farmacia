import {
  destinosDelDiseno,
  disenoPublico,
  imagenesDelDiseno,
  normalizarDiseno,
} from "./catalogo-diseno";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const contexto = {
  nombres: new Map([[`CATEGORY:${id(1)}`, "Pañales"]]),
  hayOfertas: true,
  hayJuegos: false,
  productosHabilitado: true,
  grupo: null,
};
const categoria = (n: number) => ({ tipo: "CATEGORY", valores: [id(n)] });

/** Un diseño con todo lo de SISTEMA-189. */
const completo = () => ({
  estilo: {
    tarjeta: {
      alineacion: "CENTRO",
      comprar: "CANTIDAD",
      descuento: "SOLIDO",
      cuotas: 6,
      sinImpuestos: true,
    },
  },
  encabezado: {
    disposicion: "BUSCADOR",
    tamanoLogo: "GRANDE",
    buscador: "BOTON",
    categorias: { visible: true, texto: "Categorías" },
    mayusculas: true,
    anchoCompleto: true,
    iconosPlenos: true,
    menu: [
      {
        texto: "Nosotros",
        hijos: [
          { texto: "Pañales", destino: categoria(1) },
          { texto: "Ya no está", destino: categoria(3) },
        ],
      },
    ],
  },
  redes: { instagram: "https://www.instagram.com/tienda" },
  barraSuperior: { visible: true, color: "#6B7280", promo: "Ofertas" },
  ventanaEntrada: { visible: true, imagen: id(41) },
  pie: {
    visible: true,
    columnas: [
      { titulo: "Tienda", enlaces: [{ texto: "A", destino: categoria(1) }] },
      { titulo: "", enlaces: [] },
    ],
    contacto: { mail: "Hola@Tienda.com" },
    logos: [
      { titulo: "Pagos", items: [{ imagen: id(42), destino: categoria(1) }] },
      { titulo: "Sin nada", items: [] },
    ],
    arrepentimiento: true,
  },
  botonSubir: true,
  secciones: [
    {
      id: id(20),
      tipo: "BANNERS",
      proporcion: "TARJETA",
      modo: "CARRUSEL",
      pasaSolaCelular: "NO",
      borde: true,
      boton: { texto: "Ver más", destino: categoria(1) },
      items: [{ titulo: "Efectivo", detalle: "En el local", legal: "Bases" }],
    },
    {
      id: id(21),
      tipo: "PRODUCTOS",
      origen: { tipo: "ALL_OFFERS" },
      avance: "PANTALLA",
      puntos: true,
      etiqueta: "Exclusivo",
      banner: { imagen: id(43), destino: categoria(1) },
    },
    {
      id: id(22),
      tipo: "MOSAICO",
      forma: "BOTON",
      textoEn: "BANDA",
      items: [{ titulo: "Solares" }],
    },
  ],
});

describe("diseño de tienda (SISTEMA-189)", () => {
  it("un diseño de antes no gana nada: se ve igual", () => {
    const viejo = normalizarDiseno({
      encabezado: { menu: [{ texto: "Ofertas" }] },
      secciones: [
        { id: id(20), tipo: "BANNERS", items: [{ imagen: id(40) }] },
        { id: id(21), tipo: "MARCAS", items: [] },
      ],
    });
    for (const clave of [
      "redes",
      "barraSuperior",
      "ventanaEntrada",
      "pie",
      "botonSubir",
    ])
      expect(viejo).not.toHaveProperty(clave);
    expect(viejo.estilo).not.toHaveProperty("tarjeta");
    expect(viejo.encabezado).not.toHaveProperty("tamanoLogo");
    expect(viejo.encabezado.menu[0]).not.toHaveProperty("hijos");
    expect(viejo.secciones[0]).not.toHaveProperty("modo");
    expect(viejo.secciones[1]).not.toHaveProperty("borde");
    expect(disenoPublico(viejo, contexto)).not.toHaveProperty("pie");
  });

  it("guarda todo limpio y volver a guardarlo no lo cambia", () => {
    const diseno = normalizarDiseno(completo());
    expect(diseno.barraSuperior?.color).toBe("#6b7280");
    expect(diseno.pie?.contacto.mail).toBe("hola@tienda.com");
    expect(diseno.estilo.tarjeta?.cuotas).toBe(6);
    expect(normalizarDiseno(JSON.parse(JSON.stringify(diseno)))).toEqual(
      diseno,
    );
  });

  it("encuentra las imágenes y los destinos de las partes nuevas", () => {
    const diseno = normalizarDiseno(completo());
    expect(imagenesDelDiseno(diseno).sort()).toEqual([id(41), id(42), id(43)]);
    // Submenú (2), botón y banner de las secciones, pie y su logo.
    expect(
      destinosDelDiseno(diseno).filter((d) => d?.tipo === "CATEGORY"),
    ).toHaveLength(6);
  });

  it("al cliente le llega con los destinos resueltos y sin lo vacío", () => {
    const publico = disenoPublico(normalizarDiseno(completo()), contexto);
    expect(publico.encabezado.menu[0]?.hijos?.map((h) => h.destino)).toEqual([
      expect.objectContaining({ etiqueta: "Pañales" }),
      null,
    ]);
    expect(publico.pie?.columnas).toHaveLength(1);
    expect(publico.pie?.logos).toHaveLength(1);
    const [banners, productos] = publico.secciones;
    expect(banners?.tipo === "BANNERS" && banners.boton?.destino).toMatchObject(
      { etiqueta: "Pañales" },
    );
    expect(
      productos?.tipo === "PRODUCTOS" && productos.banner?.destino,
    ).toMatchObject({ etiqueta: "Pañales" });
  });

  it("la barra de arriba se mueve sólo si se prende (SISTEMA-198)", () => {
    const con = (movimiento?: string) =>
      normalizarDiseno({
        ...completo(),
        barraSuperior: { visible: true, promo: "Ofertas", movimiento },
      });
    expect(con().barraSuperior).not.toHaveProperty("movimiento");
    expect(con("LENTA").barraSuperior?.movimiento).toBe("LENTA");
    expect(
      disenoPublico(con("LENTA"), contexto).barraSuperior?.movimiento,
    ).toBe("LENTA");
    expect(() => con("LUZ")).toThrow("la velocidad de la barra de arriba");
  });

  it("la barra y la franja comparten las opciones de la cinta (SISTEMA-200)", () => {
    const con = (barra: object, avisos: object) =>
      normalizarDiseno({
        ...completo(),
        barraSuperior: { visible: true, promo: "Ofertas", ...barra },
        avisos,
      });
    const sinElegir = con({}, {});
    expect(sinElegir.barraSuperior).not.toHaveProperty("separacion");
    expect(sinElegir.barraSuperior).not.toHaveProperty("tamano");
    expect(sinElegir.avisos).not.toHaveProperty("posicion");
    expect(con({}, { posicion: "MENU" }).avisos).not.toHaveProperty("posicion");

    const publico = disenoPublico(
      con({ separacion: "WIDE", tamano: "GRANDE" }, { posicion: "ARRIBA" }),
      contexto,
    );
    expect(publico.barraSuperior).toMatchObject({
      separacion: "WIDE",
      tamano: "GRANDE",
    });
    expect(publico.avisos?.posicion).toBe("ARRIBA");
    expect(() => con({ separacion: "ENORME" }, {})).toThrow("separación");
    expect(() => con({}, { posicion: "ABAJO" })).toThrow("dónde va la franja");
  });

  it("lo apagado no se manda", () => {
    const d = completo();
    d.pie.visible = false;
    d.barraSuperior.visible = false;
    d.ventanaEntrada.visible = false;
    const publico = disenoPublico(normalizarDiseno(d), contexto);
    for (const clave of ["pie", "barraSuperior", "ventanaEntrada"])
      expect(publico).not.toHaveProperty(clave);
  });

  it("cada red lleva sólo a su sitio", () => {
    const con = (instagram: string) => () =>
      normalizarDiseno({ redes: { instagram } });
    expect(con("https://instagram.com/x")).not.toThrow();
    for (const mala of [
      "http://instagram.com/x",
      "https://instagram.com.malo.com/x",
      "https://malo.com/instagram.com",
      "instagram.com/x",
    ])
      expect(con(mala)).toThrow("Instagram");
  });

  it("rechaza lo que no se puede mostrar", () => {
    expect(() =>
      normalizarDiseno({ pie: { contacto: { mail: "nada" } } }),
    ).toThrow("mail");
    expect(() =>
      normalizarDiseno({ estilo: { tarjeta: { cuotas: 99 } } }),
    ).toThrow("cuotas");
    expect(() =>
      normalizarDiseno({
        secciones: [
          {
            id: id(20),
            tipo: "PRODUCTOS",
            origen: { tipo: "ALL_OFFERS" },
            banner: {},
          },
        ],
      }),
    ).toThrow("Poné un título o una imagen");
  });
});
