import interWoff2 from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import {
  comprobanteHtml,
  reciboHtml,
  remitosHtml,
  type ComprobanteParaImprimir,
} from "@gestion/documentos";

import type {
  ComprobanteDeCuenta,
  FacturaDelPortal,
  ReciboDeCuenta,
} from "./api";

/**
 * El remito y la factura de "Mi cuenta" con el diseño único de documentos
 * (SISTEMA-124): el mismo HTML que imprime la gestión, con la plantilla de la
 * farmacia. Así el cliente ve exactamente el papel que se le imprime.
 */

/** Inter, la letra de los documentos, desde el archivo que viene con el sitio. */
function fuente(): string {
  const url =
    typeof window === "undefined"
      ? interWoff2
      : new URL(interWoff2, window.location.href).href;
  return `@font-face{font-family:"Inter Variable";font-style:normal;font-display:swap;font-weight:100 900;src:url("${url}") format("woff2")}`;
}

/** La factura del portal en el modelo del documento único. */
export function facturaParaImprimir(
  f: FacturaDelPortal,
  datos: Pick<ComprobanteDeCuenta, "emisor" | "remito">,
): ComprobanteParaImprimir {
  const foto = datos.remito?.foto;
  return {
    clase: f.clase ?? "FACTURA",
    letra: f.letra,
    codigo: f.codigo,
    numero: f.numero,
    fecha: f.fecha ?? "",
    emisor: {
      nombre: datos.emisor,
      razonSocial: f.emisor.razonSocial,
      cuit: f.emisor.cuit,
      condicionIva: f.emisor.condicionIva,
      domicilio: f.emisor.domicilio,
      ingresosBrutos: f.emisor.ingresosBrutos,
      inicioActividades: f.emisor.inicioActividades,
    },
    cliente: {
      nombre: f.receptor.nombre ?? "—",
      documento: f.receptor.documento,
      condicionIva: f.receptor.condicionIva,
      domicilio: f.receptor.domicilio,
    },
    operacion: foto
      ? [
          ["Pedido", foto.operacion.pedido],
          ["Remito", foto.numero.replace(/^R\s*/, "")],
        ]
      : [],
    renglones: f.renglones.map((r) => ({
      descripcion: r.descripcion,
      detalle: r.alicuota,
      cantidad: r.cantidad,
      precioUnitarioMinor: r.precioUnitarioMinor,
      descuentoMinor: r.descuentoMinor,
      importeMinor: r.importeMinor,
    })),
    totales: [
      { etiqueta: "Subtotal", minor: f.subtotalMinor },
      ...(f.descuentoMinor !== "0"
        ? [{ etiqueta: "Descuentos", minor: f.descuentoMinor, resta: true }]
        : []),
      { etiqueta: "Total", minor: f.totalMinor, fuerte: true },
    ],
    iva: f.iva,
    leyendas: f.leyendas,
    fiscal: {
      cae: f.cae,
      vencimientoCae: f.vencimientoCae,
      qrUrl: f.qrUrl,
      prueba: f.prueba,
      asociado: f.asociado,
    },
  };
}

/** El documento completo (HTML) del remito o de la factura. */
export function documentoDeCuenta(
  datos: ComprobanteDeCuenta,
  documento: "remito" | "factura" | "interno",
): string | null {
  if (documento === "interno" && datos.interno)
    return comprobanteHtml(datos.interno, {
      plantilla: datos.plantilla,
      fuente: fuente(),
    });
  if (documento === "remito" && datos.remito)
    return remitosHtml([datos.remito], {
      plantilla: datos.plantilla,
      fuente: fuente(),
    });
  if (documento === "factura" && datos.factura)
    return comprobanteHtml(facturaParaImprimir(datos.factura, datos), {
      plantilla: datos.plantilla,
      fuente: fuente(),
    });
  return null;
}

/** El recibo de un pago, igual al que imprime la gestión. */
export const documentoDeRecibo = (datos: ReciboDeCuenta) =>
  reciboHtml(datos.emisor, datos.cliente, datos.recibo, {
    plantilla: datos.plantilla,
    fuente: fuente(),
  });
