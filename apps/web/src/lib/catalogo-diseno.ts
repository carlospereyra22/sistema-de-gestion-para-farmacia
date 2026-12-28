import { DISENO_BASICO } from "./catalogo-diseno-basico";
import { disenoDelRubro, type DisenoArmado } from "./catalogo-diseno-rubro";
import { DISENO_BIENESTAR } from "./catalogo-diseno-bienestar";
import { DISENO_DE_EJEMPLO } from "./catalogo-diseno-ejemplo";
import { DISENO_TIENDA } from "./catalogo-diseno-tienda";
import type {
  BaseDisenoCatalogo,
  ColorDiseno,
  ColorPropioDiseno,
  DestinoDiseno,
  DisenoCatalogo,
  EjemplosDiseno,
  EncabezadoDiseno,
  EncuadreDiseno,
  EnlaceFijoDiseno,
  FondoMenuDiseno,
  FondoSeccionDiseno,
  BarraSuperiorDiseno,
  EnlaceDiseno,
  IconoDiseno,
  PaginaDiseno,
  PieDiseno,
  RedesDiseno,
  Rubro,
  SeccionDiseno,
  TarjetaProductoDiseno,
  VentanaEntradaDiseno,
  TipografiaDiseno,
  TipoSeccionDiseno,
} from "@gestion/contracts";
import {
  ENLACES_DE_SIEMPRE_DISENO,
  ENLACES_FIJOS_DISENO,
} from "@gestion/contracts";

/**
 * Editor del diseño propio del catálogo (SISTEMA-139, "Opciones avanzadas"):
 * lógica de la pantalla. La API valida todo de nuevo.
 */

export const TIPOS_DE_SECCION: {
  tipo: TipoSeccionDiseno;
  nombre: string;
  descripcion: string;
}[] = [
  {
    tipo: "CARRUSEL",
    nombre: "Carrusel de banners",
    descripcion: "Los banners de la Vitrina, pasando solos.",
  },
  {
    tipo: "ACCESOS",
    nombre: "Accesos rápidos",
    descripcion: "Íconos con texto: envíos, retiro, medios de pago…",
  },
  {
    tipo: "MOSAICO",
    nombre: "Mosaico de categorías",
    descripcion: "Tarjetas con imagen o color que llevan a productos.",
  },
  {
    tipo: "BANNERS",
    nombre: "Grilla de banners",
    descripcion: "Imágenes de promociones, de a 1 a 6 por fila.",
  },
  {
    tipo: "PRODUCTOS",
    nombre: "Productos",
    descripcion: "Ofertas, una categoría, un laboratorio o una búsqueda.",
  },
  {
    tipo: "MARCAS",
    nombre: "Marcas",
    descripcion: "Logos de laboratorios o marcas en fila o grilla.",
  },
  {
    tipo: "IMAGEN_TEXTO",
    nombre: "Imagen y texto",
    descripcion: "Una foto con un texto y un botón al lado.",
  },
  {
    tipo: "TEXTO",
    nombre: "Texto",
    descripcion: "Un título y unos párrafos.",
  },
  {
    tipo: "CATALOGO",
    nombre: "Catálogo completo",
    descripcion: "La grilla con buscador y filtros (una sola vez).",
  },
  {
    tipo: "ESPACIO",
    nombre: "Espacio",
    descripcion: "Aire entre secciones, con o sin línea.",
  },
];

export const NOMBRE_DE_SECCION = Object.fromEntries(
  TIPOS_DE_SECCION.map((t) => [t.tipo, t.nombre]),
) as Record<TipoSeccionDiseno, string>;

const BASE = {
  visible: true,
  grupos: [] as string[],
  titulo: "",
  subtitulo: "",
  fondo: "NINGUNO" as FondoSeccionDiseno,
  fondoImagen: null as string | null,
  espacio: "NORMAL" as const,
  ancho: "CONTENIDO" as const,
};

/** Una sección nueva de ese tipo, lista para completar. */
export function nuevaSeccion(
  tipo: TipoSeccionDiseno,
  id: string,
): SeccionDiseno {
  const base = { ...BASE, id };
  switch (tipo) {
    case "CARRUSEL":
      return { ...base, tipo, alto: "MEDIO" };
    case "ACCESOS":
      return {
        ...base,
        tipo,
        estilo: "TARJETA",
        items: [
          { icono: "envio", titulo: "Envíos", texto: "", destino: null },
          {
            icono: "tienda",
            titulo: "Retiro en el local",
            texto: "",
            destino: null,
          },
          {
            icono: "tarjeta",
            titulo: "Medios de pago",
            texto: "",
            destino: null,
          },
        ],
      };
    case "MOSAICO":
      return {
        ...base,
        tipo,
        titulo: "Categorías",
        columnas: 4,
        forma: "CUADRADO",
        textoEn: "ABAJO",
        items: [],
      };
    case "MARCAS":
      return {
        ...base,
        tipo,
        titulo: "Marcas",
        modo: "CARRUSEL",
        pasaSola: "NO",
        items: [],
      };
    case "BANNERS":
      return { ...base, tipo, columnas: 2, proporcion: "APAISADA", items: [] };
    case "PRODUCTOS":
      return {
        ...base,
        tipo,
        titulo: "Ofertas de la semana",
        origen: { tipo: "ALL_OFFERS" },
        cantidad: 12,
        modo: "CARRUSEL",
        pasaSola: "NO",
        verTodos: true,
      };
    case "IMAGEN_TEXTO":
      return {
        ...base,
        tipo,
        imagen: null,
        texto: "",
        lado: "IZQUIERDA",
        boton: null,
      };
    case "TEXTO":
      return { ...base, tipo, texto: "", alineacion: "CENTRO" };
    case "CATALOGO":
      return {
        ...base,
        tipo,
        titulo: "Todos los productos",
        filtros: true,
        destacadas: true,
      };
    case "ESPACIO":
      return { ...base, tipo, alto: "MEDIO", linea: false };
  }
}

/** Copia de una sección, con otro id, para seguir abajo de la original. */
export function duplicarSeccion(
  seccion: SeccionDiseno,
  id: string,
): SeccionDiseno {
  return { ...structuredClone(seccion), id };
}

/** Un color elegido a mano (SISTEMA-140): "#1d4ed8". */
export const esColorPropio = (valor: string): valor is ColorPropioDiseno =>
  /^#[0-9a-f]{6}$/i.test(valor);

/** Nombre de cada diseño de partida, como se lee en el editor (SISTEMA-140). */
export const NOMBRE_DE_BASE: Record<BaseDisenoCatalogo, string> = {
  SIEMPRE: "Básico",
  EJEMPLO: "Comercial",
  BIENESTAR: "Moderno",
  TIENDA: "Tienda",
};

/** Los diseños de partida, armados para cargarlos en el editor. */
const DISENOS_ARMADOS = {
  SIEMPRE: DISENO_BASICO,
  EJEMPLO: DISENO_DE_EJEMPLO,
  BIENESTAR: DISENO_BIENESTAR,
  TIENDA: DISENO_TIENDA,
} as const;

// --- Lo de SISTEMA-189, como está sin elegir nada ---------------------------------

export const TARJETA_INICIAL: TarjetaProductoDiseno = {
  alineacion: "IZQUIERDA",
  comprar: "AGREGAR",
  textoBoton: "",
  descuento: "SUAVE",
  cuotas: 0,
  textoCuotas: "",
  colorCuotas: "SUAVE",
  sinImpuestos: false,
};
export const REDES_INICIAL: RedesDiseno = {
  facebook: "",
  instagram: "",
  tiktok: "",
  youtube: "",
};
export const BARRA_INICIAL: BarraSuperiorDiseno = {
  visible: false,
  color: "OSCURO",
  texto: "",
  promo: "",
  destino: null,
  redes: true,
};
/**
 * La franja de avisos «Arriba de todo» con la barra de arriba a la vista: van
 * juntas en una sola cinta, con el aspecto de la barra (SISTEMA-200).
 */
export const franjaEnLaBarra = (
  diseno: Pick<DisenoCatalogo, "avisos" | "barraSuperior">,
): boolean =>
  diseno.avisos.visible &&
  diseno.avisos.posicion === "ARRIBA" &&
  Boolean(diseno.barraSuperior?.visible);
export const ENTRADA_INICIAL: VentanaEntradaDiseno = {
  visible: false,
  imagen: null,
  titulo: "",
  texto: "",
  boton: null,
  cada: "DIA",
};
export const PIE_INICIAL: PieDiseno = {
  visible: false,
  color: "OSCURO",
  novedades: { visible: false, texto: "", color: "SUAVE" },
  redes: true,
  columnas: [],
  contacto: { visible: true, titulo: "", nombre: "", mail: "", horario: "" },
  logos: [],
  arrepentimiento: false,
  legal: "",
};

/** Las redes, en el orden en que se cargan y se muestran. */
export const REDES: {
  red: keyof RedesDiseno;
  nombre: string;
  ejemplo: string;
}[] = [
  {
    red: "facebook",
    nombre: "Facebook",
    ejemplo: "https://www.facebook.com/tu-pagina",
  },
  {
    red: "instagram",
    nombre: "Instagram",
    ejemplo: "https://www.instagram.com/tu-cuenta",
  },
  {
    red: "tiktok",
    nombre: "TikTok",
    ejemplo: "https://www.tiktok.com/@tu-cuenta",
  },
  {
    red: "youtube",
    nombre: "YouTube",
    ejemplo: "https://www.youtube.com/@tu-canal",
  },
];

/**
 * El pie al cambiar de diseño: lo que cargó la farmacia (enlaces, contacto,
 * logos) no se pierde. Un diseño sin pie completo lo deja guardado y apagado.
 */
function pieAlCambiar(
  armado: PieDiseno | undefined,
  actual: PieDiseno | undefined,
): PieDiseno | undefined {
  if (!armado) return actual && { ...actual, visible: false };
  if (!actual) return armado;
  const { contacto } = actual;
  const conContacto = contacto.nombre || contacto.mail || contacto.horario;
  return {
    ...armado,
    columnas: actual.columnas.length ? actual.columnas : armado.columnas,
    contacto: conContacto ? contacto : armado.contacto,
    logos: actual.logos.length ? actual.logos : armado.logos,
    legal: actual.legal || armado.legal,
  };
}

/**
 * Un diseño de partida (SISTEMA-140; antes sólo el de ejemplo): todo el
 * diseño, con ids nuevos. Si la farmacia ya tiene su menú, lo conserva. Sin
 * imágenes y completo: todo se ve tal cual; la farmacia después pone las suyas.
 */
export function disenoDeBase(
  base: BaseDisenoCatalogo,
  actual: DisenoCatalogo,
  nuevoId: () => string,
  /** Una pañalera no arranca con medicamentos ni recetas (SISTEMA-194). */
  rubro: Rubro = "FARMACIA",
): DisenoCatalogo {
  const armado = disenoDelRubro(
    structuredClone<DisenoArmado>(DISENOS_ARMADOS[base]),
    rubro,
  );
  const pie = pieAlCambiar(armado.pie, actual.pie);
  const menu = actual.encabezado.menu.length
    ? actual.encabezado.menu
    : armado.encabezado.menu;
  // El enlace fijo a Ofertas se esconde sólo si el menú ya lo tiene: con un
  // menú propio sin Ofertas, los clientes se quedaban sin cómo llegar.
  const llevaAOfertas = menu.some(
    ({ destino }) =>
      destino?.tipo === "ALL_OFFERS" ||
      (destino?.tipo === "PAGINA" && destino.pagina === "OFERTAS"),
  );
  const { enlacesOcultos } = armado.encabezado;
  return {
    ...armado,
    // Las redes son de la farmacia, no del diseño.
    ...(actual.redes ? { redes: actual.redes } : {}),
    ...(pie ? { pie } : {}),
    encabezado: {
      ...armado.encabezado,
      menu,
      ...(enlacesOcultos
        ? {
            enlacesOcultos: enlacesOcultos.filter(
              (enlace) => enlace !== "OFERTAS" || llevaAOfertas,
            ),
          }
        : {}),
    },
    secciones: armado.secciones.map(
      (s) => ({ ...s, id: nuevoId() }) as SeccionDiseno,
    ),
  };
}

/** Prende o apaga los banners o los avisos de ejemplo (SISTEMA-194). */
export const conEjemplos = (
  diseno: DisenoCatalogo,
  cambio: Partial<EjemplosDiseno>,
): DisenoCatalogo => ({
  ...diseno,
  ejemplos: { banners: false, avisos: false, ...diseno.ejemplos, ...cambio },
});

/** El de "Empezar con un ejemplo". */
export const disenoDeEjemplo = (
  actual: DisenoCatalogo,
  nuevoId: () => string,
): DisenoCatalogo => disenoDeBase("EJEMPLO", actual, nuevoId);

/** Mueve un elemento un lugar para arriba (-1) o para abajo (+1). */
export function mover<T>(
  lista: readonly T[],
  desde: number,
  paso: -1 | 1,
): T[] {
  const hasta = desde + paso;
  if (desde < 0 || desde >= lista.length || hasta < 0 || hasta >= lista.length)
    return [...lista];
  const copia = [...lista];
  const [item] = copia.splice(desde, 1);
  copia.splice(hasta, 0, item as T);
  return copia;
}

// --- Destinos ------------------------------------------------------------------

/** Lo que se elige en el selector de "Al tocarlo lleva a". */
export type TipoDestinoEditor =
  | ""
  | "PAGINA"
  | "OFERTAS"
  | "PRODUCT"
  | "LABORATORY"
  | "CATEGORY"
  | "SEARCH"
  | "TEXTO"
  | "ENLACE";

export const TIPOS_DE_DESTINO: { value: TipoDestinoEditor; label: string }[] = [
  { value: "", label: "A ningún lado" },
  { value: "PAGINA", label: "Una página de la tienda" },
  { value: "OFERTAS", label: "Ofertas" },
  { value: "CATEGORY", label: "Categorías" },
  { value: "LABORATORY", label: "Laboratorios" },
  { value: "PRODUCT", label: "Productos" },
  { value: "SEARCH", label: "Una búsqueda" },
  { value: "TEXTO", label: "Una ventanita con texto" },
  { value: "ENLACE", label: "Otra página web" },
];

export const PAGINAS: { value: PaginaDiseno; label: string }[] = [
  { value: "INICIO", label: "Inicio" },
  { value: "CATALOGO", label: "Catálogo" },
  { value: "OFERTAS", label: "Ofertas" },
  { value: "PRODUCTOS", label: "Productos (lista)" },
  { value: "JUEGOS", label: "Juegos" },
  { value: "PEDIDOS", label: "Mis pedidos" },
  { value: "CUENTA", label: "Mi cuenta" },
  { value: "CARRITO", label: "Carrito" },
];

export function tipoDeDestino(destino: DestinoDiseno): TipoDestinoEditor {
  if (!destino) return "";
  if (destino.tipo === "ALL_OFFERS" || destino.tipo === "OFFER")
    return "OFERTAS";
  return destino.tipo;
}

/** El destino recién elegido en el selector, por completar. */
export function destinoNuevo(tipo: TipoDestinoEditor): DestinoDiseno {
  switch (tipo) {
    case "":
      return null;
    case "PAGINA":
      return { tipo: "PAGINA", pagina: "OFERTAS" };
    case "OFERTAS":
      return { tipo: "ALL_OFFERS" };
    case "SEARCH":
      return { tipo: "SEARCH", texto: "" };
    case "TEXTO":
      return { tipo: "TEXTO", titulo: "", texto: "" };
    case "ENLACE":
      return { tipo: "ENLACE", url: "https://" };
    default:
      return { tipo, valores: [] };
  }
}

/** Qué le falta a un destino; vacío, está completo. */
export function faltaEnDestino(destino: DestinoDiseno): string {
  if (!destino) return "";
  switch (destino.tipo) {
    case "OFFER":
    case "LABORATORY":
    case "CATEGORY":
    case "PRODUCT":
      return destino.valores.length ? "" : "Elegí al menos uno.";
    case "SEARCH":
      return destino.texto.trim() ? "" : "Escribí qué se busca.";
    case "TEXTO":
      return destino.titulo.trim() && destino.texto.trim()
        ? ""
        : "Escribí el título y el texto de la ventanita.";
    case "ENLACE":
      return esEnlaceSeguro(destino.url)
        ? ""
        : "La dirección tiene que empezar con https://";
    default:
      return "";
  }
}

export function esEnlaceSeguro(url: string): boolean {
  try {
    const leida = new URL(url.trim());
    return leida.protocol === "https:" && Boolean(leida.hostname);
  } catch {
    return false;
  }
}

const completo = (destino: DestinoDiseno): DestinoDiseno =>
  faltaEnDestino(destino) ? null : destino;

/**
 * Lo que se guarda: lo que está a medio completar no se manda (el elemento
 * sin título ni imagen, el banner sin imagen, el destino sin elegir), así el
 * guardado automático no falla mientras se edita. En pantalla queda todo.
 */
export function paraGuardar(diseno: DisenoCatalogo): DisenoCatalogo {
  const secciones = diseno.secciones.map((s): SeccionDiseno => {
    switch (s.tipo) {
      case "ACCESOS":
        return {
          ...s,
          items: s.items
            .filter((i) => i.titulo.trim())
            .map((i) => ({ ...i, destino: completo(i.destino) })),
        };
      case "MOSAICO":
        return {
          ...s,
          items: s.items
            .filter((i) => i.titulo.trim() || i.imagen)
            .map((i) => ({ ...i, destino: completo(i.destino) })),
        };
      case "MARCAS":
        return {
          ...s,
          items: s.items
            .filter((i) => i.nombre.trim() || i.imagen)
            .map((i) => ({ ...i, destino: completo(i.destino) })),
        };
      case "BANNERS":
        return {
          ...s,
          // Sin imagen vale con título: va sobre un color (SISTEMA-189).
          items: s.items
            .filter((i) => i.imagen || i.titulo.trim())
            .map((i) => ({ ...i, destino: completo(i.destino) })),
          ...(s.boton === undefined ? {} : { boton: botonCompleto(s.boton) }),
        };
      case "PRODUCTOS":
        return s.banner
          ? {
              ...s,
              banner:
                s.banner.imagen || s.banner.titulo.trim()
                  ? { ...s.banner, destino: completo(s.banner.destino) }
                  : null,
            }
          : s;
      case "IMAGEN_TEXTO":
        return {
          ...s,
          boton: botonCompleto(s.boton),
        };
      default:
        return s;
    }
  });
  return {
    ...diseno,
    encabezado: {
      ...diseno.encabezado,
      menu: diseno.encabezado.menu
        .filter((m) => m.texto.trim())
        .map((m) => ({
          ...m,
          destino: completo(m.destino),
          ...(m.hijos ? { hijos: enlacesCompletos(m.hijos) } : {}),
        })),
    },
    secciones,
    ...(diseno.redes ? { redes: redesCompletas(diseno.redes) } : {}),
    ...(diseno.barraSuperior
      ? {
          barraSuperior: {
            ...diseno.barraSuperior,
            destino: completo(diseno.barraSuperior.destino),
          },
        }
      : {}),
    ...(diseno.ventanaEntrada
      ? {
          ventanaEntrada: {
            ...diseno.ventanaEntrada,
            boton: botonCompleto(diseno.ventanaEntrada.boton),
          },
        }
      : {}),
    ...(diseno.pie
      ? {
          pie: {
            ...diseno.pie,
            contacto: {
              ...diseno.pie.contacto,
              // Un mail a medio escribir no se guarda todavía.
              mail: esMail(diseno.pie.contacto.mail)
                ? diseno.pie.contacto.mail.trim()
                : "",
            },
            columnas: diseno.pie.columnas
              .map((c) => ({ ...c, enlaces: enlacesCompletos(c.enlaces) }))
              .filter((c) => c.titulo.trim() || c.enlaces.length),
            logos: diseno.pie.logos
              .map((g) => ({
                ...g,
                items: g.items
                  .filter((l) => l.imagen)
                  .map((l) => ({ ...l, destino: completo(l.destino) })),
              }))
              .filter((g) => g.titulo.trim() || g.items.length),
          },
        }
      : {}),
  };
}

const enlacesCompletos = (enlaces: EnlaceDiseno[]) =>
  enlaces
    .filter((e) => e.texto.trim())
    .map((e) => ({ ...e, destino: completo(e.destino) }));

/** Un botón sin texto todavía no se guarda. */
const botonCompleto = (
  boton: { texto: string; destino: DestinoDiseno } | null,
) =>
  boton?.texto.trim() ? { ...boton, destino: completo(boton.destino) } : null;

/** Cada red tiene que ser de su sitio: evita pegar cualquier dirección. */
const SITIO_DE_LA_RED: Record<keyof RedesDiseno, string[]> = {
  facebook: ["facebook.com", "fb.com"],
  instagram: ["instagram.com"],
  tiktok: ["tiktok.com"],
  youtube: ["youtube.com", "youtu.be"],
};

export function esDeLaRed(red: keyof RedesDiseno, url: string): boolean {
  if (!esEnlaceSeguro(url)) return false;
  const { hostname } = new URL(url.trim());
  return SITIO_DE_LA_RED[red].some(
    (sitio) => hostname === sitio || hostname.endsWith(`.${sitio}`),
  );
}

const redesCompletas = (redes: RedesDiseno): RedesDiseno => {
  const limpia = (red: keyof RedesDiseno) =>
    esDeLaRed(red, redes[red]) ? redes[red].trim() : "";
  return {
    facebook: limpia("facebook"),
    instagram: limpia("instagram"),
    tiktok: limpia("tiktok"),
    youtube: limpia("youtube"),
  };
};

export const esMail = (mail: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail.trim());

/** Algo a medio armar, con dónde se completa. */
export type AvisoDelDiseno = {
  titulo: string;
  detalle: string;
  /** La sección del inicio; null: está en la pestaña Encabezado. */
  seccionId: string | null;
};

/**
 * Lo que no va a ver el cliente porque está a medio armar, para avisar antes
 * de publicar.
 */
export function avisosDelDiseno(diseno: DisenoCatalogo): AvisoDelDiseno[] {
  const avisos: AvisoDelDiseno[] = [];
  const conRedes =
    (diseno.barraSuperior?.visible && diseno.barraSuperior.redes) ||
    (diseno.pie?.visible && diseno.pie.redes);
  if (
    conRedes &&
    !REDES.some(({ red }) => esDeLaRed(red, diseno.redes?.[red] ?? ""))
  )
    avisos.push({
      titulo: "Tus redes",
      detalle: "Todavía no cargaste ninguna.",
      seccionId: null,
    });
  diseno.secciones.forEach((s, n) => {
    if (!s.visible) return;
    const falta = (detalle: string) =>
      avisos.push({
        titulo: `${n + 1}. ${s.titulo || NOMBRE_DE_SECCION[s.tipo]}`,
        detalle,
        seccionId: s.id,
      });
    const guardada = paraGuardar({ ...diseno, secciones: [s] }).secciones[0];
    if (
      guardada &&
      "items" in guardada &&
      Array.isArray(guardada.items) &&
      !guardada.items.length
    )
      falta("No tiene elementos completos.");
    if (s.tipo === "TEXTO" && !s.titulo.trim() && !s.texto.trim())
      falta("Está vacía.");
    if (
      s.tipo === "PRODUCTOS" &&
      (s.origen.tipo === "SEARCH"
        ? !s.origen.texto.trim()
        : s.origen.tipo !== "ALL_OFFERS" && !s.origen.valores.length)
    )
      falta("Elegí de dónde salen los productos.");
  });
  return avisos;
}

// --- Opciones de la pantalla ----------------------------------------------------

/**
 * Los enlaces que trae el catálogo, para elegir cuáles van en la barra
 * (SISTEMA-143). `nota`: cuándo aparece aunque esté prendido.
 */
export const ENLACES_FIJOS: {
  value: EnlaceFijoDiseno;
  label: string;
  nota?: string;
}[] = [
  { value: "INICIO", label: "Inicio", nota: "si el inicio no es el catálogo" },
  { value: "CATALOGO", label: "Catálogo" },
  {
    value: "PRODUCTOS",
    label: "Productos",
    nota: "si la lista de productos está prendida",
  },
  { value: "OFERTAS", label: "Ofertas", nota: "si hay ofertas vigentes" },
  { value: "JUEGOS", label: "Juegos", nota: "si hay algún juego activo" },
  { value: "PEDIDOS", label: "Mis pedidos", nota: "con la sesión iniciada" },
  { value: "CUENTA", label: "Mi cuenta", nota: "con la sesión iniciada" },
];

/** Los enlaces fijos que no van en la barra (los diseños de antes, por la llave). */
export function enlacesOcultosDe(
  encabezado: Pick<EncabezadoDiseno, "enlacesDeSiempre" | "enlacesOcultos">,
): EnlaceFijoDiseno[] {
  return (
    encabezado.enlacesOcultos ??
    (encabezado.enlacesDeSiempre ? [] : [...ENLACES_DE_SIEMPRE_DISENO])
  );
}

/**
 * Prende o apaga un enlace fijo de la barra. Devuelve lo que cambia del
 * encabezado: la lista y la llave de antes (apagada con los cinco ocultos).
 */
export function mostrarEnlaceFijo(
  encabezado: Pick<EncabezadoDiseno, "enlacesDeSiempre" | "enlacesOcultos">,
  enlace: EnlaceFijoDiseno,
  visible: boolean,
): Pick<EncabezadoDiseno, "enlacesDeSiempre" | "enlacesOcultos"> {
  const antes = enlacesOcultosDe(encabezado);
  const ocultos = ENLACES_FIJOS_DISENO.filter((e) =>
    e === enlace ? !visible : antes.includes(e),
  );
  return {
    enlacesOcultos: ocultos,
    enlacesDeSiempre: !ENLACES_DE_SIEMPRE_DISENO.every((e) =>
      ocultos.includes(e),
    ),
  };
}

/**
 * Encuadre de la foto de una tarjeta del mosaico (cómo entra si no tiene su
 * forma). `clase`: igual que en el catálogo, para la muestra del editor.
 */
export const ENCUADRES: {
  value: EncuadreDiseno;
  label: string;
  clase: string;
}[] = [
  { value: "ARRIBA", label: "Arriba", clase: "object-cover object-top" },
  { value: "CENTRO", label: "Centro", clase: "object-cover object-center" },
  { value: "ABAJO", label: "Abajo", clase: "object-cover object-bottom" },
  { value: "ENTERA", label: "Entera", clase: "object-contain" },
];

/** La forma de la tarjeta del mosaico, para la muestra del editor. */
export const MUESTRA_MOSAICO = {
  CUADRADO: { proporcion: "aspect-square", medida: "1000 × 1000" },
  VERTICAL: { proporcion: "aspect-[3/4]", medida: "900 × 1200" },
  APAISADO: { proporcion: "aspect-[4/3]", medida: "1200 × 900" },
  CIRCULO: { proporcion: "aspect-square rounded-full", medida: "1000 × 1000" },
  PANORAMICO: { proporcion: "aspect-[16/9]", medida: "1280 × 720" },
  BOTON: { proporcion: "aspect-[4/1]", medida: "1000 × 250" },
} as const;

/** La forma de los banners, para la muestra del editor (SISTEMA-189). */
export const MUESTRA_BANNER = {
  FRANJA: { proporcion: "aspect-[6/1]", medida: "1500 × 250" },
  ANCHA: { proporcion: "aspect-[3/1]", medida: "1500 × 500" },
  APAISADA: { proporcion: "aspect-[16/10]", medida: "1280 × 800" },
  TARJETA: { proporcion: "aspect-[3/2]", medida: "900 × 600" },
  CUADRADA: { proporcion: "aspect-square", medida: "1000 × 1000" },
  VERTICAL: { proporcion: "aspect-[3/4]", medida: "900 × 1200" },
} as const;

export const FONDOS: { value: FondoSeccionDiseno; label: string }[] = [
  { value: "NINGUNO", label: "El de la página" },
  { value: "BLANCO", label: "Blanco" },
  { value: "SUAVE", label: "Color suave" },
  { value: "MARCA", label: "Color principal" },
  { value: "DEGRADE", label: "Degradé" },
  { value: "ACENTO", label: "Color de ofertas" },
  { value: "OSCURO", label: "Oscuro" },
];

export const COLORES: { value: ColorDiseno; label: string; clase: string }[] = [
  { value: "MARCA", label: "Principal", clase: "bg-teal-600" },
  { value: "MARCA_CLARO", label: "Principal claro", clase: "bg-teal-100" },
  {
    value: "DEGRADE",
    label: "Degradé",
    clase: "bg-gradient-to-br from-teal-600 to-teal-800",
  },
  { value: "ACENTO", label: "Ofertas", clase: "bg-rose-600" },
  { value: "ACENTO_CLARO", label: "Ofertas claro", clase: "bg-rose-100" },
  { value: "OSCURO", label: "Oscuro", clase: "bg-slate-800" },
  {
    value: "BLANCO",
    label: "Blanco",
    clase: "bg-white ring-1 ring-inset ring-slate-300",
  },
];

export const TIPOGRAFIAS: {
  value: TipografiaDiseno;
  label: string;
  descripcion: string;
}[] = [
  { value: "INTER", label: "Inter", descripcion: "La del sistema, clara" },
  { value: "MONTSERRAT", label: "Montserrat", descripcion: "Moderna, firme" },
  { value: "POPPINS", label: "Poppins", descripcion: "Redonda, amable" },
  { value: "NUNITO", label: "Nunito", descripcion: "Suave, cercana" },
  {
    value: "ROBOTO_CONDENSADA",
    label: "Roboto Condensed",
    descripcion: "Angosta, entra más",
  },
  {
    value: "PLAYFAIR",
    label: "Playfair Display",
    descripcion: "Elegante, con serifa",
  },
];

export const NOMBRE_ICONO: Record<IconoDiseno, string> = {
  envio: "Envío",
  tienda: "Local",
  tarjeta: "Tarjeta",
  billetera: "Billetera",
  pregunta: "Pregunta",
  ubicacion: "Ubicación",
  telefono: "Teléfono",
  whatsapp: "Mensaje",
  reloj: "Horario",
  oferta: "Oferta",
  regalo: "Regalo",
  pastilla: "Remedio",
  bebe: "Bebé",
  corazon: "Corazón",
  escudo: "Protección",
  brillo: "Belleza",
  estetoscopio: "Salud",
  paquete: "Paquete",
  etiqueta: "Etiqueta",
  estrella: "Estrella",
  jeringa: "Vacuna",
  anteojos: "Anteojos",
  termometro: "Termómetro",
  hoja: "Natural",
  sol: "Solar",
  receta: "Receta",
  camion: "Moto",
  porcentaje: "Descuento",
  sonrisa: "Sonrisa",
};

/** Colores de la barra del menú (los mismos tonos que dibuja el catálogo). */
export const COLORES_MENU: {
  value: FondoMenuDiseno;
  label: string;
  clase: string;
}[] = [
  {
    value: "BLANCO",
    label: "Blanca",
    clase: "bg-white ring-1 ring-inset ring-slate-300",
  },
  { value: "SUAVE", label: "Suave", clase: "bg-teal-100" },
  { value: "MARCA", label: "Principal", clase: "bg-teal-600" },
  {
    value: "DEGRADE",
    label: "Degradé",
    clase: "bg-gradient-to-r from-teal-600 to-teal-800",
  },
  { value: "ACENTO", label: "Ofertas", clase: "bg-rose-600" },
  { value: "OSCURO", label: "Oscura", clase: "bg-slate-800" },
];
