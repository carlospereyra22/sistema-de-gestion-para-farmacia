import type { CSSProperties } from "react";
import {
  contraste,
  leerPaleta,
  sugerirPaleta,
  type Paleta,
} from "@gestion/tema";
import type {
  ColorDiseno,
  ColoresDiseno,
  ColorPropioDiseno,
  DestinoPublicoDiseno,
  DisenoPublicoCatalogo,
  EncabezadoDiseno,
  EncuadreDiseno,
  EnlaceFijoDiseno,
  EstiloDiseno,
  FondoMenuDiseno,
  FondoSeccionDiseno,
  OrigenProductosDiseno,
  PaginaDiseno,
  PasaSolaDiseno,
  SeccionPublicaDiseno,
  TipografiaDiseno,
} from "@gestion/contracts";
import { ENLACES_DE_SIEMPRE_DISENO } from "@gestion/contracts";

import {
  filtrosDeDestino,
  paramsDeFiltros,
  SIN_FILTROS,
  type Filtros,
} from "./filtros";

/**
 * Diseño propio del catálogo (SISTEMA-139, "Opciones avanzadas"): cómo se
 * dibuja cada opción. Todos los colores salen de la paleta de la farmacia
 * (clases `teal`, `degrade` y `oferta`), nunca de hex sueltos: así siguen la
 * paleta y el modo oscuro.
 */

/**
 * Los colores del catálogo (SISTEMA-140): los de la farmacia o, si el diseño
 * tiene colores propios, ésos encima (los de los gráficos no se usan acá:
 * quedan los de la farmacia o los sugeridos para el principal propio).
 */
export function paletaDelCatalogo(
  paletaDeLaFarmacia: unknown,
  colores: ColoresDiseno | null | undefined,
): Paleta | null {
  const deLaFarmacia = leerPaleta(paletaDeLaFarmacia);
  if (!colores) return deLaFarmacia;
  return {
    ...(deLaFarmacia ?? sugerirPaleta(colores.principal)),
    ...colores,
  };
}

/** Un color elegido a mano (SISTEMA-140): "#1d4ed8". */
export const esColorPropio = (valor: string): valor is ColorPropioDiseno =>
  /^#[0-9a-f]{6}$/i.test(valor);

/** Sobre un color propio, ¿el texto se lee mejor en blanco que en negro? */
export const esOscuro = (hex: string) =>
  contraste(hex, "#ffffff") >= contraste(hex, "#0f172a");

/**
 * Cómo se pinta algo con un color de la paleta (clase) o propio (estilo en
 * línea, el único lugar del catálogo con colores sueltos: los eligió la
 * farmacia). `oscuro`: el texto va en blanco.
 */
export type Pintura = {
  clase: string;
  oscuro: boolean;
  estilo?: CSSProperties;
};

const propio = (hex: string, clase = ""): Pintura => {
  const oscuro = esOscuro(hex);
  return {
    clase: `${clase} ${oscuro ? "text-white" : "text-slate-900"}`.trim(),
    oscuro,
    estilo: { backgroundColor: hex },
  };
};

/** El fondo de una sección. */
export const fondoDeSeccion = (
  fondo: FondoSeccionDiseno | ColorPropioDiseno,
): Pintura => (esColorPropio(fondo) ? propio(fondo) : FONDO_SECCION[fondo]);

/** El color de una tarjeta del mosaico. */
export const colorDeTarjeta = (
  color: ColorDiseno | ColorPropioDiseno,
): Pintura =>
  esColorPropio(color)
    ? propio(color)
    : {
        clase: COLOR_TARJETA[color],
        oscuro: !["MARCA_CLARO", "ACENTO_CLARO", "BLANCO"].includes(color),
      };

/** Los detalles de un dibujo en blanco, del color que tiene atrás. */
export const DIBUJO_EN_BLANCO: Record<ColorDiseno, string> = {
  MARCA: "dibujo-en-marca",
  MARCA_CLARO: "",
  DEGRADE: "dibujo-en-marca",
  ACENTO: "dibujo-en-acento",
  ACENTO_CLARO: "",
  OSCURO: "dibujo-en-oscuro",
  BLANCO: "",
};

/** El mismo color, pleno y oscuro: "#dd9bc6" → un magenta. Null si es un gris. */
export function tonoIntenso(hex: string): string | null {
  const [r, g, b] = [1, 3, 5].map(
    (i) => parseInt(hex.slice(i, i + 2), 16) / 255,
  ) as [number, number, number];
  const max = Math.max(r, g, b);
  const croma = max - Math.min(r, g, b);
  if (croma < 0.06) return null;
  const tono =
    max === r
      ? ((g - b) / croma + 6) % 6
      : max === g
        ? (b - r) / croma + 2
        : (r - g) / croma + 4;
  return `hsl(${Math.round(tono * 60)} 55% 38%)`;
}

/**
 * Con qué color se dibuja donde falta una foto (SISTEMA-205, pedido del
 * usuario): sobre un fondo claro, el de la tarjeta bien pleno o el de la marca,
 * nunca el casi negro del texto; los detalles, en blanco. Sobre uno oscuro va
 * en blanco, como el texto, con los detalles del color de la tarjeta. `sobreClaro`: el dibujo va sobre un tinte
 * claro del color aunque el color sea oscuro.
 */
export function colorDelDibujo(
  color: ColorDiseno | ColorPropioDiseno,
  sobreClaro = false,
): { clase: string; estilo?: CSSProperties } {
  if (!sobreClaro && colorDeTarjeta(color).oscuro)
    return esColorPropio(color)
      ? {
          clase: "",
          estilo: { "--detalle-del-dibujo": color } as CSSProperties,
        }
      : { clase: DIBUJO_EN_BLANCO[color] };
  const intenso = esColorPropio(color) ? tonoIntenso(color) : null;
  if (intenso) return { clase: "dibujo-en-color", estilo: { color: intenso } };
  return {
    clase: `dibujo-en-color ${color.startsWith("ACENTO") ? "text-oferta-700" : "text-teal-700"}`,
  };
}

/** El color de la barra del menú. */
export const fondoDeMenu = (
  fondo: FondoMenuDiseno | ColorPropioDiseno,
): Pintura =>
  esColorPropio(fondo)
    ? { ...propio(fondo, "border-transparent"), clase: "border-transparent" }
    : FONDO_MENU[fondo];

/** Fondo de una sección. `oscuro`: el texto va en blanco. */
export const FONDO_SECCION: Record<
  FondoSeccionDiseno,
  { clase: string; oscuro: boolean }
> = {
  NINGUNO: { clase: "", oscuro: false },
  BLANCO: { clase: "bg-white", oscuro: false },
  SUAVE: { clase: "bg-teal-50", oscuro: false },
  MARCA: { clase: "bg-teal-700 text-white", oscuro: true },
  DEGRADE: {
    clase:
      "bg-gradient-to-r from-degrade-1 via-degrade-2 to-degrade-3 text-white",
    oscuro: true,
  },
  ACENTO: { clase: "bg-oferta-600 text-white", oscuro: true },
  OSCURO: { clase: "bg-slate-900 text-white", oscuro: true },
};

/** Color de una tarjeta del mosaico. */
export const COLOR_TARJETA: Record<ColorDiseno, string> = {
  MARCA: "bg-teal-700 text-white",
  MARCA_CLARO: "bg-teal-100 text-teal-900",
  DEGRADE:
    "bg-gradient-to-br from-degrade-1 via-degrade-2 to-degrade-3 text-white",
  ACENTO: "bg-oferta-600 text-white",
  ACENTO_CLARO: "bg-oferta-100 text-oferta-900",
  OSCURO: "bg-slate-800 text-white",
  BLANCO: "bg-white text-slate-900 ring-1 ring-slate-200",
};

export const ESPACIO_SECCION = {
  COMPACTO: "py-3 md:py-4",
  NORMAL: "py-6 md:py-8",
  AMPLIO: "py-10 md:py-14",
} as const;

export const ANCHO_CONTENIDO: Record<EstiloDiseno["anchoContenido"], string> = {
  ANGOSTO: "max-w-6xl",
  MEDIO: "max-w-[1440px]",
  ANCHO: "max-w-[1920px]",
  COMPLETO: "max-w-none",
};

/** Sólo la parte de la compu, para lo que ya trae su margen del celular. */
export const MARGEN_LATERAL_COMPU: Record<EstiloDiseno["margenes"], string> = {
  CHICOS: "lg:px-4",
  NORMALES: "lg:px-8",
  GRANDES: "lg:px-16",
};

/** Margen a los costados del contenido; Normales es el de siempre. */
export const MARGEN_LATERAL: Record<EstiloDiseno["margenes"], string> = {
  CHICOS: "px-3 lg:px-4",
  NORMALES: "px-4 lg:px-8",
  GRANDES: "px-4 lg:px-16",
};

/** Columnas del mosaico (en el celular, de a 2 o 3). */
export const COLUMNAS_MOSAICO: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-2 sm:grid-cols-3",
  4: "grid-cols-2 md:grid-cols-4",
  5: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5",
  6: "grid-cols-3 md:grid-cols-4 lg:grid-cols-6",
};

/**
 * Con un número impar de elementos en dos columnas, el último va al medio
 * (SISTEMA-140): solo, a la izquierda, dejaba un hueco. Cada clase vale
 * mientras la grilla tiene dos columnas; el ancho descuenta medio espacio
 * entre columnas (gap-3 en el celular, gap-4 desde md).
 */
export const ULTIMO_AL_MEDIO = {
  /** Siempre de a dos. */
  SIEMPRE:
    "[&>*:last-child:nth-child(odd)]:col-span-2 [&>*:last-child:nth-child(odd)]:justify-self-center [&>*:last-child:nth-child(odd)]:w-[calc(50%-0.375rem)] md:[&>*:last-child:nth-child(odd)]:w-[calc(50%-0.5rem)]",
  /** De a dos hasta sm (640 px). */
  SM: "max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 max-sm:[&>*:last-child:nth-child(odd)]:justify-self-center max-sm:[&>*:last-child:nth-child(odd)]:w-[calc(50%-0.375rem)]",
  /** De a dos hasta md (768 px). */
  MD: "max-md:[&>*:last-child:nth-child(odd)]:col-span-2 max-md:[&>*:last-child:nth-child(odd)]:justify-self-center max-md:[&>*:last-child:nth-child(odd)]:w-[calc(50%-0.375rem)]",
  /** De a dos hasta lg (1024 px). */
  LG: "max-lg:[&>*:last-child:nth-child(odd)]:col-span-2 max-lg:[&>*:last-child:nth-child(odd)]:justify-self-center max-md:[&>*:last-child:nth-child(odd)]:w-[calc(50%-0.375rem)] md:max-lg:[&>*:last-child:nth-child(odd)]:w-[calc(50%-0.5rem)]",
} as const;

/**
 * Accesos en el celular (SISTEMA-201): de a tres, con la última fila al medio;
 * de a dos, cinco accesos ocupaban media pantalla. Dos o cuatro quedan de a
 * dos, y en tarjeta también: llevan el texto al costado.
 */
export const accesosEnCelular = (cuantos: number, enTarjeta: boolean) =>
  enTarjeta || cuantos === 2 || cuantos === 4
    ? ULTIMO_AL_MEDIO.SM
    : "max-sm:flex max-sm:flex-wrap max-sm:justify-center max-sm:gap-x-2 max-sm:*:w-[calc((100%-1rem)/3)]";

const ACCESOS_POR_FILA = {
  2: "sm:max-lg:*:w-[calc((100%-0.75rem)/2)]",
  3: "sm:max-lg:*:w-[calc((100%-1.5rem)/3)]",
  4: "sm:max-lg:*:w-[calc((100%-2.25rem)/4)]",
  5: "sm:max-lg:*:w-[calc((100%-3rem)/5)]",
} as const;

/**
 * Accesos en la tableta (SISTEMA-194): los que entran cómodos por fila y, si
 * la última queda incompleta, al medio. Antes cinco accesos eran tres y dos
 * corridos a la izquierda. En tarjeta llevan el texto al costado y necesitan
 * más ancho.
 */
export function accesosEnTableta(cuantos: number, enTarjeta: boolean): string {
  const porFila = enTarjeta
    ? cuantos === 2 || cuantos === 4
      ? 2
      : 3
    : cuantos === 5 || cuantos > 8
      ? 5
      : cuantos === 4 || cuantos > 6
        ? 4
        : 3;
  return `sm:max-lg:flex sm:max-lg:flex-wrap sm:max-lg:justify-center ${ACCESOS_POR_FILA[porFila]}`;
}

/** El último al medio según las columnas del mosaico (ver arriba). */
export const MEDIO_MOSAICO: Record<number, string> = {
  2: ULTIMO_AL_MEDIO.SIEMPRE,
  3: ULTIMO_AL_MEDIO.SM,
  4: ULTIMO_AL_MEDIO.MD,
  5: ULTIMO_AL_MEDIO.SM,
};

/** El último al medio según las columnas de la grilla de banners. */
export const MEDIO_BANNERS: Record<number, string> = {
  4: ULTIMO_AL_MEDIO.LG,
  5: ULTIMO_AL_MEDIO.MD,
  6: ULTIMO_AL_MEDIO.MD,
};

/** A qué velocidad pasa sola una fila de banners en el celular (SISTEMA-201). */
export const pasaSolaEnCelular = ({
  pasaSola,
  pasaSolaCelular,
}: {
  pasaSola?: PasaSolaDiseno;
  pasaSolaCelular?: PasaSolaDiseno;
}): PasaSolaDiseno =>
  pasaSolaCelular ?? (!pasaSola || pasaSola === "NO" ? "NORMAL" : pasaSola);

/** Columnas de una grilla de banners (en el celular, uno abajo del otro). */
export const COLUMNAS_BANNERS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-3",
  4: "grid-cols-2 lg:grid-cols-4",
  5: "grid-cols-2 md:grid-cols-3 lg:grid-cols-5",
  6: "grid-cols-2 md:grid-cols-3 lg:grid-cols-6",
};

/**
 * Banners en fila que se desliza (SISTEMA-189): cuántos entran según las
 * columnas elegidas para la compu. Siempre asoma el que sigue.
 */
export const FILA_BANNERS: Record<number, string> = {
  1: "auto-cols-[92%] md:auto-cols-[100%]",
  2: "auto-cols-[86%] sm:auto-cols-[calc((100%-1*var(--sep))/2)]",
  3: "auto-cols-[78%] sm:auto-cols-[48%] lg:auto-cols-[calc((100%-2*var(--sep))/3)]",
  4: "auto-cols-[62%] sm:auto-cols-[40%] md:auto-cols-[31%] lg:auto-cols-[calc((100%-3*var(--sep))/4)]",
  5: "auto-cols-[56%] sm:auto-cols-[38%] md:auto-cols-[29%] lg:auto-cols-[calc((100%-4*var(--sep))/5)]",
  6: "auto-cols-[46%] sm:auto-cols-[31%] md:auto-cols-[23%] lg:auto-cols-[calc((100%-5*var(--sep))/6)]",
};

export const PROPORCION_BANNER = {
  ANCHA: "aspect-[3/1]",
  /** Franja finita, para dos promos pegadas (SISTEMA-189). */
  FRANJA: "aspect-[6/1]",
  APAISADA: "aspect-[16/10]",
  /** Como una tarjeta de banco: las promos con cada medio de pago. */
  TARJETA: "aspect-[3/2]",
  CUADRADA: "aspect-square",
  VERTICAL: "aspect-[3/4]",
} as const;

/**
 * Los enlaces fijos que la farmacia sacó de la barra (SISTEMA-143). Sin
 * diseño propio se ven todos; los diseños de antes, según la llave
 * "Enlaces de siempre".
 */
export function enlacesOcultos(
  encabezado:
    Pick<EncabezadoDiseno, "enlacesDeSiempre" | "enlacesOcultos"> | undefined,
): ReadonlySet<EnlaceFijoDiseno> {
  if (!encabezado) return new Set();
  if (encabezado.enlacesOcultos) return new Set(encabezado.enlacesOcultos);
  return new Set(encabezado.enlacesDeSiempre ? [] : ENLACES_DE_SIEMPRE_DISENO);
}

/**
 * Cómo entra la foto en la tarjeta del mosaico: recortada dejando arriba, el
 * centro o abajo, o entera sin recortar (las de antes, al centro).
 */
export const ENCUADRE_IMAGEN: Record<EncuadreDiseno, string> = {
  ARRIBA: "object-cover object-top",
  CENTRO: "object-cover object-center",
  ABAJO: "object-cover object-bottom",
  ENTERA: "object-contain",
};

export const FORMA_MOSAICO = {
  CUADRADO: "aspect-square rounded-2xl",
  VERTICAL: "aspect-[3/4] rounded-2xl",
  APAISADO: "aspect-[4/3] rounded-2xl",
  PANORAMICO: "aspect-[16/9] rounded-2xl",
  BOTON: "min-h-16 rounded-2xl md:min-h-20",
  CIRCULO: "aspect-square rounded-full",
} as const;

export const ALTO_CARRUSEL = {
  BAJO: "aspect-[4/1]",
  MEDIO: "aspect-[3/1]",
  ALTO: "aspect-[12/5]",
} as const;

/**
 * Columnas de la grilla de productos según el tamaño de tarjeta que elige la
 * farmacia para la página Catálogo (SISTEMA-139). Salen del ancho de la
 * grilla (container query), no de la pantalla.
 */
export const COLUMNAS_PRODUCTOS = {
  CHICAS:
    "grid-cols-2 @min-[30rem]:grid-cols-3 @min-[42rem]:grid-cols-4 @min-[54rem]:grid-cols-5 @min-[66rem]:grid-cols-6 @min-[80rem]:grid-cols-7",
  NORMALES:
    "grid-cols-2 @min-[36rem]:grid-cols-3 @min-[50rem]:grid-cols-4 @min-[64rem]:grid-cols-5 @min-[82rem]:grid-cols-6",
  GRANDES:
    "grid-cols-1 min-[24rem]:grid-cols-2 @min-[44rem]:grid-cols-3 @min-[62rem]:grid-cols-4 @min-[82rem]:grid-cols-5",
} as const;

export const ALTO_ESPACIO = {
  CHICO: "h-4",
  MEDIO: "h-10",
  GRANDE: "h-20",
} as const;

const FUENTES: Record<TipografiaDiseno, string> = {
  INTER: '"Inter Variable", Inter, ui-sans-serif, system-ui, sans-serif',
  MONTSERRAT: '"Montserrat Variable", Montserrat, ui-sans-serif, sans-serif',
  NUNITO: '"Nunito Variable", Nunito, ui-rounded, ui-sans-serif, sans-serif',
  POPPINS: "Poppins, ui-sans-serif, system-ui, sans-serif",
  PLAYFAIR: '"Playfair Display Variable", Georgia, ui-serif, serif',
  ROBOTO_CONDENSADA:
    '"Roboto Condensed Variable", "Arial Narrow", ui-sans-serif, sans-serif',
};

/** Radios de Tailwind según las esquinas elegidas. */
const RADIOS: Record<EstiloDiseno["esquinas"], Record<string, string>> = {
  RECTAS: {
    "--radius-md": "0.25rem",
    "--radius-lg": "0.25rem",
    "--radius-xl": "0.375rem",
    "--radius-2xl": "0.5rem",
    "--radius-3xl": "0.625rem",
  },
  SUAVES: {},
  REDONDEADAS: {
    "--radius-md": "0.625rem",
    "--radius-lg": "0.875rem",
    "--radius-xl": "1.125rem",
    "--radius-2xl": "1.5rem",
    "--radius-3xl": "2rem",
  },
};

const FONDOS_PAGINA: Record<EstiloDiseno["fondo"], string> = {
  GRIS: "var(--color-slate-50)",
  BLANCO: "var(--color-white)",
  MARCA: "var(--color-teal-50)",
};

/**
 * Variables CSS del estilo, para el `<html>`: tipografías, esquinas y fondo.
 * Las tarjetas y los títulos se eligen con `data-*` (index.css).
 */
export function variablesDeEstilo(
  estilo: EstiloDiseno,
): Record<string, string> {
  return {
    "--font-sans": FUENTES[estilo.tipografia],
    "--fuente-titulos": FUENTES[estilo.tipografiaTitulos],
    "--fondo-catalogo": FONDOS_PAGINA[estilo.fondo],
    ...RADIOS[estilo.esquinas],
  };
}

/** Variables que puede haber dejado un diseño (para sacarlas al cambiar). */
export const VARIABLES_DE_ESTILO = [
  "--font-sans",
  "--fuente-titulos",
  "--fondo-catalogo",
  "--radius-md",
  "--radius-lg",
  "--radius-xl",
  "--radius-2xl",
  "--radius-3xl",
];

/** Dirección de una página del catálogo. */
export function rutaDePagina(
  slug: string,
  pagina: PaginaDiseno,
  /** El inicio tiene el catálogo con filtros: "Catálogo" va ahí. */
  conCatalogo: boolean,
): string {
  const raiz = `/${slug}`;
  switch (pagina) {
    case "INICIO":
      return raiz;
    case "CATALOGO":
      return conCatalogo ? raiz : `${raiz}/buscar`;
    case "OFERTAS":
      return `${raiz}/ofertas`;
    case "PRODUCTOS":
      return `${raiz}/productos`;
    case "JUEGOS":
      return `${raiz}/juegos`;
    case "PEDIDOS":
      return `${raiz}/pedidos`;
    case "CUENTA":
      return `${raiz}/cuenta`;
    case "CARRITO":
      return `${raiz}/carrito`;
  }
}

/** Qué hacer al tocar un elemento con destino. */
export type AccionDestino =
  | { tipo: "IR"; ruta: string }
  | { tipo: "FILTRAR"; filtros: Filtros }
  | { tipo: "PRODUCTO"; id: string; nombre: string }
  | { tipo: "TEXTO"; titulo: string; texto: string }
  | { tipo: "ENLACE"; url: string }
  | null;

export function accionDeDestino(
  slug: string,
  destino: DestinoPublicoDiseno,
  conCatalogo: boolean,
): AccionDestino {
  if (!destino) return null;
  switch (destino.tipo) {
    case "PAGINA":
      // Con el catálogo en el inicio, baja hasta él: ir a la misma página no
      // hacía nada (SISTEMA-204).
      if (destino.pagina === "CATALOGO" && conCatalogo)
        return { tipo: "FILTRAR", filtros: SIN_FILTROS };
      return {
        tipo: "IR",
        ruta: rutaDePagina(slug, destino.pagina, conCatalogo),
      };
    case "TEXTO":
      return { tipo: "TEXTO", titulo: destino.titulo, texto: destino.texto };
    case "ENLACE":
      return { tipo: "ENLACE", url: destino.url };
    case "ALL_OFFERS":
      return { tipo: "IR", ruta: `/${slug}/ofertas` };
    case "PRODUCT":
      // Uno solo abre su ficha; varios, la lista (como los banners).
      if (destino.valores.length <= 1 && destino.valor)
        return {
          tipo: "PRODUCTO",
          id: destino.valor,
          nombre: destino.etiqueta,
        };
      return { tipo: "FILTRAR", filtros: filtrosDeDestino(destino) };
    default:
      return { tipo: "FILTRAR", filtros: filtrosDeDestino(destino) };
  }
}

/** Dirección del catálogo con esos filtros (el inicio o /buscar). */
export function rutaConFiltros(
  slug: string,
  filtros: Filtros,
  conCatalogo: boolean,
): string {
  const consulta = paramsDeFiltros(filtros).toString();
  const base = conCatalogo ? `/${slug}` : `/${slug}/buscar`;
  return consulta ? `${base}?${consulta}` : base;
}

/** Los filtros de una sección de productos, para pedirlos y para "Ver todos". */
export function filtrosDeOrigen(origen: OrigenProductosDiseno): {
  filtros: Filtros;
  soloOfertas: boolean;
} {
  switch (origen.tipo) {
    case "ALL_OFFERS":
      return { filtros: SIN_FILTROS, soloOfertas: true };
    case "SEARCH":
      return {
        filtros: { ...SIN_FILTROS, q: origen.texto },
        soloOfertas: false,
      };
    default:
      return {
        filtros: filtrosDeDestino({
          tipo: origen.tipo,
          valor: origen.valores[0] ?? null,
          valores: origen.valores,
        }),
        soloOfertas: false,
      };
  }
}

type SeccionDeProductos = Extract<SeccionPublicaDiseno, { tipo: "PRODUCTOS" }>;

/**
 * Hay ofertas vigentes pero ninguno de sus productos se puede mostrar (sin
 * stock): la vidriera de ofertas pasa a mostrar los productos (SISTEMA-204).
 * Sin ofertas vigentes ya lo resuelve la API. Null: la sección no se ve,
 * porque los productos ya están en el inicio.
 */
export function vidrieraSinOfertas(
  seccion: SeccionDeProductos,
  diseno: Pick<DisenoPublicoCatalogo, "conCatalogo" | "secciones">,
): SeccionDeProductos | null {
  const primera = diseno.secciones.find(
    (s) => s.tipo === "PRODUCTOS" && s.origen.tipo === "ALL_OFFERS",
  );
  if (diseno.conCatalogo || primera?.id !== seccion.id) return null;
  if (seccion.origen.tipo !== "ALL_OFFERS") return null;
  return {
    ...seccion,
    origen: { tipo: "SEARCH", texto: "" },
    titulo: seccion.titulo ? "Nuestros productos" : "",
    subtitulo: "",
    etiqueta: "",
    banner: seccion.banner
      ? {
          ...seccion.banner,
          imagen: null,
          titulo: "Conocé nuestros productos",
          destino: { tipo: "PAGINA", pagina: "CATALOGO", etiqueta: "Catálogo" },
        }
      : null,
  };
}

/** Separa un texto largo en párrafos (renglón en blanco de por medio). */
export const parrafos = (texto: string) =>
  texto
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

/** Id del catálogo con filtros dentro del inicio: los destinos bajan hasta ahí. */
export const ID_CATALOGO = "catalogo-completo";

/** Baja hasta el catálogo del inicio, debajo del encabezado fijo. */
export function bajarAlCatalogo() {
  window.setTimeout(() => {
    const catalogo = document.getElementById(ID_CATALOGO);
    if (!catalogo) return;
    const y = catalogo.getBoundingClientRect().top + window.scrollY - 72;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  }, 50);
}

/**
 * Color de la barra del menú del encabezado (SISTEMA-139). `oscuro`: los
 * enlaces van en blanco.
 */
export const FONDO_MENU: Record<
  FondoMenuDiseno,
  { clase: string; oscuro: boolean }
> = {
  BLANCO: { clase: "border-slate-200/80 bg-white", oscuro: false },
  SUAVE: { clase: "border-teal-100 bg-teal-50", oscuro: false },
  MARCA: { clase: "border-transparent bg-teal-700", oscuro: true },
  DEGRADE: {
    clase:
      "border-transparent bg-gradient-to-r from-degrade-1 via-degrade-2 to-degrade-3",
    oscuro: true,
  },
  ACENTO: { clase: "border-transparent bg-oferta-600", oscuro: true },
  OSCURO: { clase: "border-transparent bg-slate-900", oscuro: true },
};
