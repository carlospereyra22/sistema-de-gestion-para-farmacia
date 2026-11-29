/**
 * Documentos impresos de la droguería (SISTEMA-124): un solo diseño para remito,
 * factura, nota de crédito, recibo y los demás, que usan la gestión (al
 * imprimir) y el catálogo online (lo que ve la farmacia). Sólo funciones
 * puras que arman HTML; no calculan importes.
 */
export {
  cantidad,
  conSaltos,
  escapar,
  fecha,
  fechaHora,
  pesos,
  vencimientoCorto,
} from "./formato";
export {
  ACENTO_PREDETERMINADO,
  acentoSeguro,
  aclarar,
  logoSeguro,
  type Plantilla,
} from "./plantilla";
export { qrDeArcaSvg, qrDeArcaValido } from "./qr";
export {
  FAMILIA_DOCUMENTOS,
  documentoHtml,
  hojaHtml,
  type Celda,
  type Columna,
  type DatosDeHoja,
  type FilaDeDetalle,
  type ParDeDatos,
  type Recuadro,
} from "./hoja";
export {
  hojaRemito,
  remitosHtml,
  type CopiaRemito,
  type FotoRemito,
  type RemitoParaImprimir,
} from "./remito";
export {
  comprobanteHtml,
  hojaComprobante,
  tituloDelComprobante,
  type ComprobanteParaImprimir,
} from "./comprobante";
export {
  encabezadoDeCuenta,
  notaInternaHtml,
  reciboHtml,
  type ClienteDeCuenta,
  type EmisorDeCuenta,
  type NotaInternaParaImprimir,
  type ReciboParaImprimir,
} from "./cuenta";
