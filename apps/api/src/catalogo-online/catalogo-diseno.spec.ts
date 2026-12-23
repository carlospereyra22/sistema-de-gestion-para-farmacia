import { BadRequestException } from "@nestjs/common";

import {
  destinoPublico,
  disenoInicial,
  disenoPublico,
  imagenDeDiseno,
  imagenesDelDiseno,
  idsPorTipo,
  destinosDelDiseno,
  leerDiseno,
  normalizarDiseno,
  type ContextoPublicoDiseno,
} from "./catalogo-diseno";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
let contador = 100;
const nuevoId = () => id(contador++);

const contexto = (
  cambios: Partial<ContextoPublicoDiseno> = {},
): ContextoPublicoDiseno => ({
  nombres: new Map([
    [`CATEGORY:${id(1)}`, "Dermocosmética"],
    [`LABORATORY:${id(2)}`, "Bayer"],
  ]),
  hayOfertas: true,
  hayJuegos: false,
  productosHabilitado: true,
  grupo: null,
  ...cambios,
});

describe("diseño propio del catálogo (SISTEMA-139)", () => {
  it("un diseño nuevo es el catálogo de siempre: carrusel y catálogo con filtros", () => {
    const diseno = disenoInicial(nuevoId);
    expect(diseno.secciones.map((s) => s.tipo)).toEqual([
      "CARRUSEL",
      "CATALOGO",
    ]);
    // Se puede volver a validar tal cual.
    expect(normalizarDiseno(diseno)).toEqual(diseno);
  });

  it("un diseño nuevo trae ejemplos; uno de antes sigue sin ellos (SISTEMA-194)", () => {
    const nuevo = disenoInicial(nuevoId);
    expect(nuevo.ejemplos).toEqual({ banners: true, avisos: true });
    expect(disenoPublico(nuevo, contexto()).ejemplos).toEqual({
      banners: true,
      avisos: true,
    });

    // Lo ya publicado no cambia solo: sin la clave no se agrega nada.
    const viejo = normalizarDiseno({ secciones: [] });
    expect(viejo.ejemplos).toBeUndefined();
    expect(disenoPublico(viejo, contexto()).ejemplos).toBeUndefined();

    expect(
      normalizarDiseno({
        secciones: [],
        ejemplos: { banners: false, avisos: true },
      }).ejemplos,
    ).toEqual({ banners: false, avisos: true });
  });

  it("completa lo que falta con lo de siempre y limpia los textos", () => {
    const diseno = normalizarDiseno({
      secciones: [
        {
          id: id(10),
          tipo: "ACCESOS",
          titulo: "  Nuestros   servicios ",
          items: [
            {
              icono: "envio",
              titulo: "Envíos a domicilio",
              destino: {
                tipo: "TEXTO",
                titulo: "Envíos",
                texto: "Llegamos en 48 horas.\r\n\r\n\r\nTodo el barrio.",
              },
            },
          ],
        },
      ],
    });
    expect(diseno.estilo.esquinas).toBe("SUAVES");
    expect(diseno.encabezado.disposicion).toBe("CLASICA");
    const [accesos] = diseno.secciones;
    expect(accesos).toMatchObject({
      titulo: "Nuestros servicios",
      visible: true,
      fondo: "NINGUNO",
      estilo: "TARJETA",
    });
    expect(accesos?.tipo === "ACCESOS" && accesos.items[0]?.destino).toEqual({
      tipo: "TEXTO",
      titulo: "Envíos",
      texto: "Llegamos en 48 horas.\n\nTodo el barrio.",
    });
  });

  it("rechaza lo que no se puede mostrar, con un mensaje claro", () => {
    const con = (seccion: object) => () =>
      normalizarDiseno({ secciones: [{ id: id(20), ...seccion }] });
    // Con título va sobre un color; sin nada, no hay qué mostrar (SISTEMA-189).
    expect(
      con({ tipo: "BANNERS", items: [{ titulo: "Sin foto" }] }),
    ).not.toThrow();
    expect(con({ tipo: "BANNERS", items: [{}] })).toThrow(
      "Poné un título o una imagen",
    );
    expect(
      con({
        tipo: "ACCESOS",
        items: [
          {
            titulo: "Web",
            destino: { tipo: "ENLACE", url: "http://sitio.com" },
          },
        ],
      }),
    ).toThrow("https://");
    expect(
      con({ tipo: "MOSAICO", columnas: 9, items: [{ titulo: "A" }] }),
    ).toThrow("Las columnas va de 1 a 6");
    expect(() =>
      normalizarDiseno({
        secciones: [
          { id: id(21), tipo: "CATALOGO" },
          { id: id(22), tipo: "CATALOGO" },
        ],
      }),
    ).toThrow("una sola vez");
    expect(() =>
      normalizarDiseno({
        secciones: [
          { id: id(23), tipo: "ESPACIO" },
          { id: id(23), tipo: "ESPACIO" },
        ],
      }),
    ).toThrow(BadRequestException);
  });

  it("la página Catálogo y la franja de avisos: lo de siempre si faltan, y se validan", () => {
    // Un diseño guardado antes de estas opciones se ve como siempre.
    const viejo = normalizarDiseno({
      secciones: [],
      paginaCatalogo: { carrusel: false, filtros: true, destacadas: true },
    });
    expect(viejo.paginaCatalogo).toEqual({
      carrusel: false,
      filtros: true,
      destacadas: true,
      altoCarrusel: "MEDIO",
      titulo: "",
      subtitulo: "",
      textoBuscador: "",
      tarjetas: "NORMALES",
    });
    expect(viejo.avisos).toEqual({
      visible: true,
      color: "MARCA",
      velocidad: "NORMAL",
      tamano: "NORMAL",
    });

    const propio = normalizarDiseno({
      secciones: [],
      paginaCatalogo: {
        altoCarrusel: "ALTO",
        titulo: "  Todos   los productos ",
        textoBuscador: "¿Qué buscás?",
        tarjetas: "CHICAS",
      },
      avisos: {
        visible: false,
        color: "OSCURO",
        velocidad: "LENTA",
        tamano: "GRANDE",
      },
    });
    expect(propio.paginaCatalogo.titulo).toBe("Todos los productos");
    expect(propio.paginaCatalogo.altoCarrusel).toBe("ALTO");
    expect(propio.paginaCatalogo.tarjetas).toBe("CHICAS");
    expect(propio.avisos).toEqual({
      visible: false,
      color: "OSCURO",
      velocidad: "LENTA",
      tamano: "GRANDE",
    });
    // El cliente recibe la franja como la eligió la farmacia.
    expect(disenoPublico(propio, contexto()).avisos).toEqual(propio.avisos);

    expect(() =>
      normalizarDiseno({ secciones: [], avisos: { color: "VIOLETA" } }),
    ).toThrow("Elegí el color de la franja de avisos de la lista.");
    expect(() =>
      normalizarDiseno({ secciones: [], avisos: { velocidad: "LUZ" } }),
    ).toThrow("velocidad");
    expect(() =>
      normalizarDiseno({
        secciones: [],
        paginaCatalogo: { textoBuscador: "a".repeat(61) },
      }),
    ).toThrow("60");
  });

  it("el ancho puede ir de lado a lado y los márgenes se eligen", () => {
    // Sin el dato (diseños de antes), los márgenes de siempre.
    expect(normalizarDiseno({ secciones: [] }).estilo.margenes).toBe(
      "NORMALES",
    );
    const estilo = normalizarDiseno({
      secciones: [],
      estilo: { anchoContenido: "COMPLETO", margenes: "CHICOS" },
    }).estilo;
    expect(estilo.anchoContenido).toBe("COMPLETO");
    expect(estilo.margenes).toBe("CHICOS");
    expect(() =>
      normalizarDiseno({ secciones: [], estilo: { margenes: "ENORMES" } }),
    ).toThrow("márgenes");
  });

  it("los enlaces del menú pueden llevar ícono", () => {
    const { menu } = normalizarDiseno({
      secciones: [],
      encabezado: {
        menu: [{ texto: "Ofertas", icono: "porcentaje" }, { texto: "Bebés" }],
      },
    }).encabezado;
    expect(menu.map((m) => m.icono)).toEqual(["porcentaje", null]);
    // Uno propio: cuenta como imagen usada del diseño.
    const conPropio = normalizarDiseno({
      secciones: [],
      encabezado: { menu: [{ texto: "Mío", imagenIcono: id(77) }] },
    });
    expect(conPropio.encabezado.menu[0]!.imagenIcono).toBe(id(77));
    expect(imagenesDelDiseno(conPropio)).toEqual([id(77)]);
    // Y en los accesos rápidos.
    const acceso = normalizarDiseno({
      secciones: [
        {
          id: id(78),
          tipo: "ACCESOS",
          items: [{ titulo: "Envíos", icono: "envio", imagenIcono: id(79) }],
        },
      ],
    });
    expect(imagenesDelDiseno(acceso)).toEqual([id(79)]);
    expect(() =>
      normalizarDiseno({
        secciones: [],
        encabezado: { menu: [{ texto: "X", icono: "dinosaurio" }] },
      }),
    ).toThrow("el ícono");
  });

  it("el menú puede ir arriba y los enlaces de siempre apagarse", () => {
    // Sin el dato (diseños de antes), como siempre.
    expect(normalizarDiseno({ secciones: [] }).encabezado).toMatchObject({
      lugarMenu: "BARRA",
      enlacesDeSiempre: true,
    });
    const encabezado = normalizarDiseno({
      secciones: [],
      encabezado: { lugarMenu: "ARRIBA", enlacesDeSiempre: false },
    }).encabezado;
    expect(encabezado).toMatchObject({
      lugarMenu: "ARRIBA",
      enlacesDeSiempre: false,
    });
    expect(() =>
      normalizarDiseno({ secciones: [], encabezado: { lugarMenu: "COSTADO" } }),
    ).toThrow("dónde va el menú");
  });

  it("las filas de productos y marcas pueden pasar solas", () => {
    const [productos, marcas] = normalizarDiseno({
      secciones: [
        {
          id: id(40),
          tipo: "PRODUCTOS",
          origen: { tipo: "ALL_OFFERS" },
          pasaSola: "RAPIDO",
        },
        { id: id(41), tipo: "MARCAS", items: [{ nombre: "Vichy" }] },
      ],
    }).secciones;
    expect(productos).toMatchObject({ pasaSola: "RAPIDO" });
    // Sin el dato (diseños de antes), no se mueve sola.
    expect(marcas).toMatchObject({ pasaSola: "NO" });
    expect(() =>
      normalizarDiseno({
        secciones: [
          {
            id: id(42),
            tipo: "PRODUCTOS",
            origen: { tipo: "ALL_OFFERS" },
            pasaSola: "VOLANDO",
          },
        ],
      }),
    ).toThrow("si la fila se pasa sola");
  });

  it("qué enlaces del catálogo van en la barra, uno por uno (SISTEMA-143)", () => {
    const enc = (encabezado: object) =>
      normalizarDiseno({ secciones: [], encabezado }).encabezado;
    // Los diseños de antes: sale de la llave "Enlaces de siempre".
    expect(enc({}).enlacesOcultos).toEqual([]);
    expect(enc({ enlacesDeSiempre: false }).enlacesOcultos).toEqual([
      "INICIO",
      "CATALOGO",
      "PRODUCTOS",
      "OFERTAS",
      "JUEGOS",
    ]);
    // Uno por uno, sin repetir y en el orden de la barra.
    const elegidos = enc({
      enlacesOcultos: ["CUENTA", "CATALOGO", "PEDIDOS", "CUENTA"],
    });
    expect(elegidos.enlacesOcultos).toEqual(["CATALOGO", "PEDIDOS", "CUENTA"]);
    expect(elegidos.enlacesDeSiempre).toBe(true);
    // Ocultos los cinco de siempre, la llave de antes queda apagada.
    expect(
      enc({
        enlacesOcultos: [
          "INICIO",
          "CATALOGO",
          "PRODUCTOS",
          "OFERTAS",
          "JUEGOS",
        ],
      }).enlacesDeSiempre,
    ).toBe(false);
    // De los sacados de la barra, los elegidos van al menú de la cuenta
    // (Mis pedidos y Mi cuenta ya están ahí siempre).
    expect(enc({}).enMenuCuenta).toEqual([]);
    expect(
      enc({ enMenuCuenta: ["PRODUCTOS", "CUENTA", "CATALOGO"] }).enMenuCuenta,
    ).toEqual(["CATALOGO", "PRODUCTOS"]);
    expect(() => enc({ enlacesOcultos: ["CARRITO"] })).toThrow(
      "Elegí los enlaces que se ven de la lista.",
    );
  });

  it("el encuadre de la foto de cada tarjeta del mosaico (las de antes, al centro)", () => {
    const tarjetas = (items: object[]) =>
      normalizarDiseno({
        secciones: [{ id: id(94), tipo: "MOSAICO", items }],
      }).secciones[0]!;
    const mosaico = tarjetas([
      { titulo: "Solar", imagen: id(95), encuadre: "ARRIBA" },
      { titulo: "Bebés", imagen: id(96) },
    ]);
    expect(
      mosaico.tipo === "MOSAICO" && mosaico.items.map((i) => i.encuadre),
    ).toEqual(["ARRIBA", "CENTRO"]);
    expect(() =>
      tarjetas([{ titulo: "X", imagen: id(97), encuadre: "COSTADO" }]),
    ).toThrow("Elegí el encuadre de el elemento 1");
  });

  it("una imagen de fondo en cualquier sección: cuenta como imagen usada", () => {
    const diseno = normalizarDiseno({
      secciones: [
        { id: id(90), tipo: "TEXTO", titulo: "Hola", fondoImagen: id(91) },
        { id: id(92), tipo: "TEXTO", titulo: "Sin fondo" },
      ],
    });
    expect(diseno.secciones[0]!.fondoImagen).toBe(id(91));
    // Las secciones de antes, sin imagen.
    expect(diseno.secciones[1]!.fondoImagen).toBeNull();
    expect(imagenesDelDiseno(diseno)).toEqual([id(91)]);
    expect(() =>
      normalizarDiseno({
        secciones: [{ id: id(93), tipo: "TEXTO", fondoImagen: "foto.jpg" }],
      }),
    ).toThrow("Volvé a subir la imagen de fondo de la sección 1");
  });

  it("los colores propios: del catálogo y en fondos, tarjetas, menú y franja (SISTEMA-140)", () => {
    const base = disenoInicial(nuevoId);
    // Los diseños de antes no tienen colores propios: los de la farmacia.
    const estiloViejo: Partial<typeof base.estilo> = { ...base.estilo };
    delete estiloViejo.colores;
    expect(
      normalizarDiseno({ ...base, estilo: estiloViejo }).estilo.colores,
    ).toBeNull();

    const colores = {
      principal: "#1D4ED8",
      degrade1: "#1e3a8a",
      degrade2: "#2563eb",
      degrade3: "#93c5fd",
      acento: "#c2410c",
    };
    const conColores = normalizarDiseno({
      ...base,
      estilo: { ...base.estilo, colores },
      encabezado: { ...base.encabezado, fondoMenu: "#FEF3C7" },
      avisos: { ...base.avisos, color: "#111827" },
      secciones: [
        { ...base.secciones[0], fondo: "#ABCDEF" },
        {
          id: nuevoId(),
          tipo: "MOSAICO",
          visible: true,
          grupos: [],
          titulo: "",
          subtitulo: "",
          fondo: "SUAVE",
          espacio: "NORMAL",
          ancho: "CONTENIDO",
          columnas: 2,
          forma: "CUADRADO",
          textoEn: "ABAJO",
          items: [
            {
              titulo: "Piel",
              imagen: null,
              color: "#7E22CE",
              destino: { tipo: "SEARCH", texto: "piel" },
            },
          ],
        },
      ],
    });
    // Se guardan en minúsculas.
    expect(conColores.estilo.colores).toEqual({
      ...colores,
      principal: "#1d4ed8",
    });
    expect(conColores.encabezado.fondoMenu).toBe("#fef3c7");
    expect(conColores.avisos.color).toBe("#111827");
    expect(conColores.secciones[0]!.fondo).toBe("#abcdef");
    const mosaico = conColores.secciones[1]!;
    expect(mosaico.tipo === "MOSAICO" && mosaico.items[0]!.color).toBe(
      "#7e22ce",
    );

    // Un color mal escrito o uno de los cinco que falta: no se guarda.
    expect(() =>
      normalizarDiseno({
        ...base,
        secciones: [{ ...base.secciones[0], fondo: "#12345" }],
      }),
    ).toThrow(BadRequestException);
    const incompletos: Partial<typeof colores> = { ...colores };
    delete incompletos.acento;
    expect(() =>
      normalizarDiseno({
        ...base,
        estilo: { ...base.estilo, colores: incompletos },
      }),
    ).toThrow("Revisá los colores del catálogo.");
  });

  it("lo guardado que ya no valida se lee como un diseño nuevo", () => {
    expect(
      leerDiseno({ secciones: "roto" }, nuevoId).secciones.map((s) => s.tipo),
    ).toEqual(["CARRUSEL", "CATALOGO"]);
  });

  it("junta las imágenes y los destinos que usa", () => {
    const diseno = normalizarDiseno({
      encabezado: {
        menu: [
          {
            texto: "Belleza",
            destacado: true,
            destino: { tipo: "CATEGORY", valores: [id(1)] },
          },
        ],
      },
      secciones: [
        {
          id: id(30),
          tipo: "MOSAICO",
          items: [{ titulo: "Bebés", imagen: id(40), color: "DEGRADE" }],
        },
        {
          id: id(31),
          tipo: "MARCAS",
          items: [
            {
              imagen: id(41),
              destino: { tipo: "LABORATORY", valores: [id(2)] },
            },
          ],
        },
      ],
    });
    expect(imagenesDelDiseno(diseno).sort()).toEqual([id(40), id(41)]);
    expect(idsPorTipo(destinosDelDiseno(diseno))).toEqual({
      LABORATORY: [id(2)],
      CATEGORY: [id(1)],
      PRODUCT: [],
    });
  });

  it("el cliente ve sólo lo visible, de su grupo y con destinos que existen", () => {
    const diseno = normalizarDiseno({
      secciones: [
        { id: id(50), tipo: "TEXTO", titulo: "Oculta", visible: false },
        { id: id(51), tipo: "TEXTO", titulo: "Mayoristas", grupos: [id(9)] },
        {
          id: id(52),
          tipo: "MOSAICO",
          items: [
            {
              titulo: "Dermo",
              destino: { tipo: "CATEGORY", valores: [id(1), id(3)] },
            },
            {
              titulo: "Ya no está",
              destino: { tipo: "CATEGORY", valores: [id(3)] },
            },
          ],
        },
        {
          id: id(53),
          tipo: "PRODUCTOS",
          origen: { tipo: "ALL_OFFERS" },
        },
        { id: id(54), tipo: "CATALOGO" },
      ],
    });
    const publico = disenoPublico(diseno, contexto({ hayOfertas: false }));
    expect(publico.secciones.map((s) => s.tipo)).toEqual([
      "MOSAICO",
      "CATALOGO",
    ]);
    expect(publico.conCatalogo).toBe(true);
    const mosaico = publico.secciones[0];
    expect(
      mosaico?.tipo === "MOSAICO" && mosaico.items.map((i) => i.destino),
    ).toEqual([
      {
        tipo: "CATEGORY",
        valor: id(1),
        valores: [id(1)],
        etiqueta: "Dermocosmética",
      },
      null,
    ]);
    // Los del grupo ven su sección.
    expect(
      disenoPublico(diseno, contexto({ grupo: id(9) })).secciones.map(
        (s) => s.titulo,
      ),
    ).toContain("Mayoristas");
  });

  it("guarda las secciones a medio armar pero el cliente no las ve", () => {
    const diseno = normalizarDiseno({
      secciones: [
        { id: id(30), tipo: "ACCESOS", items: [] },
        { id: id(31), tipo: "TEXTO", texto: "" },
        {
          id: id(32),
          tipo: "PRODUCTOS",
          origen: { tipo: "CATEGORY", valores: [] },
        },
        {
          id: id(33),
          tipo: "PRODUCTOS",
          origen: { tipo: "SEARCH", texto: "" },
        },
        { id: id(34), tipo: "IMAGEN_TEXTO" },
        { id: id(35), tipo: "TEXTO", titulo: "Quiénes somos" },
      ],
    });
    expect(diseno.secciones).toHaveLength(6);
    expect(
      disenoPublico(diseno, contexto()).secciones.map((s) => s.id),
    ).toEqual([id(35)]);
  });

  it("las páginas que la farmacia no tiene no llevan a ningún lado", () => {
    expect(
      destinoPublico({ tipo: "PAGINA", pagina: "JUEGOS" }, contexto()),
    ).toBeNull();
    expect(
      destinoPublico({ tipo: "PAGINA", pagina: "CUENTA" }, contexto()),
    ).toEqual({ tipo: "PAGINA", pagina: "CUENTA", etiqueta: "Mi cuenta" });
    expect(
      destinoPublico(
        { tipo: "ENLACE", url: "https://wa.me/54911" },
        contexto(),
      ),
    ).toMatchObject({ etiqueta: "wa.me" });
  });

  it("acepta imágenes JPEG, PNG y WebP y rechaza lo que no es imagen", () => {
    const png = Buffer.alloc(32);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
    png.writeUInt32BE(400, 16);
    png.writeUInt32BE(200, 20);
    expect(
      imagenDeDiseno(`data:image/png;base64,${png.toString("base64")}`)
        .mimeType,
    ).toBe("image/png");
    const webp = Buffer.from("RIFF0000WEBPVP8 ", "ascii");
    expect(
      imagenDeDiseno(`data:image/webp;base64,${webp.toString("base64")}`)
        .mimeType,
    ).toBe("image/webp");
    expect(() => imagenDeDiseno("data:image/gif;base64,R0lG")).toThrow(
      "JPG, PNG o WebP",
    );
    expect(() =>
      imagenDeDiseno(`data:image/png;base64,${webp.toString("base64")}`),
    ).toThrow("dañada");
    png.writeUInt32BE(5000, 16);
    expect(() =>
      imagenDeDiseno(`data:image/png;base64,${png.toString("base64")}`),
    ).toThrow("2400");
  });
});
