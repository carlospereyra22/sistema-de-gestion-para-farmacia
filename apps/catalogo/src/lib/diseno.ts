import type {
  ColorDiseno,
  DestinoPublicoDiseno,
  EstiloDiseno,
  FondoMenuDiseno,
  FondoSeccionDiseno,
  OrigenProductosDiseno,
  PaginaDiseno,
  TipografiaDiseno,
} from "@gestion/contracts";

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

/** Columnas de una grilla de banners (en el celular, uno abajo del otro). */
export const COLUMNAS_BANNERS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-3",
  4: "grid-cols-2 lg:grid-cols-4",
  5: "grid-cols-2 md:grid-cols-3 lg:grid-cols-5",
  6: "grid-cols-2 md:grid-cols-3 lg:grid-cols-6",
};

export const PROPORCION_BANNER = {
  ANCHA: "aspect-[3/1]",
  APAISADA: "aspect-[16/10]",
  CUADRADA: "aspect-square",
  VERTICAL: "aspect-[3/4]",
} as const;

export const FORMA_MOSAICO = {
  CUADRADO: "aspect-square rounded-2xl",
  VERTICAL: "aspect-[3/4] rounded-2xl",
  APAISADO: "aspect-[4/3] rounded-2xl",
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
