import {
  TITULO_TRANSPARENCIA,
  filasDeIva,
  filasDeTransparencia,
  type DesgloseIva,
} from "@gestion/fiscal";
import { cantidad, escapar, fecha, pesos } from "./formato";
import {
  documentoHtml,
  hojaHtml,
  type Columna,
  type FilaDeDetalle,
  type ParDeDatos,
} from "./hoja";
import type { Plantilla } from "./plantilla";
import { qrDeArcaSvg, qrDeArcaValido } from "./qr";

/**
 * Factura, nota de débito o de crédito, comprobante interno o recibo (SISTEMA-124): los mismos
 * datos que guarda Ventas, con la hoja común. Sirve para ARCA (con CAE y QR)
 * y para lo que no es fiscal.
 */
export type ComprobanteParaImprimir = {
  clase: "FACTURA" | "NOTA_DEBITO" | "NOTA_CREDITO" | "INTERNO" | "RECIBO";
  letra: string;
  /** Código de ARCA ("001"); sólo en los fiscales. */
  codigo?: string | null;
  numero: string;
  /** Instante ISO, fecha civil o "DD/MM/AAAA". */
  fecha: string;
  emisor: {
    nombre: string;
    razonSocial?: string | null;
    cuit?: string | null;
    condicionIva?: string | null;
    domicilio?: string | null;
    contacto?: string | null;
    ingresosBrutos?: string | null;
    inicioActividades?: string | null;
  };
  cliente: {
    nombre: string;
    documento?: string | null;
    condicionIva?: string | null;
    domicilio?: string | null;
  };
  /** Pedido, sucursal, quién atendió... (recuadro "Operación"). */
  operacion?: readonly ParDeDatos[];
  renglones: readonly {
    descripcion: string;
    detalle?: string | null;
    cantidad?: number | null;
    precioUnitarioMinor?: string | null;
    descuentoMinor?: string | null;
    importeMinor: string;
  }[];
  /** Filas de totales; la marcada `fuerte` es el total. */
  totales: readonly {
    etiqueta: string;
    minor: string;
    fuerte?: boolean;
    resta?: boolean;
  }[];
  /**
   * IVA de una A o una B (SISTEMA-207). La A lo discrimina en los totales; la B
   * informa el que va adentro del precio.
   */
  iva?: DesgloseIva | null;
  /** Textos obligatorios del comprobante. */
  leyendas?: readonly string[];
  pagos?: readonly { medio: string; importeMinor: string }[];
  saldoDespuesMinor?: string | null;
  nota?: string | null;
  fiscal?: {
    cae: string;
    vencimientoCae: string | null;
    qrUrl?: string | null;
    /** Homologación de ARCA: sin validez fiscal. */
    prueba?: boolean;
    asociado?: string | null;
  } | null;
  anulado?: boolean;
};

const TIPOS: Record<ComprobanteParaImprimir["clase"], string> = {
  FACTURA: "Factura",
  NOTA_DEBITO: "Nota de débito",
  NOTA_CREDITO: "Nota de crédito",
  INTERNO: "Comprobante",
  RECIBO: "Recibo",
};

export const tituloDelComprobante = (c: ComprobanteParaImprimir) =>
  `${TIPOS[c.clase]}${c.fiscal ? ` ${c.letra}` : ""} ${c.numero}`;

export function hojaComprobante(
  c: ComprobanteParaImprimir,
  plantilla: Plantilla = {},
): string {
  const fiscal = c.fiscal ?? null;
  const conDescuento = c.renglones.some(
    (r) => r.descuentoMinor && BigInt(r.descuentoMinor) > 0n,
  );
  const columnas: Columna[] = [
    { titulo: "Descripción" },
    { titulo: "Cant.", tipo: "num" },
    { titulo: "P. unit.", tipo: "num" },
    ...(conDescuento ? [{ titulo: "Desc.", tipo: "num" as const }] : []),
    { titulo: "Importe", tipo: "num" },
  ];
  const filas: FilaDeDetalle[] = c.renglones.map((r) => ({
    celdas: [
      { texto: r.descripcion, detalle: r.detalle },
      r.cantidad != null ? cantidad(r.cantidad) : "",
      r.precioUnitarioMinor ? pesos(r.precioUnitarioMinor) : "",
      ...(conDescuento
        ? [
            r.descuentoMinor && BigInt(r.descuentoMinor) > 0n
              ? `− ${pesos(r.descuentoMinor)}`
              : "—",
          ]
        : []),
      pesos(r.importeMinor),
    ],
  }));
  const discrimina = c.letra === "A" && c.iva ? c.iva : null;
  const totales = discrimina
    ? [...filasDeIva(discrimina), ...c.totales.filter((t) => t.fuerte)]
    : c.totales;
  const notas = (c.leyendas ?? []).map((texto) => `<p>${escapar(texto)}</p>`);
  if (c.letra === "B" && c.iva)
    notas.push(
      `<p><strong>${escapar(TITULO_TRANSPARENCIA)}</strong></p>${filasDeTransparencia(
        c.iva,
      )
        .map((f) => `<p>${escapar(f.etiqueta)}: ${escapar(pesos(f.minor))}</p>`)
        .join("")}`,
    );
  if (c.pagos?.length)
    notas.push(
      `<p><strong>Forma de pago</strong></p>${c.pagos
        .map(
          (p) =>
            `<p>${escapar(p.medio)}: ${escapar(pesos(p.importeMinor))}</p>`,
        )
        .join("")}`,
    );
  if (c.saldoDespuesMinor != null)
    notas.push(
      `<p>Saldo de la cuenta: <strong>${escapar(pesos(c.saldoDespuesMinor))}</strong></p>`,
    );
  if (c.nota)
    notas.push(`<p><strong>Observaciones:</strong> ${escapar(c.nota)}</p>`);
  const qr =
    fiscal?.qrUrl && !fiscal.prueba && qrDeArcaValido(fiscal.qrUrl)
      ? qrDeArcaSvg(fiscal.qrUrl)
      : null;
  return hojaHtml(
    {
      marca: c.anulado ? "Anulada" : fiscal?.prueba ? "Prueba" : null,
      emisor: {
        nombre: c.emisor.nombre,
        lineas: [
          c.emisor.razonSocial && c.emisor.razonSocial !== c.emisor.nombre
            ? c.emisor.razonSocial
            : null,
          c.emisor.domicilio,
          c.emisor.condicionIva ? `IVA ${c.emisor.condicionIva}` : null,
          c.emisor.contacto,
        ],
      },
      letra: c.letra,
      leyendaLetra:
        fiscal && c.codigo
          ? `Cód. ${c.codigo}`
          : "Documento no válido como factura",
      tipo: TIPOS[c.clase],
      numero: c.numero,
      datos: [
        ["Fecha", fecha(c.fecha)],
        ["CUIT", c.emisor.cuit],
        ["Ingresos brutos", c.emisor.ingresosBrutos],
        [
          "Inicio de actividades",
          c.emisor.inicioActividades && fecha(c.emisor.inicioActividades),
        ],
      ],
      aviso: fiscal?.prueba
        ? {
            texto: "Comprobante de prueba: no tiene validez fiscal.",
            tono: "aviso",
          }
        : null,
      recuadros: [
        {
          titulo: "Cliente",
          destacado: c.cliente.nombre,
          filas: [
            ["CUIT / documento", c.cliente.documento],
            ["IVA", c.cliente.condicionIva],
            ["Domicilio", c.cliente.domicilio],
          ],
        },
        ...(c.operacion?.some(([, v]) => v)
          ? [{ titulo: "Operación", filas: c.operacion }]
          : []),
      ],
      columnas,
      filas,
      notas,
      totales: totales.map((t: ComprobanteParaImprimir["totales"][number]) => ({
        etiqueta: t.etiqueta,
        valor: `${t.resta ? "− " : ""}${pesos(t.minor)}`,
        fuerte: t.fuerte,
      })),
      fiscal: fiscal
        ? {
            qrSvg: qr,
            titulo: fiscal.prueba
              ? "Prueba con ARCA"
              : "Comprobante autorizado por ARCA",
            filas: [
              ["CAE", fiscal.cae],
              ["Vencimiento del CAE", fiscal.vencimientoCae],
              ["Comprobante asociado", fiscal.asociado],
            ],
          }
        : null,
      leyenda: fiscal
        ? fiscal.prueba
          ? "Comprobante de prueba · Sin validez fiscal."
          : "Comprobante electrónico autorizado por ARCA."
        : "Documento no válido como factura.",
    },
    plantilla,
  );
}

/** Un comprobante solo, como documento A4 completo. */
export function comprobanteHtml(
  c: ComprobanteParaImprimir,
  opciones: { plantilla?: Plantilla; fuente?: string } = {},
): string {
  return documentoHtml({
    titulo: tituloDelComprobante(c),
    hojas: [hojaComprobante(c, opciones.plantilla)],
    plantilla: opciones.plantilla,
    fuente: opciones.fuente,
  });
}
