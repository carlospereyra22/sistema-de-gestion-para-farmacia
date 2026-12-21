import {
  cantidad,
  documentoHtml,
  escapar,
  fecha,
  hojaHtml,
  type Columna,
  type FilaDeDetalle,
  type Plantilla,
} from "@gestion/documentos";
import { fuenteDocumentos } from "./fuente-documentos";

/**
 * Pedido de cotización (SISTEMA-178, pedido del usuario): la lista de productos
 * que la farmacia le manda a las droguerías para que le coticen. Se imprime con
 * la hoja única de documentos (SISTEMA-124).
 * Desde el 20/12/2026 (pedido del usuario) es sólo quién pide, los productos y
 * las cantidades que se necesitan: sin letra, recuadros, columnas de precio ni
 * pie. No es una orden de compra ni un comprobante: no lleva importes.
 */
export type RenglonDeCotizacion = {
  id: string;
  nombre: string;
  /** Presentación (o forma y concentración) debajo del nombre. */
  detalle: string | null;
  /** Laboratorio o marca. */
  marca: string | null;
  codigo: string | null;
  /** Unidades físicas en la sucursal. */
  stock: number | null;
  /** Unidades que se piden; vacío se imprime en blanco para completar. */
  cantidad: number | null;
};

export type OpcionesDeCotizacion = {
  empresa: string;
  sucursal: string;
  /** Droguería a la que va (opcional). */
  destinatario: string;
  observaciones: string;
  conStock: boolean;
  conCodigo: boolean;
  agrupar: boolean;
  /** "Laboratorio" o "Marca", según el rubro. */
  palabraMarca: string;
  ahora: Date;
};

/** Número de referencia para hablar del pedido con la droguería. */
export const numeroDeCotizacion = (ahora: Date) => {
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${ahora.getFullYear()}${dos(ahora.getMonth() + 1)}${dos(ahora.getDate())}-${dos(ahora.getHours())}${dos(ahora.getMinutes())}`;
};

const fechaLocal = (ahora: Date) =>
  fecha(
    `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}-${String(ahora.getDate()).padStart(2, "0")}`,
  );

export function hojaDeCotizacion(
  renglones: readonly RenglonDeCotizacion[],
  o: OpcionesDeCotizacion,
  plantilla: Plantilla = {},
): string {
  const columnas: Columna[] = [
    { titulo: "#", tipo: "num", ancho: 4 },
    ...(o.conCodigo
      ? [{ titulo: "Código", tipo: "codigo", ancho: 14 } as const]
      : []),
    { titulo: "Producto", tipo: "texto" },
    { titulo: "Presentación", tipo: "texto", ancho: 16 },
    ...(o.agrupar
      ? []
      : [{ titulo: o.palabraMarca, tipo: "texto", ancho: 15 } as const]),
    ...(o.conStock
      ? [{ titulo: "Stock", tipo: "num", ancho: 7 } as const]
      : []),
    { titulo: "Cantidad", tipo: "num", ancho: 10 },
  ];
  const fila = (r: RenglonDeCotizacion, i: number): FilaDeDetalle => ({
    celdas: [
      String(i + 1),
      ...(o.conCodigo ? [r.codigo ?? ""] : []),
      { texto: r.nombre },
      r.detalle ?? "",
      ...(o.agrupar ? [] : [r.marca ?? ""]),
      ...(o.conStock ? [r.stock === null ? "" : cantidad(r.stock)] : []),
      r.cantidad ? cantidad(r.cantidad) : "",
    ],
  });
  const filas: FilaDeDetalle[] = [];
  if (o.agrupar) {
    const grupos = new Map<string, RenglonDeCotizacion[]>();
    for (const r of renglones) {
      const clave = r.marca?.trim() || `Sin ${o.palabraMarca.toLowerCase()}`;
      grupos.set(clave, [...(grupos.get(clave) ?? []), r]);
    }
    let n = 0;
    for (const [titulo, items] of [...grupos].sort(([a], [b]) =>
      a.localeCompare(b, "es"),
    )) {
      filas.push({ tipo: "grupo", titulo });
      for (const r of items) filas.push(fila(r, n++));
    }
  } else renglones.forEach((r, i) => filas.push(fila(r, i)));
  const unidades = renglones.reduce((s, r) => s + (r.cantidad ?? 0), 0);
  const destinatario = o.destinatario.trim();
  const observaciones = o.observaciones.trim();
  return hojaHtml(
    {
      emisor: {
        nombre: o.empresa,
        lineas: o.sucursal && o.sucursal !== o.empresa ? [o.sucursal] : [],
      },
      numero: numeroDeCotizacion(o.ahora),
      datos: [
        ["Fecha", fechaLocal(o.ahora)],
        ["Sucursal", o.sucursal],
        ["Para", destinatario],
      ],
      // Sin título, letra, recuadros, aclaraciones ni pie (pedido del usuario): sólo
      // quién pide, los productos y las cantidades.
      recuadros: [],
      columnas,
      filas,
      notas: observaciones
        ? [`<p><strong>Observaciones:</strong> ${escapar(observaciones)}</p>`]
        : [],
      totales: [
        { etiqueta: "Productos", valor: cantidad(renglones.length) },
        ...(unidades
          ? [{ etiqueta: "Unidades", valor: cantidad(unidades), fuerte: true }]
          : []),
      ],
    },
    plantilla,
  );
}

/** El pedido como documento A4 completo, listo para la vista previa. */
export function pedidoDeCotizacionHtml(
  renglones: readonly RenglonDeCotizacion[],
  opciones: OpcionesDeCotizacion,
  plantilla: Plantilla = {},
): string {
  return documentoHtml({
    titulo: `Pedido de cotización ${numeroDeCotizacion(opciones.ahora)}`,
    hojas: [hojaDeCotizacion(renglones, opciones, plantilla)],
    plantilla,
    fuente: fuenteDocumentos(),
  });
}
