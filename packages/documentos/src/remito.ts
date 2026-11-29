import {
  cantidad,
  escapar,
  fecha,
  fechaHora,
  pesos,
  vencimientoCorto,
} from "./formato";
import { documentoHtml, hojaHtml, type FilaDeDetalle } from "./hoja";
import type { Plantilla } from "./plantilla";

/**
 * Remito de los pedidos (DRO-12): se dibuja desde la foto fija que guarda la
 * API al prepararlo, nunca se recalcula. Es el mismo en la gestión (lo que se
 * imprime y se lleva) y en el catálogo (lo que ve la farmacia, SISTEMA-124).
 */
export type FotoRemito = {
  numero: string;
  /** ISO */
  fecha: string;
  comprobante: "ARCA" | "REMITO";
  emisor: {
    nombre: string;
    razonSocial: string | null;
    cuit: string | null;
    condicionIva: string | null;
    domicilio: string | null;
    localidad: string | null;
  };
  farmacia: {
    nombre: string;
    razonSocial: string | null;
    cuit: string | null;
    condicionIva: string | null;
    domicilio: string | null;
    telefono: string | null;
  };
  operacion: {
    pedido: string;
    sucursal: string;
    vendedor: string | null;
    entrega: "DELIVERY" | "PICKUP";
    direccionEntrega: string | null;
    /** AAAA-MM-DD */
    fechaEntrega: string | null;
    condicionVenta: string;
  };
  renglones: {
    codigo: string | null;
    descripcion: string;
    presentacion: string | null;
    etico: boolean;
    cantidad: number;
    lote: string | null;
    /** AAAA-MM-DD */
    vencimiento: string | null;
    precioUnitarioMinor: string;
    descuentoMinor: string;
    importeMinor: string;
  }[];
  totales: {
    subtotalMinor: string;
    descuentoMinor: string;
    totalMinor: string;
    pagadoMinor: string;
  };
  nota: string | null;
};

export type RemitoParaImprimir = {
  foto: FotoRemito;
  anulado?: boolean;
  motivoAnulacion?: string | null;
};

export type CopiaRemito = "ORIGINAL" | "DUPLICADO";

/** "R 0001-00000002" → "0001-00000002". */
const sinLetra = (numero: string) => numero.replace(/^R\s*/, "");

function filas(foto: FotoRemito): FilaDeDetalle[] {
  const fila = (r: FotoRemito["renglones"][number]): FilaDeDetalle => ({
    celdas: [
      r.codigo ?? "—",
      {
        texto: r.descripcion,
        // La presentación, si el nombre no la trae ya.
        detalle:
          r.presentacion && !r.descripcion.includes(r.presentacion)
            ? r.presentacion
            : null,
      },
      r.lote ?? "—",
      r.vencimiento ? vencimientoCorto(r.vencimiento) : "—",
      cantidad(r.cantidad),
      pesos(r.precioUnitarioMinor),
      BigInt(r.descuentoMinor) > 0n ? `− ${pesos(r.descuentoMinor)}` : "—",
      pesos(r.importeMinor),
    ],
  });
  const eticos = foto.renglones.filter((r) => r.etico);
  const otc = foto.renglones.filter((r) => !r.etico);
  // Agrupado en Éticos y O.T.C. como el remito que se tomó de modelo; con un
  // solo tipo, sin títulos.
  if (!eticos.length || !otc.length) return foto.renglones.map(fila);
  const grupo = (titulo: string, lista: FotoRemito["renglones"]) => [
    {
      tipo: "grupo" as const,
      titulo: `${titulo} · ${lista.length} ${lista.length === 1 ? "renglón" : "renglones"}`,
    },
    ...lista.map(fila),
  ];
  return [...grupo("Éticos", eticos), ...grupo("O.T.C.", otc)];
}

/** Una hoja de remito. */
export function hojaRemito(
  remito: RemitoParaImprimir,
  plantilla: Plantilla = {},
  copia?: CopiaRemito,
): string {
  const f = remito.foto;
  const interno = f.comprobante === "REMITO";
  const unidades = f.renglones.reduce((s, r) => s + r.cantidad, 0);
  const descuento = BigInt(f.totales.descuentoMinor);
  const pagado = BigInt(f.totales.pagadoMinor);
  const saldo = BigInt(f.totales.totalMinor) - pagado;
  return hojaHtml(
    {
      marca: remito.anulado ? "Anulado" : null,
      emisor: {
        nombre: f.emisor.nombre,
        lineas: [
          f.emisor.razonSocial && f.emisor.razonSocial !== f.emisor.nombre
            ? f.emisor.razonSocial
            : null,
          [
            f.emisor.cuit ? `CUIT ${f.emisor.cuit}` : null,
            f.emisor.condicionIva,
          ]
            .filter(Boolean)
            .join(" · "),
          [f.emisor.domicilio, f.emisor.localidad].filter(Boolean).join(", "),
        ],
      },
      letra: "R",
      leyendaLetra: "Documento no válido como factura",
      tipo: "Remito",
      numero: sinLetra(f.numero),
      datos: [["Fecha", fecha(f.fecha)]],
      copia: copia ? (copia === "ORIGINAL" ? "Original" : "Duplicado") : null,
      aviso: remito.anulado
        ? {
            texto: `Remito anulado${remito.motivoAnulacion ? `: ${remito.motivoAnulacion}` : ""}`,
            tono: "mal",
          }
        : null,
      recuadros: [
        {
          titulo: "Cliente",
          destacado: f.farmacia.razonSocial || f.farmacia.nombre,
          filas: [
            [
              "Farmacia",
              f.farmacia.razonSocial &&
              f.farmacia.razonSocial !== f.farmacia.nombre
                ? f.farmacia.nombre
                : null,
            ],
            ["CUIT", f.farmacia.cuit],
            ["IVA", f.farmacia.condicionIva],
            ["Domicilio", f.farmacia.domicilio],
            ["Teléfono", f.farmacia.telefono],
          ],
        },
        {
          titulo: "Operación",
          filas: [
            ["Pedido", f.operacion.pedido],
            ["Emisión", fechaHora(f.fecha)],
            [
              "Entrega",
              f.operacion.entrega === "PICKUP"
                ? "Retira en la droguería"
                : `Envío${f.operacion.direccionEntrega ? ` a ${f.operacion.direccionEntrega}` : ""}`,
            ],
            [
              "Fecha de entrega",
              f.operacion.fechaEntrega ? fecha(f.operacion.fechaEntrega) : null,
            ],
            ["Condición de venta", f.operacion.condicionVenta],
            ["Sucursal", f.operacion.sucursal],
            ["Vendedor", f.operacion.vendedor],
          ],
        },
      ],
      resumen: `${cantidad(f.renglones.length)} ${f.renglones.length === 1 ? "renglón" : "renglones"} · ${cantidad(unidades)} ${unidades === 1 ? "unidad" : "unidades"}`,
      columnas: [
        { titulo: "Código", tipo: "codigo", ancho: 13 },
        { titulo: "Producto / presentación", ancho: 32 },
        { titulo: "Lote", tipo: "fecha", ancho: 9 },
        { titulo: "Vto.", tipo: "fecha", ancho: 7 },
        { titulo: "Cant.", tipo: "num", ancho: 6 },
        { titulo: "P. unit.", tipo: "num", ancho: 11 },
        { titulo: "Desc.", tipo: "num", ancho: 9 },
        { titulo: "Importe", tipo: "num", ancho: 13 },
      ],
      filas: filas(f),
      notas: [
        ...(f.nota
          ? [`<p><strong>Observaciones:</strong> ${escapar(f.nota)}</p>`]
          : []),
      ],
      totales: [
        { etiqueta: "Subtotal", valor: pesos(f.totales.subtotalMinor) },
        ...(descuento > 0n
          ? [
              {
                etiqueta: "Descuentos",
                valor: `− ${pesos(f.totales.descuentoMinor)}`,
              },
            ]
          : []),
        { etiqueta: "Total", valor: pesos(f.totales.totalMinor), fuerte: true },
        ...(pagado > 0n
          ? [
              { etiqueta: "Pagado antes", valor: pesos(f.totales.pagadoMinor) },
              { etiqueta: "Saldo", valor: pesos(saldo) },
            ]
          : []),
      ],
      firmas: ["Entregó:", "Recibió:"],
      leyenda: interno
        ? "Comprobante interno · No válido como factura."
        : "Remito de la mercadería entregada. La factura se emite aparte.",
      leyendaDerecha: copia
        ? copia === "ORIGINAL"
          ? "Copia para la farmacia"
          : "Copia para la droguería"
        : null,
    },
    plantilla,
  );
}

/**
 * Uno o varios remitos en un documento A4, cada copia en su hoja. `extras`
 * agrega hojas después de cada remito (su factura, si se factura en ARCA).
 */
export function remitosHtml(
  remitos: readonly (RemitoParaImprimir & { id?: string })[],
  opciones: {
    copias?: readonly CopiaRemito[];
    plantilla?: Plantilla;
    fuente?: string;
    titulo?: string;
    extras?: ReadonlyMap<string, readonly string[]>;
  } = {},
): string {
  const copias = opciones.copias ?? ["ORIGINAL"];
  const hojas = remitos.flatMap((r) => [
    ...copias.map((c) =>
      hojaRemito(r, opciones.plantilla, copias.length > 1 ? c : undefined),
    ),
    ...((r.id && opciones.extras?.get(r.id)) || []),
  ]);
  return documentoHtml({
    titulo:
      opciones.titulo ??
      (remitos.length === 1
        ? `Remito ${sinLetra(remitos[0]!.foto.numero)}`
        : "Remitos"),
    hojas,
    plantilla: opciones.plantilla,
    fuente: opciones.fuente,
  });
}
