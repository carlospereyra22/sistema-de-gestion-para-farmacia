import type { DisenoCatalogo, SeccionDiseno } from "@gestion/contracts";

/** Una sección sin su id (se le pone uno nuevo cada vez que se usa). */
type SinId<T> = T extends unknown ? Omit<T, "id"> : never;

/**
 * El diseño "Moderno" (antes "Bienestar", SISTEMA-140), el tercero de los diseños de partida:
 * un inicio editorial, de títulos con serifa (Playfair) y texto redondo
 * (Nunito), esquinas redondeadas y la barra del menú con el color de la
 * farmacia (así lo dejó el usuario). Empieza con el carrusel de lado a lado,
 * una bienvenida sobre el degradé de la farmacia,
 * accesos en círculo, "comprá por necesidad", las ofertas sobre fondo suave,
 * rutinas en tarjetas apaisadas, una vidriera en grilla, marcas que pasan
 * solas y un cierre que invita al chat. Como el ejemplo, sirve para cualquier
 * farmacia: sin imágenes subidas ni ofertas, categorías o productos puntuales.
 */
export const DISENO_BIENESTAR: Omit<DisenoCatalogo, "secciones"> & {
  secciones: SinId<SeccionDiseno>[];
} = {
  version: 1,
  // Banners y avisos listos hasta que la empresa cargue los suyos (SISTEMA-194).
  ejemplos: { banners: true, avisos: true },
  avisos: {
    visible: true,
    color: "OSCURO",
    velocidad: "LENTA",
    tamano: "CHICO",
  },
  estilo: {
    esquinas: "REDONDEADAS",
    tipografia: "NUNITO",
    tipografiaTitulos: "PLAYFAIR",
    fondo: "BLANCO",
    tarjetas: "BORDE",
    titulos: "SUBRAYADO",
    alineacionTitulos: "IZQUIERDA",
    anchoContenido: "ANCHO",
    margenes: "NORMALES",
    colores: null,
  },
  encabezado: {
    disposicion: "BUSCADOR",
    mostrarNombre: true,
    menu: [
      {
        texto: "Ofertas",
        destino: { tipo: "PAGINA", pagina: "OFERTAS" },
        destacado: true,
        icono: "porcentaje",
        imagenIcono: null,
      },
      {
        texto: "Cuidado de la piel",
        destino: { tipo: "SEARCH", texto: "dermocosmetica" },
        destacado: false,
        icono: "brillo",
        imagenIcono: null,
      },
      {
        texto: "Mamá y bebé",
        destino: { tipo: "SEARCH", texto: "bebe" },
        destacado: false,
        icono: "bebe",
        imagenIcono: null,
      },
      {
        texto: "Vitaminas",
        destino: { tipo: "SEARCH", texto: "vitamina" },
        destacado: false,
        icono: "hoja",
        imagenIcono: null,
      },
    ],
    fondoMenu: "MARCA",
    alineacionMenu: "CENTRO",
    lugarMenu: "BARRA",
    enlacesDeSiempre: true,
    // Ofertas ya está en el menú del diseño, destacado.
    enlacesOcultos: ["OFERTAS"],
  },
  secciones: [
    {
      tipo: "CARRUSEL",
      alto: "MEDIO",
      visible: true,
      grupos: [],
      titulo: "",
      subtitulo: "",
      fondo: "NINGUNO",
      espacio: "NORMAL",
      ancho: "COMPLETO",
    },
    {
      tipo: "IMAGEN_TEXTO",
      imagen: null,
      lado: "IZQUIERDA",
      texto:
        "Pedí desde tu casa lo que usás todos los días y retiralo en la farmacia o recibilo en tu puerta. Si tenés una duda, te asesoramos por el chat.",
      boton: {
        texto: "Ver las ofertas",
        destino: { tipo: "PAGINA", pagina: "OFERTAS" },
      },
      visible: true,
      grupos: [],
      titulo: "Tu farmacia de confianza, ahora también online",
      subtitulo: "",
      fondo: "DEGRADE",
      espacio: "AMPLIO",
      ancho: "COMPLETO",
    },
    {
      tipo: "ACCESOS",
      estilo: "CIRCULO",
      items: [
        {
          icono: "camion",
          titulo: "Envíos",
          texto: "A tu casa",
          destino: {
            tipo: "TEXTO",
            titulo: "Envíos a domicilio",
            texto:
              "Contanos tu dirección al hacer el pedido y te avisamos cuándo llega.",
          },
        },
        {
          icono: "tienda",
          titulo: "Retiro",
          texto: "En la farmacia",
          destino: {
            tipo: "TEXTO",
            titulo: "Retiro en la farmacia",
            texto:
              "Hacé tu pedido y retiralo cuando te avisemos que está listo.",
          },
        },
        {
          icono: "receta",
          titulo: "Recetas",
          texto: "Mandanos la tuya",
          destino: {
            tipo: "TEXTO",
            titulo: "Pedidos con receta",
            texto:
              "Mandanos una foto de tu receta por el chat y te preparamos el pedido.",
          },
        },
        {
          icono: "billetera",
          titulo: "Pagos",
          texto: "Como quieras",
          destino: {
            tipo: "TEXTO",
            titulo: "Medios de pago",
            texto: "Aceptamos efectivo, transferencia y tarjetas.",
          },
        },
        {
          icono: "reloj",
          titulo: "Horarios",
          texto: "Y dirección",
          destino: {
            tipo: "TEXTO",
            titulo: "Nuestra farmacia",
            texto: "Contá acá la dirección, los teléfonos y el horario.",
          },
        },
      ],
      visible: true,
      grupos: [],
      titulo: "",
      subtitulo: "",
      fondo: "NINGUNO",
      espacio: "NORMAL",
      ancho: "CONTENIDO",
    },
    {
      tipo: "MOSAICO",
      columnas: 4,
      forma: "APAISADO",
      textoEn: "ABAJO",
      items: [
        {
          titulo: "Dolor y fiebre",
          imagen: null,
          color: "MARCA_CLARO",
          destino: { tipo: "SEARCH", texto: "ibuprofeno" },
        },
        {
          titulo: "Cuidado de la piel",
          imagen: null,
          color: "ACENTO_CLARO",
          destino: { tipo: "SEARCH", texto: "dermocosmetica" },
        },
        {
          titulo: "Mamá y bebé",
          imagen: null,
          color: "MARCA_CLARO",
          destino: { tipo: "SEARCH", texto: "bebe" },
        },
        {
          titulo: "Vitaminas y defensas",
          imagen: null,
          color: "ACENTO_CLARO",
          destino: { tipo: "SEARCH", texto: "vitamina" },
        },
      ],
      visible: true,
      grupos: [],
      titulo: "Comprá por necesidad",
      subtitulo: "Encontrá rápido lo que estás buscando",
      fondo: "NINGUNO",
      espacio: "NORMAL",
      ancho: "CONTENIDO",
    },
    {
      tipo: "PRODUCTOS",
      origen: { tipo: "ALL_OFFERS" },
      cantidad: 16,
      modo: "CARRUSEL",
      pasaSola: "LENTO",
      verTodos: true,
      visible: true,
      grupos: [],
      titulo: "Ofertas de la semana",
      subtitulo: "Precios especiales por tiempo limitado",
      fondo: "SUAVE",
      espacio: "AMPLIO",
      ancho: "COMPLETO",
    },
    {
      tipo: "MOSAICO",
      columnas: 3,
      forma: "APAISADO",
      textoEn: "CENTRO",
      items: [
        {
          titulo: "Protección solar",
          imagen: null,
          color: "DEGRADE",
          destino: { tipo: "SEARCH", texto: "solar" },
        },
        {
          titulo: "Rutina de noche",
          imagen: null,
          color: "OSCURO",
          destino: { tipo: "SEARCH", texto: "crema de noche" },
        },
        {
          titulo: "Higiene diaria",
          imagen: null,
          color: "ACENTO",
          destino: { tipo: "SEARCH", texto: "higiene" },
        },
      ],
      visible: true,
      grupos: [],
      titulo: "Armá tu rutina",
      subtitulo: "",
      fondo: "NINGUNO",
      espacio: "NORMAL",
      ancho: "CONTENIDO",
    },
    {
      tipo: "PRODUCTOS",
      origen: { tipo: "SEARCH", texto: "vitamina" },
      cantidad: 12,
      modo: "GRILLA",
      pasaSola: "NO",
      verTodos: true,
      visible: true,
      grupos: [],
      titulo: "Bienestar todos los días",
      subtitulo: "",
      fondo: "NINGUNO",
      espacio: "NORMAL",
      ancho: "CONTENIDO",
    },
    {
      tipo: "MARCAS",
      modo: "CARRUSEL",
      pasaSola: "NORMAL",
      items: [
        "La Roche-Posay",
        "Vichy",
        "Eucerin",
        "ISDIN",
        "Dermaglós",
        "Cetaphil",
        "Nivea",
        "Bagovit",
      ].map((nombre) => ({
        nombre,
        imagen: null,
        destino: { tipo: "SEARCH" as const, texto: nombre },
      })),
      visible: true,
      grupos: [],
      titulo: "Las marcas que elegís",
      subtitulo: "",
      fondo: "BLANCO",
      espacio: "NORMAL",
      ancho: "CONTENIDO",
    },
    {
      tipo: "TEXTO",
      texto:
        "Escribinos por el chat del catálogo: te respondemos, te asesoramos y te armamos el pedido.",
      alineacion: "IZQUIERDA",
      visible: true,
      grupos: [],
      titulo: "¿Tenés una duda?",
      subtitulo: "",
      fondo: "OSCURO",
      espacio: "AMPLIO",
      ancho: "COMPLETO",
    },
  ],
  paginaCatalogo: {
    carrusel: false,
    filtros: true,
    destacadas: true,
    altoCarrusel: "MEDIO",
    titulo: "Todos los productos",
    subtitulo: "",
    textoBuscador: "¿Qué estás buscando hoy?",
    tarjetas: "NORMALES",
  },
};
