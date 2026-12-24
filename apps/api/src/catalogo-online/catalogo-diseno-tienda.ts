import { BadRequestException } from "@nestjs/common";
import {
  COLORES_DISENO,
  LIMITES_DISENO,
  type BannerDiseno,
  type BarraSuperiorDiseno,
  type DestinoDiseno,
  type DestinoPublicoDiseno,
  type DisenoCatalogo,
  type DisenoPublicoCatalogo,
  type EncabezadoDiseno,
  type AvanceDiseno,
  type PasaSolaDiseno,
  type PieDiseno,
  type RedesDiseno,
  type TarjetaProductoDiseno,
  type VentanaEntradaDiseno,
} from "@gestion/contracts";

import { SEPARACIONES_AVISO } from "./catalogo-banners";
import {
  boton,
  COLORES_BARRA,
  destinoDiseno,
  enlaces,
  entero,
  esObjeto,
  imagen,
  lista,
  objeto,
  siNo,
  texto,
  uno,
  unoOColor,
} from "./catalogo-diseno-piezas";

/**
 * Lo que sumó SISTEMA-189 al diseño del catálogo (barra de arriba, redes, pie,
 * ventana de entrada, tarjeta de producto y opciones de las secciones).
 *
 * Todo es opcional: lo que no viene no se agrega, así los diseños de antes
 * quedan igual y el catálogo los muestra como siempre.
 */

const L = LIMITES_DISENO;
type Objeto = Record<string, unknown>;

/** Una llave de sí o no, sólo si vino. */
export const llave = <K extends string>(
  o: Objeto,
  clave: K,
): { [P in K]?: boolean } =>
  (typeof o[clave] === "boolean" ? { [clave]: o[clave] } : {}) as {
    [P in K]?: boolean;
  };

const colorDeBarra = (valor: unknown, porDefecto: "SUAVE" | "OSCURO") =>
  unoOColor(valor, COLORES_BARRA, porDefecto, "el color");

// --- Secciones -----------------------------------------------------------------

export function tarjetaProducto(t: Objeto): TarjetaProductoDiseno {
  const cuotas = entero(
    t.cuotas,
    0,
    L.cuotas,
    0,
    "La cantidad de cuotas de la tarjeta",
  );
  return {
    alineacion: uno(
      t.alineacion,
      ["IZQUIERDA", "CENTRO"],
      "IZQUIERDA",
      "la alineación de la tarjeta",
    ),
    comprar: uno(
      t.comprar,
      ["AGREGAR", "CANTIDAD"],
      "AGREGAR",
      "cómo se compra desde la tarjeta",
    ),
    textoBoton: texto(t.textoBoton, 20, "el botón de la tarjeta"),
    descuento: uno(
      t.descuento,
      ["SUAVE", "SOLIDO"],
      "SUAVE",
      "la etiqueta del descuento",
    ),
    // Una sola cuota no es un plan: no se muestra.
    cuotas: cuotas < 2 ? 0 : cuotas,
    textoCuotas: texto(t.textoCuotas, L.textoCorto, "el texto de las cuotas"),
    colorCuotas: colorDeBarra(t.colorCuotas, "SUAVE"),
    sinImpuestos: siNo(t.sinImpuestos, false),
  };
}

export function encabezadoDeTienda(e: Objeto): Partial<EncabezadoDiseno> {
  return {
    ...(e.tamanoLogo === undefined
      ? {}
      : {
          tamanoLogo: uno<"NORMAL" | "GRANDE">(
            e.tamanoLogo,
            ["NORMAL", "GRANDE"],
            "NORMAL",
            "el tamaño del logo",
          ),
        }),
    ...(e.buscador === undefined
      ? {}
      : {
          buscador: uno<"REDONDO" | "BOTON">(
            e.buscador,
            ["REDONDO", "BOTON"],
            "REDONDO",
            "la forma del buscador",
          ),
        }),
    ...(e.textoBuscador === undefined
      ? {}
      : {
          textoBuscador: texto(
            e.textoBuscador,
            L.textoCorto,
            "el texto del buscador",
          ),
        }),
    ...(esObjeto(e.categorias)
      ? {
          categorias: {
            visible: siNo(e.categorias.visible, false),
            texto: texto(
              e.categorias.texto,
              L.textoCorto,
              "el texto de la pestaña de categorías",
            ),
          },
        }
      : {}),
    ...llave(e, "mayusculas"),
    ...llave(e, "anchoCompleto"),
    ...llave(e, "iconosPlenos"),
  };
}

/** Un banner: con su imagen o, sin ella, su título sobre un color. */
export function banner(item: Objeto, que: string): BannerDiseno {
  const titulo = texto(item.titulo, L.titulo, `el título de ${que}`);
  const foto = imagen(item.imagen, false, que) ?? "";
  if (!foto && !titulo)
    throw new BadRequestException(`Poné un título o una imagen en ${que}.`);
  const detalle = texto(item.detalle, L.titulo, `el detalle de ${que}`);
  const legal = texto(
    item.legal,
    L.texto,
    `las bases y condiciones de ${que}`,
    false,
    true,
  );
  return {
    imagen: foto,
    titulo,
    destino: destinoDiseno(item.destino, que),
    ...(detalle ? { detalle } : {}),
    ...(item.color === undefined
      ? {}
      : { color: unoOColor(item.color, COLORES_DISENO, "MARCA", "el color") }),
    ...(legal ? { legal } : {}),
  };
}

const avance = (s: Objeto) =>
  s.avance === undefined
    ? {}
    : {
        avance: uno<AvanceDiseno>(
          s.avance,
          ["UNO", "PANTALLA"],
          "UNO",
          "cómo avanza la fila",
        ),
      };

export function bannersDeTienda(s: Objeto, nombre: string) {
  const suelto = boton(s.boton, `el botón de ${nombre}`);
  return {
    ...(s.modo === undefined
      ? {}
      : {
          modo: uno<"GRILLA" | "CARRUSEL">(
            s.modo,
            ["GRILLA", "CARRUSEL"],
            "GRILLA",
            "cómo se muestran",
          ),
        }),
    ...(s.pasaSola === undefined
      ? {}
      : {
          pasaSola: uno<PasaSolaDiseno>(
            s.pasaSola,
            ["NO", "LENTO", "NORMAL", "RAPIDO"],
            "NO",
            "si la fila se pasa sola",
          ),
        }),
    ...(s.pasaSolaCelular === undefined
      ? {}
      : {
          pasaSolaCelular: uno<PasaSolaDiseno>(
            s.pasaSolaCelular,
            ["NO", "LENTO", "NORMAL", "RAPIDO"],
            "NORMAL",
            "si la fila se pasa sola en el celular",
          ),
        }),
    ...(s.separacion === undefined
      ? {}
      : {
          separacion: uno<"NORMAL" | "PEGADOS">(
            s.separacion,
            ["NORMAL", "PEGADOS"],
            "NORMAL",
            "la separación",
          ),
        }),
    ...avance(s),
    ...llave(s, "borde"),
    ...(suelto ? { boton: suelto } : {}),
  };
}

export function productosDeTienda(s: Objeto, nombre: string) {
  const que = `el banner de ${nombre}`;
  const etiqueta = texto(s.etiqueta, 30, `el cartelito de ${nombre}`);
  const alCostado = () => {
    const b = objeto(s.banner, que);
    const titulo = texto(b.titulo, L.titulo, `el título de ${que}`);
    const foto = imagen(b.imagen, false, que);
    if (!titulo && !foto)
      throw new BadRequestException(`Poné un título o una imagen en ${que}.`);
    return {
      imagen: foto,
      titulo,
      destino: destinoDiseno(b.destino, que),
      lado: uno(
        b.lado,
        ["IZQUIERDA", "DERECHA"],
        "IZQUIERDA",
        `el lado de ${que}`,
      ),
    };
  };
  return {
    ...(s.banner ? { banner: alCostado() } : {}),
    ...avance(s),
    ...llave(s, "puntos"),
    ...(etiqueta ? { etiqueta } : {}),
  };
}

// --- Barra de arriba, redes, ventana y pie ---------------------------------------

/** Cada red, sólo de su sitio: el ícono no puede llevar a cualquier lado. */
const SITIO_DE_LA_RED: Record<keyof RedesDiseno, readonly string[]> = {
  facebook: ["facebook.com", "fb.com"],
  instagram: ["instagram.com"],
  tiktok: ["tiktok.com"],
  youtube: ["youtube.com", "youtu.be"],
};
const NOMBRE_DE_LA_RED: Record<keyof RedesDiseno, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
};

function redes(valor: Objeto): RedesDiseno {
  const leer = (red: keyof RedesDiseno) => {
    const nombre = NOMBRE_DE_LA_RED[red];
    const url = texto(valor[red], L.url, `la dirección de ${nombre}`);
    if (!url) return "";
    let valida = false;
    try {
      const { protocol, hostname } = new URL(url);
      valida =
        protocol === "https:" &&
        SITIO_DE_LA_RED[red].some(
          (sitio) => hostname === sitio || hostname.endsWith(`.${sitio}`),
        );
    } catch {
      valida = false;
    }
    if (!valida)
      throw new BadRequestException(
        `La dirección de ${nombre} tiene que ser la de tu página en ${SITIO_DE_LA_RED[red][0]}, empezando con https://`,
      );
    return url;
  };
  return {
    facebook: leer("facebook"),
    instagram: leer("instagram"),
    tiktok: leer("tiktok"),
    youtube: leer("youtube"),
  };
}

function barraSuperior(b: Objeto): BarraSuperiorDiseno {
  return {
    visible: siNo(b.visible, false),
    color: colorDeBarra(b.color, "OSCURO"),
    texto: texto(b.texto, L.titulo, "el texto de la barra de arriba"),
    promo: texto(b.promo, L.titulo, "la promo de la barra de arriba"),
    destino: destinoDiseno(b.destino, "la promo de la barra de arriba"),
    redes: siNo(b.redes, true),
    // Lo que no se eligió no se agrega: los diseños de antes quedan igual.
    ...(b.movimiento
      ? {
          movimiento: uno<NonNullable<BarraSuperiorDiseno["movimiento"]>>(
            b.movimiento,
            ["LENTA", "NORMAL", "RAPIDA"],
            "NORMAL",
            "la velocidad de la barra de arriba",
          ),
        }
      : {}),
    ...(b.separacion
      ? {
          separacion: uno(
            b.separacion,
            SEPARACIONES_AVISO,
            "NORMAL",
            "la separación de la barra de arriba",
          ),
        }
      : {}),
    ...(b.tamano
      ? {
          tamano: uno<NonNullable<BarraSuperiorDiseno["tamano"]>>(
            b.tamano,
            ["CHICO", "NORMAL", "GRANDE"],
            "NORMAL",
            "el tamaño de la letra de la barra de arriba",
          ),
        }
      : {}),
  };
}

function ventanaEntrada(v: Objeto): VentanaEntradaDiseno {
  const que = "la ventana de entrada";
  return {
    visible: siNo(v.visible, false),
    imagen: imagen(v.imagen, false, que),
    titulo: texto(v.titulo, L.titulo, `el título de ${que}`),
    texto: texto(v.texto, L.texto, `el texto de ${que}`, false, true),
    boton: boton(v.boton, `el botón de ${que}`),
    cada: uno(v.cada, ["VISITA", "DIA"], "DIA", `cada cuánto sale ${que}`),
  };
}

const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function pie(p: Objeto): PieDiseno {
  const novedades = esObjeto(p.novedades) ? p.novedades : {};
  const contacto = esObjeto(p.contacto) ? p.contacto : {};
  const mail = texto(contacto.mail, 120, "el mail del pie").toLowerCase();
  if (mail && !MAIL.test(mail))
    throw new BadRequestException("Revisá el mail del pie.");
  return {
    visible: siNo(p.visible, false),
    color: colorDeBarra(p.color, "OSCURO"),
    novedades: {
      visible: siNo(novedades.visible, false),
      texto: texto(novedades.texto, L.subtitulo, "el texto de novedades"),
      color: colorDeBarra(novedades.color, "SUAVE"),
    },
    redes: siNo(p.redes, true),
    columnas: lista(p.columnas, L.columnasPie, "columnas en el pie").map(
      (columna, n) => {
        const que = `la columna ${n + 1} del pie`;
        const c = objeto(columna, que);
        return {
          titulo: texto(c.titulo, L.textoCorto, `el título de ${que}`),
          enlaces: enlaces(c.enlaces, L.enlacesPie, que),
        };
      },
    ),
    contacto: {
      visible: siNo(contacto.visible, true),
      titulo: texto(contacto.titulo, L.textoCorto, "el título del contacto"),
      nombre: texto(contacto.nombre, L.titulo, "el nombre del contacto"),
      mail,
      horario: texto(contacto.horario, L.subtitulo, "el horario del contacto"),
    },
    logos: lista(p.logos, L.gruposLogos, "grupos de logos en el pie").map(
      (grupo, n) => {
        const que = `los logos ${n + 1} del pie`;
        const g = objeto(grupo, que);
        return {
          titulo: texto(g.titulo, L.textoCorto, `el título de ${que}`),
          items: lista(g.items, L.logosPie, `logos en ${que}`).map(
            (item, i) => {
              const cual = `el logo ${i + 1} de ${que}`;
              const l = objeto(item, cual);
              return {
                imagen: imagen(l.imagen, true, cual)!,
                nombre: texto(l.nombre, L.textoCorto, `el nombre de ${cual}`),
                destino: destinoDiseno(l.destino, cual),
              };
            },
          ),
        };
      },
    ),
    arrepentimiento: siNo(p.arrepentimiento, false),
    legal: texto(p.legal, L.legal, "el texto legal del pie"),
  };
}

/** Lo que rodea a la página: sólo las partes que vinieron. */
export function marcoDeTienda(
  d: Objeto,
): Pick<
  DisenoCatalogo,
  "redes" | "barraSuperior" | "ventanaEntrada" | "pie" | "botonSubir"
> {
  return {
    ...(esObjeto(d.redes) ? { redes: redes(d.redes) } : {}),
    ...(esObjeto(d.barraSuperior)
      ? { barraSuperior: barraSuperior(d.barraSuperior) }
      : {}),
    ...(esObjeto(d.ventanaEntrada)
      ? { ventanaEntrada: ventanaEntrada(d.ventanaEntrada) }
      : {}),
    ...(esObjeto(d.pie) ? { pie: pie(d.pie) } : {}),
    ...llave(d, "botonSubir"),
  };
}

type Resolver = <T extends { destino: DestinoDiseno }>(
  item: T,
) => Omit<T, "destino"> & { destino: DestinoPublicoDiseno };

/**
 * Lo que rodea a la página como lo ve el cliente: lo apagado o vacío no se
 * manda.
 */
export function marcoPublico(
  diseno: DisenoCatalogo,
  resolver: Resolver,
): Pick<
  DisenoPublicoCatalogo,
  "redes" | "barraSuperior" | "ventanaEntrada" | "pie" | "botonSubir"
> {
  const { redes: r, barraSuperior: b, ventanaEntrada: v, pie: p } = diseno;
  return {
    ...(r && Object.values(r).some(Boolean) ? { redes: r } : {}),
    ...(b?.visible ? { barraSuperior: resolver(b) } : {}),
    ...(v?.visible && (v.imagen || v.titulo || v.texto)
      ? {
          ventanaEntrada: { ...v, boton: v.boton ? resolver(v.boton) : null },
        }
      : {}),
    ...(p?.visible
      ? {
          pie: {
            ...p,
            columnas: p.columnas
              .filter((c) => c.titulo || c.enlaces.length)
              .map((c) => ({ ...c, enlaces: c.enlaces.map(resolver) })),
            logos: p.logos
              .filter((g) => g.items.length)
              .map((g) => ({ ...g, items: g.items.map(resolver) })),
          },
        }
      : {}),
    ...(diseno.botonSubir === undefined
      ? {}
      : { botonSubir: diseno.botonSubir }),
  };
}
