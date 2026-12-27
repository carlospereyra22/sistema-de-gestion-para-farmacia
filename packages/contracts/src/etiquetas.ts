/** Diseño de la etiqueta de códigos internos (SISTEMA-208). */
import type {
  ALINEACIONES_DE_ETIQUETA,
  BLOQUES_DE_ETIQUETA,
  BORDES_DE_ETIQUETA,
  DESTAQUES_DE_ETIQUETA,
  FORMAS_DE_ETIQUETA,
  LOGO_CON_NOMBRE,
  LUGARES_DE_OFERTA,
  TAMANOS_DE_ETIQUETA_INTERNA,
  TIPOGRAFIAS_DE_ETIQUETA,
} from "./index";

export type BloqueDeEtiqueta = (typeof BLOQUES_DE_ETIQUETA)[number];
export type AlineacionDeEtiqueta = (typeof ALINEACIONES_DE_ETIQUETA)[number];
export type BordeDeEtiqueta = (typeof BORDES_DE_ETIQUETA)[number];
export type FormaDeEtiqueta = (typeof FORMAS_DE_ETIQUETA)[number];
export type LugarDeOferta = (typeof LUGARES_DE_OFERTA)[number];
export type OfertaDeEtiqueta = {
  /** Si viene puesta; al imprimir se pone o se saca en cada producto. */
  visible: boolean;
  /** Una franja de lado a lado o una cinta cruzada en una esquina de arriba. */
  lugar: LugarDeOferta;
  /** Cruzada: corre los datos para no taparlos. Sin esto, va por encima. */
  correr?: boolean;
  texto: string;
  /** "#rrggbb". */
  color: string;
};
export type LogoConNombre = (typeof LOGO_CON_NOMBRE)[number];
export type DestaqueDeEtiqueta = (typeof DESTAQUES_DE_ETIQUETA)[number];
export type TipografiaDeEtiqueta = (typeof TIPOGRAFIAS_DE_ETIQUETA)[number];
export type TamanoDeEtiquetaInterna =
  (typeof TAMANOS_DE_ETIQUETA_INTERNA)[number];

export type EstiloDeBloque = {
  tipo: BloqueDeEtiqueta;
  visible: boolean;
  /** % sobre lo normal para ese tamaño de etiqueta; en barras y logo, el alto. */
  letra: number;
  negrita: boolean;
  alinear: AlineacionDeEtiqueta;
  /** Medio renglón: dos seguidos van uno al lado del otro. */
  mitad: boolean;
  destacar: DestaqueDeEtiqueta;
};

/** Medida propia en milímetros, sobre una hoja A4. */
export type MedidaDeEtiqueta = {
  ancho: number;
  alto: number;
  margen: number;
  separacion: number;
};

export type PlantillaDeEtiqueta = {
  /** El orden de la lista es el de la etiqueta. */
  bloques: EstiloDeBloque[];
  texto: string;
  /** Con los dos prendidos, el logo va junto al nombre de la empresa. */
  logoConNombre?: LogoConNombre;
  /** Sin esto, no lleva franja. */
  oferta?: OfertaDeEtiqueta;
  /** Hasta cuántos renglones ocupa el nombre. */
  renglones: number;
  /** Con «,00» también en los precios redondos. */
  centavos: boolean;
  forma: FormaDeEtiqueta;
  borde: BordeDeEtiqueta;
  /** "#rrggbb" de lo destacado y de la línea del borde. */
  color: string;
  tipografia: TipografiaDeEtiqueta;
  /** El tamaño que viene elegido al imprimir. */
  tamano: TamanoDeEtiquetaInterna;
  medida: MedidaDeEtiqueta;
};
