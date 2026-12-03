/**
 * Colores de cada droguería (SISTEMA-124): paleta de 10 colores a partir de un
 * principal, y cómo se aplica a la gestión y al catálogo. Ver docs/COLORES.md.
 */
export {
  contraste,
  enGama,
  esHex,
  hexAOklch,
  leerColor,
  oklchAHex,
  oklchCss,
  type Oklch,
} from "./color";
export {
  CLAVES,
  PRINCIPALES_SUGERIDOS,
  ROLES,
  avisosDePaleta,
  leerPaleta,
  sugerirAcento,
  sugerirPaleta,
  type ClaveDeColor,
  type Paleta,
} from "./paleta";
export {
  ANCLA_DE_MARCA,
  SELECTOR_DE_LA_PALETA,
  FAMILIAS_DE_MARCA,
  teñirDeMarca,
  aplicarPaleta,
  cssDeLaPaleta,
  esDeMarca,
  variablesDeLaPaleta,
} from "./aplicar";
