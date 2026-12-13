import { createHash, timingSafeEqual } from "node:crypto";

import { BadRequestException } from "@nestjs/common";
import {
  COLORES_DISENO,
  ENCUADRES_DISENO,
  ENLACES_DE_SIEMPRE_DISENO,
  ENLACES_FIJOS_DISENO,
  FONDOS_SECCION_DISENO,
  ICONOS_DISENO,
  LIMITES_DISENO,
  PAGINAS_DISENO,
  TIPOGRAFIAS_DISENO,
  TIPOS_SECCION_DISENO,
  type ColoresDiseno,
  type ColorPropioDiseno,
  type DestinoDiseno,
  type DestinoPublicoDiseno,
  type DisenoCatalogo,
  type AvisosDiseno,
  type DisenoPublicoCatalogo,
  type EncabezadoDiseno,
  type EnlaceFijoDiseno,
  type EstiloDiseno,
  type OrigenProductosDiseno,
  type PaginaCatalogoDiseno,
  type PaginaDiseno,
  type SeccionDiseno,
  type SeccionPublicaDiseno,
} from "@gestion/contracts";

import { decodificarJpeg } from "../catalog/product-image";
import { leTocaAlGrupo } from "../parties/grupos-clientes";
import { etiquetaDeVarios } from "./catalogo-banners";

/**
 * Diseño propio del catálogo online (SISTEMA-139, "Opciones avanzadas"):
 * reglas sin base de datos. La farmacia arma su página de inicio con
 * secciones y elige estilo y encabezado; acá se valida el documento que manda
 * la gestión y se arma lo que ve cada cliente. Ver docs/CATALOGO_ONLINE.md.
 */

const L = LIMITES_DISENO;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Estilo de siempre: el catálogo se ve igual que sin diseño. */
export const ESTILO_INICIAL: EstiloDiseno = {
  esquinas: "SUAVES",
  tipografia: "INTER",
  tipografiaTitulos: "INTER",
  fondo: "GRIS",
  tarjetas: "BORDE",
  titulos: "SIMPLE",
  alineacionTitulos: "IZQUIERDA",
  anchoContenido: "ANCHO",
  margenes: "NORMALES",
  colores: null,
};

export const ENCABEZADO_INICIAL: EncabezadoDiseno = {
  disposicion: "CLASICA",
  mostrarNombre: true,
  menu: [],
  fondoMenu: "BLANCO",
  alineacionMenu: "IZQUIERDA",
  lugarMenu: "BARRA",
  enlacesDeSiempre: true,
  enlacesOcultos: [],
  enMenuCuenta: [],
};

/** La página Catálogo de siempre: todo a la vista, sin textos propios. */
export const PAGINA_CATALOGO_INICIAL: PaginaCatalogoDiseno = {
  carrusel: true,
  filtros: true,
  destacadas: true,
  altoCarrusel: "MEDIO",
  titulo: "",
  subtitulo: "",
  textoBuscador: "",
  tarjetas: "NORMALES",
};

/** La franja de avisos de siempre: a la vista, con el color de la farmacia. */
export const AVISOS_INICIAL: AvisosDiseno = {
  visible: true,
  color: "MARCA",
  velocidad: "NORMAL",
  tamano: "NORMAL",
};

const COLORES_BARRA = [
  "BLANCO",
  "SUAVE",
  "MARCA",
  "DEGRADE",
  "ACENTO",
  "OSCURO",
] as const;

/** Un diseño nuevo: el carrusel arriba y el catálogo con filtros, como siempre. */
export function disenoInicial(nuevoId: () => string): DisenoCatalogo {
  const base = {
    visible: true,
    grupos: [],
    titulo: "",
    subtitulo: "",
    fondo: "NINGUNO" as const,
    fondoImagen: null,
    espacio: "NORMAL" as const,
    ancho: "CONTENIDO" as const,
  };
  return {
    version: 1,
    estilo: { ...ESTILO_INICIAL },
    encabezado: { ...ENCABEZADO_INICIAL, menu: [] },
    paginaCatalogo: { ...PAGINA_CATALOGO_INICIAL },
    avisos: { ...AVISOS_INICIAL },
    secciones: [
      { ...base, id: nuevoId(), tipo: "CARRUSEL", alto: "MEDIO" },
      {
        ...base,
        id: nuevoId(),
        tipo: "CATALOGO",
        filtros: true,
        destacadas: true,
      },
    ],
  };
}

// --- Piezas de la validación ---------------------------------------------------

type Objeto = Record<string, unknown>;

const esObjeto = (valor: unknown): valor is Objeto =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor);

function objeto(valor: unknown, que: string): Objeto {
  if (!esObjeto(valor)) throw new BadRequestException(`Revisá ${que}.`);
  return valor;
}

/** Texto sin espacios de más; vacío vale salvo que sea obligatorio. */
function texto(
  valor: unknown,
  max: number,
  que: string,
  obligatorio = false,
  /** Los saltos de línea se respetan (textos largos). */
  conRenglones = false,
): string {
  if (valor !== undefined && valor !== null && typeof valor !== "string")
    throw new BadRequestException(`Revisá ${que}.`);
  const limpio = conRenglones
    ? (valor ?? "")
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map((r) => r.replace(/[ \t]+/g, " ").trim())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    : (valor ?? "").replace(/\s+/g, " ").trim();
  if (obligatorio && !limpio) throw new BadRequestException(`Completá ${que}.`);
  if (limpio.length > max)
    throw new BadRequestException(
      `${que[0]!.toUpperCase()}${que.slice(1)} va hasta ${max} letras.`,
    );
  return limpio;
}

/** Uno de los valores de la lista; sin el dato, el primero (o el que se diga). */
function uno<T extends string>(
  valor: unknown,
  lista: readonly T[],
  porDefecto: T,
  que: string,
): T {
  if (valor === undefined || valor === null || valor === "") return porDefecto;
  if (typeof valor !== "string" || !lista.includes(valor as T))
    throw new BadRequestException(`Elegí ${que} de la lista.`);
  return valor as T;
}

/** Un color propio (SISTEMA-140): hex de 6 dígitos, en minúsculas. */
const HEX = /^#[0-9a-f]{6}$/i;

/** Uno de la lista o un color propio ("#1d4ed8"). */
function unoOColor<T extends string>(
  valor: unknown,
  lista: readonly T[],
  porDefecto: T,
  que: string,
): T | ColorPropioDiseno {
  if (typeof valor === "string" && HEX.test(valor))
    return valor.toLowerCase() as ColorPropioDiseno;
  return uno(valor, lista, porDefecto, que);
}

/** Los colores propios del catálogo: los cinco válidos, o null. */
function colores(valor: unknown): ColoresDiseno | null {
  if (valor === undefined || valor === null) return null;
  const c = objeto(valor, "los colores del catálogo");
  const color = (clave: keyof ColoresDiseno) => {
    const v = c[clave];
    if (typeof v !== "string" || !HEX.test(v))
      throw new BadRequestException("Revisá los colores del catálogo.");
    return v.toLowerCase() as ColorPropioDiseno;
  };
  return {
    principal: color("principal"),
    degrade1: color("degrade1"),
    degrade2: color("degrade2"),
    degrade3: color("degrade3"),
    acento: color("acento"),
  };
}

const siNo = (valor: unknown, porDefecto: boolean) =>
  typeof valor === "boolean" ? valor : porDefecto;

function entero(
  valor: unknown,
  min: number,
  max: number,
  porDefecto: number,
  que: string,
) {
  if (valor === undefined || valor === null) return porDefecto;
  if (
    typeof valor !== "number" ||
    !Number.isInteger(valor) ||
    valor < min ||
    valor > max
  )
    throw new BadRequestException(`${que} va de ${min} a ${max}.`);
  return valor;
}

function lista(valor: unknown, max: number, que: string): unknown[] {
  if (valor === undefined || valor === null) return [];
  if (!Array.isArray(valor)) throw new BadRequestException(`Revisá ${que}.`);
  if (valor.length > max)
    throw new BadRequestException(`Podés poner hasta ${max} ${que}.`);
  return valor;
}

/** Ids sin repetir, en minúscula. */
function ids(valor: unknown, max: number, que: string): string[] {
  const elegidos = [
    ...new Set(
      lista(valor, max, que).map((id) => {
        if (typeof id !== "string" || !UUID.test(id))
          throw new BadRequestException(`Elegí ${que} de la lista.`);
        return id.toLowerCase();
      }),
    ),
  ];
  return elegidos;
}

/**
 * Qué enlaces fijos del catálogo no van en la barra (SISTEMA-143). Sin la
 * lista (diseños de antes), sale de la llave "Enlaces de siempre". La llave
 * se sigue mandando: apagada si están ocultos los cinco de siempre.
 */
function enlacesFijos(e: Objeto): {
  enlacesDeSiempre: boolean;
  enlacesOcultos: EnlaceFijoDiseno[];
} {
  const ocultos: EnlaceFijoDiseno[] =
    e.enlacesOcultos === undefined || e.enlacesOcultos === null
      ? siNo(e.enlacesDeSiempre, true)
        ? []
        : [...ENLACES_DE_SIEMPRE_DISENO]
      : enlacesElegidos(e.enlacesOcultos, "los enlaces que se ven");
  return {
    enlacesDeSiempre: !ENLACES_DE_SIEMPRE_DISENO.every((x) =>
      ocultos.includes(x),
    ),
    enlacesOcultos: ocultos,
  };
}

/** Una lista de enlaces fijos: sin repetir y en el orden de la barra. */
function enlacesElegidos(valor: unknown, que: string): EnlaceFijoDiseno[] {
  const elegidos = lista(valor, ENLACES_FIJOS_DISENO.length, que).map((v) =>
    uno(v, ENLACES_FIJOS_DISENO, "INICIO", que),
  );
  return ENLACES_FIJOS_DISENO.filter((x) => elegidos.includes(x));
}

/** Id de una imagen subida (se revisa que exista al guardar). */
function imagen(valor: unknown, obligatoria: boolean, que: string) {
  if (valor === undefined || valor === null || valor === "") {
    if (obligatoria) throw new BadRequestException(`Subí la imagen de ${que}.`);
    return null;
  }
  if (typeof valor !== "string" || !UUID.test(valor))
    throw new BadRequestException(`Volvé a subir la imagen de ${que}.`);
  return valor.toLowerCase();
}

const TIPOS_DE_IDS = ["OFFER", "LABORATORY", "CATEGORY", "PRODUCT"] as const;
type TipoDeIds = (typeof TIPOS_DE_IDS)[number];
const esTipoDeIds = (tipo: unknown): tipo is TipoDeIds =>
  (TIPOS_DE_IDS as readonly unknown[]).includes(tipo);

const QUE_ELEGIR: Record<TipoDeIds, string> = {
  OFFER: "las ofertas",
  LABORATORY: "los laboratorios",
  CATEGORY: "las categorías",
  PRODUCT: "los productos",
};

/** A dónde lleva un elemento. Null: a ningún lado. */
export function destinoDiseno(valor: unknown, que: string): DestinoDiseno {
  if (valor === undefined || valor === null) return null;
  const d = objeto(valor, `a dónde lleva ${que}`);
  if (esTipoDeIds(d.tipo)) {
    const valores = ids(d.valores, L.destinos, QUE_ELEGIR[d.tipo]);
    if (!valores.length)
      throw new BadRequestException(
        `Elegí ${QUE_ELEGIR[d.tipo]} a los que lleva ${que}.`,
      );
    return { tipo: d.tipo, valores };
  }
  switch (d.tipo) {
    case "ALL_OFFERS":
      return { tipo: "ALL_OFFERS" };
    case "SEARCH":
      return {
        tipo: "SEARCH",
        texto: texto(d.texto, 80, `la búsqueda de ${que}`, true),
      };
    case "PAGINA":
      return {
        tipo: "PAGINA",
        pagina: uno(d.pagina, PAGINAS_DISENO, "INICIO", "la página"),
      };
    case "TEXTO":
      return {
        tipo: "TEXTO",
        titulo: texto(
          d.titulo,
          L.titulo,
          `el título del texto de ${que}`,
          true,
        ),
        texto: texto(d.texto, L.texto, `el texto de ${que}`, true, true),
      };
    case "ENLACE": {
      const url = texto(d.url, L.url, `la dirección de ${que}`, true);
      let valida = false;
      try {
        valida = new URL(url).protocol === "https:";
      } catch {
        valida = false;
      }
      if (!valida)
        throw new BadRequestException(
          `La dirección de ${que} tiene que empezar con https://`,
        );
      return { tipo: "ENLACE", url };
    }
    default:
      throw new BadRequestException(`Elegí a dónde lleva ${que}.`);
  }
}

/**
 * De dónde salen los productos de una sección. Sin elegir todavía (se está
 * armando) se guarda, pero el cliente no ve la sección (`origenCompleto`).
 */
function origenProductos(valor: unknown): OrigenProductosDiseno {
  const d = objeto(valor, "de dónde salen los productos");
  if (esTipoDeIds(d.tipo))
    return {
      tipo: d.tipo,
      valores: ids(d.valores, L.destinos, QUE_ELEGIR[d.tipo]),
    };
  if (d.tipo === "ALL_OFFERS") return { tipo: "ALL_OFFERS" };
  if (d.tipo === "SEARCH")
    return {
      tipo: "SEARCH",
      texto: texto(d.texto, 80, "la búsqueda de la sección"),
    };
  throw new BadRequestException(
    "Elegí de dónde salen los productos de la sección.",
  );
}

// --- Documento -----------------------------------------------------------------

function estilo(valor: unknown): EstiloDiseno {
  const e = esObjeto(valor) ? valor : {};
  const i = ESTILO_INICIAL;
  return {
    esquinas: uno(
      e.esquinas,
      ["RECTAS", "SUAVES", "REDONDEADAS"],
      i.esquinas,
      "las esquinas",
    ),
    tipografia: uno(
      e.tipografia,
      TIPOGRAFIAS_DISENO,
      i.tipografia,
      "la tipografía",
    ),
    tipografiaTitulos: uno(
      e.tipografiaTitulos,
      TIPOGRAFIAS_DISENO,
      i.tipografiaTitulos,
      "la tipografía de los títulos",
    ),
    fondo: uno(e.fondo, ["GRIS", "BLANCO", "MARCA"], i.fondo, "el fondo"),
    tarjetas: uno(
      e.tarjetas,
      ["BORDE", "SOMBRA", "PLANA"],
      i.tarjetas,
      "las tarjetas",
    ),
    titulos: uno(
      e.titulos,
      ["SIMPLE", "GUIONES", "SUBRAYADO", "BARRA"],
      i.titulos,
      "los títulos",
    ),
    alineacionTitulos: uno(
      e.alineacionTitulos,
      ["IZQUIERDA", "CENTRO"],
      i.alineacionTitulos,
      "la alineación de los títulos",
    ),
    anchoContenido: uno(
      e.anchoContenido,
      ["ANGOSTO", "MEDIO", "ANCHO", "COMPLETO"],
      i.anchoContenido,
      "el ancho",
    ),
    margenes: uno(
      e.margenes,
      ["CHICOS", "NORMALES", "GRANDES"],
      i.margenes,
      "los márgenes a los costados",
    ),
    colores: colores(e.colores),
  };
}

function encabezado(valor: unknown): EncabezadoDiseno {
  const e = esObjeto(valor) ? valor : {};
  return {
    disposicion: uno(
      e.disposicion,
      ["CLASICA", "BUSCADOR"],
      "CLASICA",
      "el encabezado",
    ),
    mostrarNombre: siNo(e.mostrarNombre, true),
    fondoMenu: unoOColor(
      e.fondoMenu,
      COLORES_BARRA,
      "BLANCO",
      "el color del menú",
    ),
    // Los diseños guardados antes no la tienen: a la izquierda, como eran.
    alineacionMenu: uno(
      e.alineacionMenu,
      ["IZQUIERDA", "CENTRO", "DERECHA"],
      "IZQUIERDA",
      "dónde van los enlaces del menú",
    ),
    lugarMenu: uno(
      e.lugarMenu,
      ["BARRA", "ARRIBA"],
      "BARRA",
      "dónde va el menú",
    ),
    ...enlacesFijos(e),
    enMenuCuenta: enlacesElegidos(e.enMenuCuenta, "el menú de la cuenta")
      // Mis pedidos y Mi cuenta ya están siempre en ese menú.
      .filter((x) => x !== "PEDIDOS" && x !== "CUENTA"),
    menu: lista(e.menu, L.menu, "enlaces en el menú").map((item, n) => {
      const m = objeto(item, `el enlace ${n + 1} del menú`);
      const que = `el enlace ${n + 1} del menú`;
      return {
        texto: texto(m.texto, L.textoCorto, `el texto de ${que}`, true),
        destino: destinoDiseno(m.destino, que),
        destacado: siNo(m.destacado, false),
        // Sin el dato (menús de antes) o vacío: sin ícono.
        icono:
          m.icono === undefined || m.icono === null || m.icono === ""
            ? null
            : uno(m.icono, ICONOS_DISENO, "tienda", `el ícono de ${que}`),
        imagenIcono: imagen(m.imagenIcono, false, `el ícono de ${que}`),
      };
    }),
  };
}

const NOMBRE_SECCION: Record<SeccionDiseno["tipo"], string> = {
  CARRUSEL: "Carrusel de banners",
  ACCESOS: "Accesos rápidos",
  MOSAICO: "Mosaico",
  MARCAS: "Marcas",
  BANNERS: "Banners",
  PRODUCTOS: "Productos",
  IMAGEN_TEXTO: "Imagen y texto",
  TEXTO: "Texto",
  CATALOGO: "Catálogo completo",
  ESPACIO: "Espacio",
};

function seccion(valor: unknown, n: number): SeccionDiseno {
  const s = objeto(valor, `la sección ${n + 1}`);
  const tipo = uno(s.tipo, TIPOS_SECCION_DISENO, "TEXTO", "el tipo de sección");
  if (s.tipo === undefined)
    throw new BadRequestException(`Elegí el tipo de la sección ${n + 1}.`);
  const nombre = `la sección ${n + 1} (${NOMBRE_SECCION[tipo]})`;
  if (typeof s.id !== "string" || !UUID.test(s.id))
    throw new BadRequestException(`Volvé a crear ${nombre}.`);
  const base = {
    id: s.id.toLowerCase(),
    visible: siNo(s.visible, true),
    grupos: ids(s.grupos, 50, "grupos de clientes"),
    titulo: texto(s.titulo, L.titulo, `el título de ${nombre}`),
    subtitulo: texto(s.subtitulo, L.subtitulo, `el subtítulo de ${nombre}`),
    fondo: unoOColor(s.fondo, FONDOS_SECCION_DISENO, "NINGUNO", "el fondo"),
    fondoImagen: imagen(s.fondoImagen, false, `fondo de ${nombre}`),
    espacio: uno(
      s.espacio,
      ["COMPACTO", "NORMAL", "AMPLIO"],
      "NORMAL",
      "el espacio",
    ),
    ancho: uno(s.ancho, ["CONTENIDO", "COMPLETO"], "CONTENIDO", "el ancho"),
  };
  // Una sección sin elementos se guarda (se está armando) pero el cliente no
  // la ve (disenoPublico).
  const items = (max: number, que: string) => {
    const todos = lista(s.items, max, que);
    return todos.map((item, i) => ({
      item: objeto(item, `el elemento ${i + 1} de ${nombre}`),
      que: `el elemento ${i + 1} de ${nombre}`,
    }));
  };
  const columnas = (porDefecto: number) =>
    entero(
      s.columnas,
      L.columnasMin,
      L.columnasMax,
      porDefecto,
      "Las columnas",
    );

  switch (tipo) {
    case "CARRUSEL":
      return {
        ...base,
        tipo,
        alto: uno(s.alto, ["BAJO", "MEDIO", "ALTO"], "MEDIO", "el alto"),
      };
    case "ACCESOS":
      return {
        ...base,
        tipo,
        estilo: uno(
          s.estilo,
          ["TARJETA", "SIMPLE", "CIRCULO"],
          "TARJETA",
          "el estilo",
        ),
        items: items(L.accesos, "accesos").map(({ item, que }) => ({
          icono: uno(item.icono, ICONOS_DISENO, "tienda", "el ícono"),
          imagenIcono: imagen(item.imagenIcono, false, `el ícono de ${que}`),
          titulo: texto(item.titulo, L.textoCorto, `el título de ${que}`, true),
          texto: texto(item.texto, L.textoCorto, `el texto de ${que}`),
          destino: destinoDiseno(item.destino, que),
        })),
      };
    case "MOSAICO":
      return {
        ...base,
        tipo,
        columnas: columnas(5),
        forma: uno(
          s.forma,
          ["CUADRADO", "VERTICAL", "APAISADO", "CIRCULO"],
          "CUADRADO",
          "la forma",
        ),
        textoEn: uno(
          s.textoEn,
          ["ARRIBA", "ABAJO", "CENTRO"],
          "ARRIBA",
          "dónde va el texto",
        ),
        items: items(L.mosaico, "tarjetas").map(({ item, que }) => {
          const titulo = texto(
            item.titulo,
            L.textoCorto,
            `el título de ${que}`,
          );
          const foto = imagen(item.imagen, false, que);
          if (!titulo && !foto)
            throw new BadRequestException(
              `Poné un título o una imagen en ${que}.`,
            );
          return {
            titulo,
            imagen: foto,
            encuadre: uno(
              item.encuadre,
              ENCUADRES_DISENO,
              "CENTRO",
              `el encuadre de ${que}`,
            ),
            color: unoOColor(item.color, COLORES_DISENO, "MARCA", "el color"),
            destino: destinoDiseno(item.destino, que),
          };
        }),
      };
    case "MARCAS":
      return {
        ...base,
        tipo,
        modo: uno(
          s.modo,
          ["CARRUSEL", "GRILLA"],
          "CARRUSEL",
          "cómo se muestran",
        ),
        pasaSola: uno(
          s.pasaSola,
          ["NO", "LENTO", "NORMAL", "RAPIDO"],
          "NO",
          "si la fila se pasa sola",
        ),
        items: items(L.marcas, "marcas").map(({ item, que }) => {
          const nombreMarca = texto(
            item.nombre,
            L.textoCorto,
            `el nombre de ${que}`,
          );
          const logo = imagen(item.imagen, false, que);
          if (!nombreMarca && !logo)
            throw new BadRequestException(
              `Poné el logo o el nombre en ${que}.`,
            );
          return {
            nombre: nombreMarca,
            imagen: logo,
            destino: destinoDiseno(item.destino, que),
          };
        }),
      };
    case "BANNERS":
      return {
        ...base,
        tipo,
        columnas: columnas(2),
        proporcion: uno(
          s.proporcion,
          ["ANCHA", "APAISADA", "CUADRADA", "VERTICAL"],
          "APAISADA",
          "la proporción",
        ),
        items: items(L.banners, "banners").map(({ item, que }) => ({
          imagen: imagen(item.imagen, true, que)!,
          titulo: texto(item.titulo, L.titulo, `el nombre de ${que}`),
          destino: destinoDiseno(item.destino, que),
        })),
      };
    case "PRODUCTOS":
      return {
        ...base,
        tipo,
        origen: origenProductos(s.origen),
        cantidad: entero(
          s.cantidad,
          L.productosMin,
          L.productosMax,
          10,
          "La cantidad de productos",
        ),
        modo: uno(
          s.modo,
          ["CARRUSEL", "GRILLA"],
          "CARRUSEL",
          "cómo se muestran",
        ),
        pasaSola: uno(
          s.pasaSola,
          ["NO", "LENTO", "NORMAL", "RAPIDO"],
          "NO",
          "si la fila se pasa sola",
        ),
        verTodos: siNo(s.verTodos, true),
      };
    case "IMAGEN_TEXTO": {
      const boton = esObjeto(s.boton)
        ? {
            texto: texto(
              s.boton.texto,
              L.textoCorto,
              `el botón de ${nombre}`,
              true,
            ),
            destino: destinoDiseno(s.boton.destino, `el botón de ${nombre}`),
          }
        : null;
      return {
        ...base,
        tipo,
        imagen: imagen(s.imagen, false, nombre),
        texto: texto(s.texto, L.texto, `el texto de ${nombre}`, false, true),
        lado: uno(
          s.lado,
          ["IZQUIERDA", "DERECHA"],
          "IZQUIERDA",
          "el lado de la imagen",
        ),
        boton,
      };
    }
    case "TEXTO": {
      const cuerpo = texto(
        s.texto,
        L.texto,
        `el texto de ${nombre}`,
        false,
        true,
      );
      // Sin título ni texto se guarda, pero el cliente no la ve.
      return {
        ...base,
        tipo,
        texto: cuerpo,
        alineacion: uno(
          s.alineacion,
          ["IZQUIERDA", "CENTRO"],
          "CENTRO",
          "la alineación",
        ),
      };
    }
    case "CATALOGO":
      return {
        ...base,
        tipo,
        filtros: siNo(s.filtros, true),
        destacadas: siNo(s.destacadas, true),
      };
    case "ESPACIO":
      return {
        ...base,
        tipo,
        alto: uno(s.alto, ["CHICO", "MEDIO", "GRANDE"], "MEDIO", "el alto"),
        linea: siNo(s.linea, false),
      };
  }
}

/**
 * Valida el documento que manda la gestión y lo devuelve limpio. Lo que falta
 * toma el valor de siempre; lo que está mal se rechaza con un mensaje.
 */
export function normalizarDiseno(valor: unknown): DisenoCatalogo {
  const d = objeto(valor, "el diseño");
  const secciones = lista(d.secciones, L.secciones, "secciones").map(seccion);
  const vistos = new Set<string>();
  for (const s of secciones) {
    if (vistos.has(s.id))
      throw new BadRequestException(
        "Hay dos secciones iguales: recargá el editor.",
      );
    vistos.add(s.id);
  }
  if (secciones.filter((s) => s.tipo === "CATALOGO").length > 1)
    throw new BadRequestException(
      "El catálogo completo va una sola vez en la página.",
    );
  return {
    version: 1,
    estilo: estilo(d.estilo),
    encabezado: encabezado(d.encabezado),
    secciones,
    paginaCatalogo: paginaCatalogo(d.paginaCatalogo),
    avisos: avisos(d.avisos),
  };
}

/** Lo que falta (diseños guardados antes) queda como siempre. */
function paginaCatalogo(valor: unknown): PaginaCatalogoDiseno {
  const p = esObjeto(valor) ? valor : {};
  const i = PAGINA_CATALOGO_INICIAL;
  const que = "la página Catálogo";
  return {
    carrusel: siNo(p.carrusel, i.carrusel),
    filtros: siNo(p.filtros, i.filtros),
    destacadas: siNo(p.destacadas, i.destacadas),
    altoCarrusel: uno(
      p.altoCarrusel,
      ["BAJO", "MEDIO", "ALTO"],
      i.altoCarrusel,
      `el alto del carrusel de ${que}`,
    ),
    titulo: texto(p.titulo, L.titulo, `el título de ${que}`),
    subtitulo: texto(p.subtitulo, L.subtitulo, `el subtítulo de ${que}`),
    textoBuscador: texto(
      p.textoBuscador,
      L.textoCorto,
      `el texto del buscador de ${que}`,
    ),
    tarjetas: uno(
      p.tarjetas,
      ["CHICAS", "NORMALES", "GRANDES"],
      i.tarjetas,
      `el tamaño de las tarjetas de ${que}`,
    ),
  };
}

function avisos(valor: unknown): AvisosDiseno {
  const a = esObjeto(valor) ? valor : {};
  return {
    visible: siNo(a.visible, AVISOS_INICIAL.visible),
    color: unoOColor(
      a.color,
      COLORES_BARRA,
      AVISOS_INICIAL.color,
      "el color de la franja de avisos",
    ),
    velocidad: uno(
      a.velocidad,
      ["LENTA", "NORMAL", "RAPIDA"],
      AVISOS_INICIAL.velocidad,
      "la velocidad de la franja de avisos",
    ),
    tamano: uno(
      a.tamano,
      ["CHICO", "NORMAL", "GRANDE"],
      AVISOS_INICIAL.tamano,
      "el tamaño de la letra de la franja de avisos",
    ),
  };
}

/** Lee lo guardado sin romper: si algo no valida (datos viejos), el inicial. */
export function leerDiseno(
  valor: unknown,
  nuevoId: () => string,
): DisenoCatalogo {
  try {
    return normalizarDiseno(valor);
  } catch {
    return disenoInicial(nuevoId);
  }
}

/** Ids de las imágenes que usa el diseño. */
export function imagenesDelDiseno(diseno: DisenoCatalogo): string[] {
  const usadas = new Set<string>();
  // Los íconos propios del menú.
  for (const m of diseno.encabezado.menu)
    if (m.imagenIcono) usadas.add(m.imagenIcono);
  for (const s of diseno.secciones) {
    if (s.fondoImagen) usadas.add(s.fondoImagen);
    if (s.tipo === "ACCESOS")
      for (const item of s.items)
        if (item.imagenIcono) usadas.add(item.imagenIcono);
    if (s.tipo === "MOSAICO" || s.tipo === "MARCAS" || s.tipo === "BANNERS")
      for (const item of s.items) if (item.imagen) usadas.add(item.imagen);
    if (s.tipo === "IMAGEN_TEXTO" && s.imagen) usadas.add(s.imagen);
  }
  return [...usadas];
}

/** Todos los destinos del diseño (para resolverlos de una vez). */
export function destinosDelDiseno(diseno: DisenoCatalogo): DestinoDiseno[] {
  const destinos: DestinoDiseno[] = diseno.encabezado.menu.map(
    (m) => m.destino,
  );
  for (const s of diseno.secciones) {
    if (
      s.tipo === "ACCESOS" ||
      s.tipo === "MOSAICO" ||
      s.tipo === "MARCAS" ||
      s.tipo === "BANNERS"
    )
      destinos.push(...s.items.map((i) => i.destino));
    if (s.tipo === "IMAGEN_TEXTO" && s.boton) destinos.push(s.boton.destino);
  }
  return destinos;
}

/** Ids por tipo que hay que buscar para saber si se ven. */
export function idsPorTipo(destinos: readonly DestinoDiseno[]) {
  const porTipo: Record<"LABORATORY" | "CATEGORY" | "PRODUCT", Set<string>> = {
    LABORATORY: new Set(),
    CATEGORY: new Set(),
    PRODUCT: new Set(),
  };
  for (const d of destinos)
    if (
      d &&
      (d.tipo === "LABORATORY" || d.tipo === "CATEGORY" || d.tipo === "PRODUCT")
    )
      for (const id of d.valores) porTipo[d.tipo].add(id);
  return {
    LABORATORY: [...porTipo.LABORATORY],
    CATEGORY: [...porTipo.CATEGORY],
    PRODUCT: [...porTipo.PRODUCT],
  };
}

// --- Lo que ve el cliente ----------------------------------------------------

export type ContextoPublicoDiseno = {
  /** "TIPO:id" → nombre, de lo que el cliente puede ver hoy. */
  nombres: ReadonlyMap<string, string>;
  hayOfertas: boolean;
  hayJuegos: boolean;
  productosHabilitado: boolean;
  /** Grupo del cliente que inició sesión. */
  grupo: string | null;
};

const NOMBRE_PAGINA: Record<PaginaDiseno, string> = {
  INICIO: "Inicio",
  CATALOGO: "Catálogo",
  OFERTAS: "Ofertas",
  PRODUCTOS: "Productos",
  JUEGOS: "Juegos",
  PEDIDOS: "Mis pedidos",
  CUENTA: "Mi cuenta",
  CARRITO: "Carrito",
};

/**
 * El destino como lo ve el cliente: sólo lo que todavía se ve (como los
 * banners de la Vitrina). Si no queda nada, no lleva a ningún lado.
 */
export function destinoPublico(
  destino: DestinoDiseno,
  contexto: ContextoPublicoDiseno,
): DestinoPublicoDiseno {
  if (!destino) return null;
  switch (destino.tipo) {
    case "OFFER":
    case "LABORATORY":
    case "CATEGORY":
    case "PRODUCT": {
      const visibles = destino.valores.filter((id) =>
        contexto.nombres.has(`${destino.tipo}:${id}`),
      );
      const etiqueta = etiquetaDeVarios(
        visibles.map((id) => contexto.nombres.get(`${destino.tipo}:${id}`)!),
      );
      return etiqueta
        ? {
            tipo: destino.tipo,
            valor: visibles[0] ?? null,
            valores: visibles,
            etiqueta,
          }
        : null;
    }
    case "ALL_OFFERS":
      return contexto.hayOfertas
        ? { tipo: "ALL_OFFERS", valor: null, valores: [], etiqueta: "Ofertas" }
        : null;
    case "SEARCH":
      return {
        tipo: "SEARCH",
        valor: destino.texto,
        valores: [],
        etiqueta: destino.texto,
      };
    case "PAGINA": {
      const hay =
        (destino.pagina !== "OFERTAS" || contexto.hayOfertas) &&
        (destino.pagina !== "JUEGOS" || contexto.hayJuegos) &&
        (destino.pagina !== "PRODUCTOS" || contexto.productosHabilitado);
      return hay
        ? {
            tipo: "PAGINA",
            pagina: destino.pagina,
            etiqueta: NOMBRE_PAGINA[destino.pagina],
          }
        : null;
    }
    case "TEXTO":
      return { ...destino, etiqueta: destino.titulo };
    case "ENLACE":
      return { ...destino, etiqueta: new URL(destino.url).hostname };
  }
}

/** La sección de productos ya sabe de dónde salen. */
export const origenCompleto = (origen: OrigenProductosDiseno) =>
  origen.tipo === "ALL_OFFERS" ||
  (origen.tipo === "SEARCH"
    ? Boolean(origen.texto)
    : origen.valores.length > 0);

/**
 * El diseño como lo ve un cliente: sin las secciones ocultas ni las de otros
 * grupos, con los destinos resueltos. No se mandan las secciones a medio
 * armar (sin elementos, sin texto, productos sin origen) ni una de "todas las
 * ofertas" sin ofertas vigentes.
 */
export function disenoPublico(
  diseno: DisenoCatalogo,
  contexto: ContextoPublicoDiseno,
): DisenoPublicoCatalogo {
  const resolver = <T extends { destino: DestinoDiseno }>(item: T) => ({
    ...item,
    destino: destinoPublico(item.destino, contexto),
  });
  const secciones: SeccionPublicaDiseno[] = [];
  for (const s of diseno.secciones) {
    if (!s.visible || !leTocaAlGrupo(s.grupos, contexto.grupo)) continue;
    // Lo que sólo sirve para editar no se manda al cliente.
    const { visible, grupos, ...resto } = s;
    void visible;
    void grupos;
    switch (resto.tipo) {
      case "ACCESOS":
      case "MOSAICO":
      case "MARCAS":
      case "BANNERS":
        if (!resto.items.length) break;
        secciones.push({
          ...resto,
          items: resto.items.map(resolver),
        } as SeccionPublicaDiseno);
        break;
      case "TEXTO":
        if (resto.titulo || resto.texto) secciones.push(resto);
        break;
      case "IMAGEN_TEXTO":
        if (!resto.imagen && !resto.titulo && !resto.texto) break;
        secciones.push({
          ...resto,
          boton: resto.boton ? resolver(resto.boton) : null,
        });
        break;
      case "PRODUCTOS":
        if (!origenCompleto(resto.origen)) break;
        if (resto.origen.tipo === "ALL_OFFERS" && !contexto.hayOfertas) break;
        secciones.push(resto);
        break;
      default:
        secciones.push(resto);
    }
  }
  return {
    estilo: diseno.estilo,
    encabezado: {
      ...diseno.encabezado,
      menu: diseno.encabezado.menu.map(resolver),
    },
    secciones,
    conCatalogo: secciones.some((s) => s.tipo === "CATALOGO"),
    paginaCatalogo: diseno.paginaCatalogo,
    avisos: diseno.avisos,
  };
}

// --- Imágenes ------------------------------------------------------------------

const TOPE_MEDIDA = 2400;

/**
 * Imagen que sube la farmacia para su diseño: JPEG, PNG o WebP en data URL
 * (PNG y WebP conservan la transparencia de los logos), hasta 400 KB. La
 * gestión la achica antes de subirla.
 */
export function imagenDeDiseno(dataUrl: string): {
  contenido: Buffer;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
} {
  const valor = dataUrl.trim();
  const tipo = /^data:image\/(jpeg|png|webp);base64,/.exec(valor)?.[1];
  if (!tipo) throw new BadRequestException("La imagen va en JPG, PNG o WebP.");
  if (tipo === "jpeg")
    return {
      contenido: decodificarJpeg(valor, {
        que: "La imagen",
        maxKb: Math.floor(L.pesoImagen / 1024),
        maxLargo: Math.ceil((L.pesoImagen * 4) / 3) + 40,
        maxAncho: TOPE_MEDIDA,
        maxAlto: TOPE_MEDIDA,
      }),
      mimeType: "image/jpeg",
    };
  const base64 = valor.slice(valor.indexOf(",") + 1);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))
    throw new BadRequestException("La imagen está dañada.");
  const contenido = Buffer.from(base64, "base64");
  if (contenido.length > L.pesoImagen)
    throw new BadRequestException(
      "La imagen es muy pesada: elegí una más chica.",
    );
  if (tipo === "png") {
    const firma = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (contenido.length < 24 || !contenido.subarray(0, 8).equals(firma))
      throw new BadRequestException("La imagen está dañada.");
    const ancho = contenido.readUInt32BE(16);
    const alto = contenido.readUInt32BE(20);
    if (!ancho || !alto || ancho > TOPE_MEDIDA || alto > TOPE_MEDIDA)
      throw new BadRequestException(
        `La imagen debe medir como máximo ${TOPE_MEDIDA} × ${TOPE_MEDIDA} píxeles.`,
      );
    return { contenido, mimeType: "image/png" };
  }
  if (
    contenido.length < 12 ||
    contenido.subarray(0, 4).toString("ascii") !== "RIFF" ||
    contenido.subarray(8, 12).toString("ascii") !== "WEBP"
  )
    throw new BadRequestException("La imagen está dañada.");
  return { contenido, mimeType: "image/webp" };
}

// --- Vista previa ------------------------------------------------------------

/** Se guarda el hash del código de la vista previa, nunca el código. */
export const hashDeVistaPrevia = (codigo: string) =>
  createHash("sha256").update(codigo).digest("hex");

/** Compara dos hashes sin dar pistas por el tiempo que tarda. */
export function mismoHash(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
