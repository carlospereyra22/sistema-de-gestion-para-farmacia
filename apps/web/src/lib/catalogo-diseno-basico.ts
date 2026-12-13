import type { DisenoCatalogo, SeccionDiseno } from "@gestion/contracts";

/** Una sección sin su id (se le pone uno nuevo cada vez que se usa). */
type SinId<T> = T extends unknown ? Omit<T, "id"> : never;

const seccion = () => ({
  visible: true,
  grupos: [] as string[],
  titulo: "",
  subtitulo: "",
  fondo: "NINGUNO" as const,
  espacio: "NORMAL" as const,
  ancho: "CONTENIDO" as const,
});

/**
 * El diseño "Básico" (SISTEMA-140): el catálogo de siempre armado como
 * diseño, para tomarlo de base: el carrusel arriba y la grilla con filtros y
 * ofertas destacadas. Es el mismo que `disenoInicial` de la API
 * (apps/api/src/catalogo-online/catalogo-diseno.ts): si cambia uno, cambiar
 * el otro.
 */
export const DISENO_BASICO: Omit<DisenoCatalogo, "secciones"> & {
  secciones: SinId<SeccionDiseno>[];
} = {
  version: 1,
  estilo: {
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
  },
  encabezado: {
    disposicion: "CLASICA",
    mostrarNombre: true,
    menu: [],
    fondoMenu: "BLANCO",
    alineacionMenu: "IZQUIERDA",
    lugarMenu: "BARRA",
    enlacesDeSiempre: true,
  },
  paginaCatalogo: {
    carrusel: true,
    filtros: true,
    destacadas: true,
    altoCarrusel: "MEDIO",
    titulo: "",
    subtitulo: "",
    textoBuscador: "",
    tarjetas: "NORMALES",
  },
  avisos: {
    visible: true,
    color: "MARCA",
    velocidad: "NORMAL",
    tamano: "NORMAL",
  },
  secciones: [
    { ...seccion(), tipo: "CARRUSEL", alto: "MEDIO" },
    { ...seccion(), tipo: "CATALOGO", filtros: true, destacadas: true },
  ],
};
