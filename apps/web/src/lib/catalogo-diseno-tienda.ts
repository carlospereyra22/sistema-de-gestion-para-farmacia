import type {
  DestinoDiseno,
  DisenoCatalogo,
  SeccionDiseno,
} from "@gestion/contracts";

/** Una sección sin su id (se le pone uno nuevo cada vez que se usa). */
type SinId<T> = T extends unknown ? Omit<T, "id"> : never;

const buscar = (texto: string): DestinoDiseno => ({ tipo: "SEARCH", texto });
const OFERTAS: DestinoDiseno = { tipo: "PAGINA", pagina: "OFERTAS" };
const ventana = (titulo: string, texto: string): DestinoDiseno => ({
  tipo: "TEXTO",
  titulo,
  texto,
});

const ENVIOS = ventana(
  "Envíos a domicilio",
  "Contanos tu dirección al hacer el pedido y te avisamos cuándo llega.",
);
const RETIRO = ventana(
  "Retiro en el local",
  "Hacé tu pedido y retiralo cuando te avisemos que está listo.",
);
const PAGOS = ventana(
  "Medios de pago",
  "Al hacer el pedido vas a ver las formas de pago disponibles y elegís la que prefieras.",
);
const PREGUNTAS = ventana(
  "Preguntas frecuentes",
  "¿Tenés dudas? Escribinos por el chat y te respondemos.",
);
const NOSOTROS = ventana(
  "Quiénes somos",
  "Contá acá la historia de tu negocio, dónde están y en qué horario atienden.",
);

const base = {
  visible: true,
  subtitulo: "",
  fondo: "NINGUNO",
  espacio: "NORMAL",
  ancho: "CONTENIDO",
} as const;

/**
 * El diseño "Tienda" (SISTEMA-189), el cuarto de los diseños de partida: una
 * tienda online completa, como las de las cadenas grandes. Barra fina arriba
 * con las redes, logo grande, buscador con botón, pestaña de categorías, dos
 * promos pegadas, las formas de pago en tarjetas, ofertas con un banner al
 * costado, tarjetas de producto centradas con la cantidad y "Comprar", y un pie
 * con novedades, enlaces, contacto y el botón de arrepentimiento.
 *
 * Como los otros, sirve para cualquier negocio: sin imágenes subidas y sin
 * prometer nada que haya que cumplir (cuotas, descuentos o envío gratis): eso
 * lo escribe cada uno.
 */
export const DISENO_TIENDA: Omit<DisenoCatalogo, "secciones"> & {
  secciones: SinId<SeccionDiseno>[];
} = {
  version: 1,
  // Banners y avisos listos hasta que la empresa cargue los suyos (SISTEMA-194).
  ejemplos: { banners: true, avisos: true },
  avisos: {
    visible: false,
    color: "OSCURO",
    velocidad: "NORMAL",
    tamano: "NORMAL",
    // Al prenderla, los avisos pasan en la barra de arriba: una sola cinta.
    posicion: "ARRIBA",
  },
  estilo: {
    esquinas: "SUAVES",
    tipografia: "MONTSERRAT",
    tipografiaTitulos: "MONTSERRAT",
    fondo: "BLANCO",
    tarjetas: "PLANA",
    titulos: "SIMPLE",
    alineacionTitulos: "IZQUIERDA",
    anchoContenido: "ANCHO",
    margenes: "NORMALES",
    colores: null,
    tarjeta: {
      alineacion: "CENTRO",
      comprar: "CANTIDAD",
      textoBoton: "Comprar",
      descuento: "SOLIDO",
      cuotas: 0,
      textoCuotas: "",
      colorCuotas: "SUAVE",
      sinImpuestos: true,
    },
  },
  barraSuperior: {
    visible: true,
    color: "#6b7280",
    texto: "Retirá tu pedido en el local",
    promo: "Mirá las ofertas de la semana",
    destino: OFERTAS,
    redes: true,
    // Con sus opciones (velocidad, separación, letra) a la vista en todos los
    // rubros (SISTEMA-201).
    movimiento: "NORMAL",
    separacion: "EXTRA",
  },
  encabezado: {
    disposicion: "BUSCADOR",
    mostrarNombre: false,
    tamanoLogo: "GRANDE",
    buscador: "BOTON",
    textoBuscador: "Buscar productos, marcas…",
    categorias: { visible: true, texto: "Categorías" },
    mayusculas: true,
    anchoCompleto: true,
    iconosPlenos: true,
    menu: [
      { texto: "Ofertas", destino: OFERTAS },
      { texto: "Medicamentos", destino: buscar("comprimidos") },
      { texto: "Dermocosmética", destino: buscar("dermocosmetica") },
      { texto: "Perfumería", destino: buscar("perfume") },
      { texto: "Mamá y bebé", destino: buscar("bebe") },
      {
        texto: "Nosotros",
        destino: null,
        hijos: [
          { texto: "Quiénes somos", destino: NOSOTROS },
          { texto: "Envíos", destino: ENVIOS },
          { texto: "Preguntas frecuentes", destino: PREGUNTAS },
        ],
      },
    ].map((enlace) => ({
      ...enlace,
      destacado: false,
      icono: null,
      imagenIcono: null,
    })),
    fondoMenu: "MARCA",
    alineacionMenu: "IZQUIERDA",
    lugarMenu: "BARRA",
    enlacesDeSiempre: false,
    enlacesOcultos: [
      "INICIO",
      "CATALOGO",
      "PRODUCTOS",
      "OFERTAS",
      "JUEGOS",
      "PEDIDOS",
      "CUENTA",
    ],
    enMenuCuenta: ["CATALOGO", "PRODUCTOS", "JUEGOS"],
  },
  secciones: [
    {
      ...base,
      tipo: "CARRUSEL",
      grupos: [],
      titulo: "",
      alto: "MEDIO",
      espacio: "COMPACTO",
      ancho: "COMPLETO",
    },
    {
      ...base,
      tipo: "ACCESOS",
      grupos: [],
      titulo: "",
      estilo: "SIMPLE",
      macizos: true,
      espacio: "COMPACTO",
      items: [
        {
          icono: "tienda",
          titulo: "RETIRO EN EL LOCAL",
          texto: "",
          destino: RETIRO,
        },
        {
          icono: "receta",
          titulo: "RECETAS",
          texto: "",
          destino: ventana(
            "Recetas",
            "Los medicamentos bajo receta se piden igual que los demás. Traé la receta cuando pases a retirarlos.",
          ),
        },
        {
          icono: "etiqueta",
          titulo: "OFERTAS",
          texto: "",
          destino: OFERTAS,
        },
        {
          icono: "tarjeta",
          titulo: "MEDIOS DE PAGO",
          texto: "",
          destino: PAGOS,
        },
        {
          icono: "envio",
          titulo: "FORMAS DE ENVÍO",
          texto: "",
          destino: ENVIOS,
        },
      ],
    },
    {
      ...base,
      tipo: "BANNERS",
      grupos: [],
      titulo: "",
      columnas: 2,
      proporcion: "FRANJA",
      modo: "GRILLA",
      separacion: "PEGADOS",
      espacio: "COMPACTO",
      boton: { texto: "Ver más", destino: OFERTAS },
      items: [
        {
          imagen: "",
          titulo: "Ofertas de la semana",
          detalle: "Precios especiales en productos elegidos",
          color: "MARCA",
          destino: OFERTAS,
        },
        {
          imagen: "",
          titulo: "Pedí desde tu casa",
          detalle: "Retiralo o recibilo en tu puerta",
          color: "ACENTO",
          destino: ENVIOS,
        },
      ],
    },
    {
      ...base,
      tipo: "BANNERS",
      grupos: [],
      titulo: "",
      columnas: 5,
      proporcion: "TARJETA",
      modo: "CARRUSEL",
      pasaSola: "NO",
      // En el celular no entran todos: pasan solos (SISTEMA-201).
      pasaSolaCelular: "NORMAL",
      borde: true,
      espacio: "COMPACTO",
      items: [
        { titulo: "Efectivo", detalle: "En el local" },
        { titulo: "Transferencia", detalle: "Desde tu banco o billetera" },
        { titulo: "Débito", detalle: "Todas las tarjetas" },
        { titulo: "Crédito", detalle: "Todas las tarjetas" },
        { titulo: "Código QR", detalle: "Con tu billetera virtual" },
      ].map((pago) => ({
        ...pago,
        imagen: "",
        color: "BLANCO" as const,
        destino: PAGOS,
      })),
    },
    {
      ...base,
      tipo: "PRODUCTOS",
      grupos: [],
      titulo: "Ofertas de la semana",
      origen: { tipo: "ALL_OFFERS" },
      cantidad: 12,
      modo: "CARRUSEL",
      pasaSola: "NO",
      verTodos: true,
      puntos: true,
      banner: {
        imagen: null,
        titulo: "Aprovechá las ofertas",
        destino: OFERTAS,
        lado: "IZQUIERDA",
      },
    },
    {
      ...base,
      tipo: "PRODUCTOS",
      grupos: [],
      titulo: "Cuidado solar",
      origen: { tipo: "SEARCH", texto: "solar" },
      cantidad: 12,
      modo: "CARRUSEL",
      pasaSola: "NO",
      verTodos: true,
      puntos: true,
    },
    {
      ...base,
      tipo: "MARCAS",
      grupos: [],
      titulo: "",
      modo: "CARRUSEL",
      pasaSola: "NO",
      borde: false,
      espacio: "COMPACTO",
      items: [
        "Bagó",
        "Bayer",
        "Dermaglós",
        "Eucerin",
        "Isdin",
        "La Roche-Posay",
        "Nivea",
        "Vichy",
      ].map((nombre) => ({ nombre, imagen: null, destino: buscar(nombre) })),
    },
    {
      ...base,
      tipo: "MOSAICO",
      grupos: [],
      titulo: "",
      columnas: 4,
      forma: "PANORAMICO",
      textoEn: "BANDA",
      espacio: "COMPACTO",
      items: [
        {
          titulo: "DERMOCOSMÉTICA",
          color: "#dc9ac4",
          destino: buscar("dermocosmetica"),
        },
        {
          titulo: "CUIDADO DE LA PIEL",
          color: "#a9cdb8",
          destino: buscar("crema"),
        },
        {
          titulo: "CUIDADO PERSONAL",
          color: "#f4b0a8",
          destino: buscar("shampoo"),
        },
        {
          titulo: "MAMÁ Y BEBÉ",
          color: "#7fbfcc",
          destino: buscar("bebe"),
        },
      ].map((tarjeta) => ({
        ...tarjeta,
        imagen: null,
        color: tarjeta.color as `#${string}`,
      })),
    },
    {
      ...base,
      tipo: "MOSAICO",
      grupos: [],
      titulo: "",
      columnas: 4,
      forma: "BOTON",
      textoEn: "CENTRO",
      espacio: "COMPACTO",
      items: [
        { titulo: "SOLARES", color: "#f2a65e", destino: buscar("solar") },
        { titulo: "MAQUILLAJE", color: "#ee7f86", destino: buscar("labial") },
        { titulo: "FRAGANCIAS", color: "#97aede", destino: buscar("perfume") },
        { titulo: "NUTRICIÓN", color: "#f5c98a", destino: buscar("vitamina") },
      ].map((tarjeta) => ({
        ...tarjeta,
        imagen: null,
        color: tarjeta.color as `#${string}`,
      })),
    },
  ],
  paginaCatalogo: {
    carrusel: false,
    filtros: true,
    destacadas: false,
    altoCarrusel: "MEDIO",
    titulo: "",
    subtitulo: "",
    textoBuscador: "",
    tarjetas: "NORMALES",
  },
  pie: {
    visible: true,
    color: "OSCURO",
    novedades: {
      visible: true,
      texto: "Dejanos tu mail y enterate de nuestras novedades y beneficios",
      color: "#6b7280",
    },
    redes: true,
    columnas: [
      {
        titulo: "Institucional",
        enlaces: [
          { texto: "Quiénes somos", destino: NOSOTROS },
          { texto: "Preguntas frecuentes", destino: PREGUNTAS },
        ],
      },
      {
        titulo: "Tienda online",
        enlaces: [
          { texto: "Ofertas", destino: OFERTAS },
          {
            texto: "Todos los productos",
            destino: { tipo: "PAGINA", pagina: "CATALOGO" },
          },
          {
            texto: "Mi cuenta",
            destino: { tipo: "PAGINA", pagina: "CUENTA" },
          },
          {
            texto: "Mis pedidos",
            destino: { tipo: "PAGINA", pagina: "PEDIDOS" },
          },
          { texto: "Formas de envío", destino: ENVIOS },
          { texto: "Medios de pago", destino: PAGOS },
        ],
      },
    ],
    contacto: {
      visible: true,
      titulo: "Contactanos",
      nombre: "",
      mail: "",
      horario: "",
    },
    logos: [],
    arrepentimiento: true,
    legal: "",
  },
  botonSubir: true,
};
