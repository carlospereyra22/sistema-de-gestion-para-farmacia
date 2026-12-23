import type { DisenoCatalogo, SeccionDiseno } from "@gestion/contracts";

/** Una sección sin su id (se le pone uno nuevo cada vez que se usa). */
type SinId<T> = T extends unknown ? Omit<T, "id"> : never;

/**
 * El diseño de ejemplo de "Empezar con un ejemplo" (SISTEMA-139, pedido del
 * usuario): el que armó la farmacia de prueba, tal cual. Un inicio como el de
 * las farmacias grandes, con carrusel de lado a lado, accesos, categorías en
 * mosaico de dos colores, marcas líderes que pasan solas, promos, vidrieras
 * de productos, la franja, el encabezado con buscador y la página Catálogo.
 * Sirve para cualquier farmacia: sin imágenes subidas ni ofertas, categorías
 * o productos puntuales (todo lleva a búsquedas, textos o páginas).
 */
export const DISENO_DE_EJEMPLO: Omit<DisenoCatalogo, "secciones"> & {
  secciones: SinId<SeccionDiseno>[];
} = {
  // Banners y avisos listos hasta que la empresa cargue los suyos (SISTEMA-194).
  ejemplos: { banners: true, avisos: true },
  avisos: {
    color: "MARCA",
    tamano: "NORMAL",
    visible: true,
    velocidad: "NORMAL",
  },
  estilo: {
    fondo: "BLANCO",
    titulos: "GUIONES",
    esquinas: "SUAVES",
    margenes: "NORMALES",
    colores: null,
    tarjetas: "SOMBRA",
    tipografia: "INTER",
    anchoContenido: "ANCHO",
    alineacionTitulos: "CENTRO",
    tipografiaTitulos: "INTER",
  },
  version: 1,
  secciones: [
    {
      alto: "MEDIO",
      tipo: "CARRUSEL",
      ancho: "COMPLETO",
      fondo: "NINGUNO",
      grupos: [],
      titulo: "",
      espacio: "COMPACTO",
      visible: true,
      subtitulo: "",
    },
    {
      tipo: "ACCESOS",
      ancho: "CONTENIDO",
      fondo: "NINGUNO",
      items: [
        {
          icono: "envio",
          texto: "A domicilio",
          titulo: "Envíos",
          destino: {
            tipo: "TEXTO",
            texto:
              "Contanos tu dirección al hacer el pedido y te avisamos cuándo llega.",
            titulo: "Envíos a domicilio",
          },
        },
        {
          icono: "ubicacion",
          texto: "En el local",
          titulo: "Retiro",
          destino: {
            tipo: "TEXTO",
            texto:
              "Hacé tu pedido y retiralo cuando te avisemos que está listo.",
            titulo: "Retiro en el local",
          },
        },
        {
          icono: "tarjeta",
          texto: "De pago",
          titulo: "Métodos",
          destino: {
            tipo: "TEXTO",
            texto: "Aceptamos efectivo, transferencia y tarjetas.",
            titulo: "Métodos de pago",
          },
        },
        {
          icono: "pregunta",
          texto: "Frecuentes",
          titulo: "Preguntas",
          destino: {
            tipo: "TEXTO",
            texto: "¿Tenés dudas? Escribinos por el chat y te respondemos.",
            titulo: "Preguntas frecuentes",
          },
        },
        {
          icono: "tienda",
          texto: "Empresa",
          titulo: "Nuestra",
          destino: {
            tipo: "TEXTO",
            texto: "Contá acá la dirección, los teléfonos y el horario.",
            titulo: "Nuestro local",
          },
        },
      ],
      estilo: "TARJETA",
      grupos: [],
      titulo: "",
      espacio: "COMPACTO",
      visible: true,
      subtitulo: "",
    },
    {
      tipo: "MOSAICO",
      ancho: "CONTENIDO",
      fondo: "NINGUNO",
      forma: "CUADRADO",
      items: [
        {
          color: "ACENTO",
          imagen: null,
          titulo: "Dermocosmética",
          destino: {
            tipo: "SEARCH",
            texto: "dermocosmetica",
          },
        },
        {
          color: "MARCA",
          imagen: null,
          titulo: "Bebés y maternidad",
          destino: {
            tipo: "SEARCH",
            texto: "bebe",
          },
        },
        {
          color: "ACENTO",
          imagen: null,
          titulo: "Electro",
          destino: {
            tipo: "SEARCH",
            texto: "tensiometro",
          },
        },
        {
          color: "MARCA",
          imagen: null,
          titulo: "Deportes y fitness",
          destino: {
            tipo: "SEARCH",
            texto: "proteina",
          },
        },
        {
          color: "ACENTO",
          imagen: null,
          titulo: "Perfumes y fragancias",
          destino: {
            tipo: "SEARCH",
            texto: "perfume",
          },
        },
        {
          color: "MARCA",
          imagen: null,
          titulo: "Maquillaje",
          destino: {
            tipo: "SEARCH",
            texto: "maquillaje",
          },
        },
        {
          color: "ACENTO",
          imagen: null,
          titulo: "Cuidado de la salud",
          destino: {
            tipo: "SEARCH",
            texto: "salud",
          },
        },
        {
          color: "MARCA",
          imagen: null,
          titulo: "Cuidado personal",
          destino: {
            tipo: "SEARCH",
            texto: "cuidado personal",
          },
        },
        {
          color: "ACENTO",
          imagen: null,
          titulo: "Cuidado del adulto",
          destino: {
            tipo: "SEARCH",
            texto: "adulto",
          },
        },
        {
          color: "MARCA",
          imagen: null,
          titulo: "Insumos médicos",
          destino: {
            tipo: "SEARCH",
            texto: "insumos",
          },
        },
      ],
      grupos: [],
      titulo: "Categorías",
      espacio: "NORMAL",
      textoEn: "ARRIBA",
      visible: true,
      columnas: 5,
      subtitulo: "",
    },
    {
      modo: "CARRUSEL",
      tipo: "MARCAS",
      ancho: "CONTENIDO",
      fondo: "NINGUNO",
      items: [
        {
          imagen: null,
          nombre: "La Roche-Posay",
          destino: {
            tipo: "SEARCH",
            texto: "La Roche-Posay",
          },
        },
        {
          imagen: null,
          nombre: "Vichy",
          destino: {
            tipo: "SEARCH",
            texto: "Vichy",
          },
        },
        {
          imagen: null,
          nombre: "Eucerin",
          destino: {
            tipo: "SEARCH",
            texto: "Eucerin",
          },
        },
        {
          imagen: null,
          nombre: "ISDIN",
          destino: {
            tipo: "SEARCH",
            texto: "ISDIN",
          },
        },
        {
          imagen: null,
          nombre: "Dermaglós",
          destino: {
            tipo: "SEARCH",
            texto: "Dermaglós",
          },
        },
        {
          imagen: null,
          nombre: "Cetaphil",
          destino: {
            tipo: "SEARCH",
            texto: "Cetaphil",
          },
        },
        {
          imagen: null,
          nombre: "Nivea",
          destino: {
            tipo: "SEARCH",
            texto: "Nivea",
          },
        },
        {
          imagen: null,
          nombre: "Bagovit",
          destino: {
            tipo: "SEARCH",
            texto: "Bagovit",
          },
        },
      ],
      grupos: [],
      titulo: "Marcas líderes",
      espacio: "NORMAL",
      visible: true,
      pasaSola: "LENTO",
      subtitulo: "",
    },
    {
      tipo: "MOSAICO",
      ancho: "CONTENIDO",
      fondo: "NINGUNO",
      forma: "APAISADO",
      items: [
        {
          color: "DEGRADE",
          imagen: null,
          titulo: "Protección solar",
          destino: {
            tipo: "SEARCH",
            texto: "solar",
          },
        },
        {
          color: "ACENTO",
          imagen: null,
          titulo: "Cuidado del cabello",
          destino: {
            tipo: "SEARCH",
            texto: "shampoo",
          },
        },
        {
          color: "ACENTO",
          imagen: null,
          titulo: "Desodorantes",
          destino: {
            tipo: "SEARCH",
            texto: "desodorante",
          },
        },
        {
          color: "DEGRADE",
          imagen: null,
          titulo: "Cuidado facial",
          destino: {
            tipo: "SEARCH",
            texto: "crema facial",
          },
        },
      ],
      grupos: [],
      titulo: "",
      espacio: "NORMAL",
      textoEn: "CENTRO",
      visible: true,
      columnas: 2,
      subtitulo: "",
    },
    {
      modo: "CARRUSEL",
      tipo: "PRODUCTOS",
      ancho: "CONTENIDO",
      fondo: "NINGUNO",
      grupos: [],
      origen: {
        tipo: "SEARCH",
        texto: "dermocosmetica",
      },
      titulo: "Nuestros elegidos de dermocosmética",
      espacio: "NORMAL",
      visible: true,
      cantidad: 12,
      pasaSola: "NO",
      verTodos: true,
      subtitulo: "",
    },
    {
      tipo: "MOSAICO",
      ancho: "CONTENIDO",
      fondo: "NINGUNO",
      forma: "CUADRADO",
      items: [
        {
          color: "MARCA",
          imagen: null,
          titulo: "Pagá como quieras",
          destino: {
            tipo: "TEXTO",
            texto: "Aceptamos efectivo, transferencia y tarjetas.",
            titulo: "Medios de pago",
          },
        },
        {
          color: "OSCURO",
          imagen: null,
          titulo: "Pedí por el chat",
          destino: {
            tipo: "TEXTO",
            texto:
              "Escribinos por el chat del catálogo y te armamos el pedido.",
            titulo: "Pedí por el chat",
          },
        },
        {
          color: "MARCA",
          imagen: null,
          titulo: "Seguí tu pedido",
          destino: {
            tipo: "PAGINA",
            pagina: "PEDIDOS",
          },
        },
      ],
      grupos: [],
      titulo: "",
      espacio: "NORMAL",
      textoEn: "CENTRO",
      visible: true,
      columnas: 3,
      subtitulo: "",
    },
    {
      modo: "CARRUSEL",
      tipo: "PRODUCTOS",
      ancho: "CONTENIDO",
      fondo: "NINGUNO",
      grupos: [],
      origen: {
        tipo: "SEARCH",
        texto: "bebe",
      },
      titulo: "Los imprescindibles para tu bebé",
      espacio: "NORMAL",
      visible: true,
      cantidad: 12,
      pasaSola: "NO",
      verTodos: true,
      subtitulo: "",
    },
    {
      modo: "CARRUSEL",
      tipo: "PRODUCTOS",
      ancho: "CONTENIDO",
      fondo: "NINGUNO",
      grupos: [],
      origen: {
        tipo: "ALL_OFFERS",
      },
      titulo: "Ofertas de la semana",
      espacio: "NORMAL",
      visible: true,
      cantidad: 12,
      pasaSola: "NO",
      verTodos: true,
      subtitulo: "",
    },
  ],
  encabezado: {
    menu: [
      {
        texto: "Ofertas",
        destino: {
          tipo: "PAGINA",
          pagina: "OFERTAS",
        },
        destacado: true,
        icono: "porcentaje",
        imagenIcono: null,
      },
      {
        texto: "Dermocosmética",
        destino: {
          tipo: "SEARCH",
          texto: "dermocosmetica",
        },
        destacado: false,
        icono: "brillo",
        imagenIcono: null,
      },
      {
        texto: "Bebés",
        destino: {
          tipo: "SEARCH",
          texto: "bebe",
        },
        destacado: false,
        icono: "bebe",
        imagenIcono: null,
      },
    ],
    fondoMenu: "SUAVE",
    disposicion: "BUSCADOR",
    mostrarNombre: true,
    alineacionMenu: "DERECHA",
    lugarMenu: "BARRA",
    enlacesDeSiempre: true,
    // Ofertas ya está en el menú del diseño, destacado.
    enlacesOcultos: ["OFERTAS"],
  },
  paginaCatalogo: {
    titulo: "",
    filtros: true,
    carrusel: true,
    tarjetas: "NORMALES",
    subtitulo: "",
    destacadas: false,
    altoCarrusel: "MEDIO",
    textoBuscador: "",
  },
};
