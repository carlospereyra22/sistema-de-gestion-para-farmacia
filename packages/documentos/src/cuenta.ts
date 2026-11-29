import { cantidad, escapar, fechaHora, pesos } from "./formato";
import { documentoHtml, hojaHtml, type Recuadro } from "./hoja";
import type { Plantilla } from "./plantilla";

/**
 * Recibo de cobro de cuenta corriente y nota de crédito interna (SISTEMA-124), con
 * la hoja común. No son fiscales: llevan la letra X.
 */

export type EmisorDeCuenta = {
  nombre: string;
  razonSocial?: string | null;
  cuit?: string | null;
  condicionIva?: string | null;
  domicilio?: string | null;
  localidad?: string | null;
};

export type ClienteDeCuenta = {
  nombre: string;
  razonSocial?: string | null;
  cuit?: string | null;
  condicionIva?: string | null;
  domicilio?: string | null;
  telefono?: string | null;
  email?: string | null;
};

const lineasEmisor = (e: EmisorDeCuenta) => [
  e.razonSocial && e.razonSocial !== e.nombre ? e.razonSocial : null,
  [e.cuit ? `CUIT ${e.cuit}` : null, e.condicionIva]
    .filter(Boolean)
    .join(" · "),
  [e.domicilio, e.localidad].filter(Boolean).join(", "),
];

const recuadroCliente = (c: ClienteDeCuenta): Recuadro => ({
  titulo: "Cliente",
  destacado: c.razonSocial || c.nombre,
  filas: [
    ["Farmacia", c.razonSocial && c.razonSocial !== c.nombre ? c.nombre : null],
    ["CUIT", c.cuit],
    ["IVA", c.condicionIva],
    ["Domicilio", c.domicilio],
    ["Teléfono", c.telefono],
    ["Correo", c.email],
  ],
});

/** El emisor y el cliente de la cuenta, en la hoja común (resumen, composición). */
export const encabezadoDeCuenta = { lineasEmisor, recuadroCliente };

export type ReciboParaImprimir = {
  numero: string;
  fecha: string;
  importeMinor: string;
  medios: readonly { medio: string; importeMinor: string }[];
  comprobantes: readonly { nombre: string; importeMinor: string }[];
  referencia: string | null;
  saldoDespuesMinor: string | null;
};

export function reciboHtml(
  emisor: EmisorDeCuenta,
  cliente: ClienteDeCuenta,
  recibo: ReciboParaImprimir,
  opciones: { plantilla?: Plantilla; fuente?: string } = {},
): string {
  const numero = recibo.numero.replace(/^Recibo\s*/, "");
  const hoja = hojaHtml(
    {
      emisor: { nombre: emisor.nombre, lineas: lineasEmisor(emisor) },
      letra: "X",
      leyendaLetra: "Documento no válido como factura",
      tipo: "Recibo",
      numero,
      datos: [["Fecha", fechaHora(recibo.fecha)]],
      recuadros: [
        recuadroCliente(cliente),
        {
          titulo: "Cobro",
          filas: [
            ["Importe", pesos(recibo.importeMinor)],
            ...recibo.medios.map(
              (m) => [m.medio, pesos(m.importeMinor)] as const,
            ),
            ["Referencia", recibo.referencia],
          ],
        },
      ],
      resumen: `Recibimos de ${cliente.razonSocial || cliente.nombre} la suma de ${pesos(recibo.importeMinor)}`,
      columnas: [
        { titulo: "Comprobante que cancela" },
        { titulo: "Importe", tipo: "num" },
      ],
      filas: recibo.comprobantes.length
        ? recibo.comprobantes.map((c) => ({
            celdas: [c.nombre, pesos(c.importeMinor)],
          }))
        : [{ celdas: ["A cuenta", pesos(recibo.importeMinor)] }],
      notas:
        recibo.saldoDespuesMinor !== null
          ? [
              `<p>Saldo de la cuenta después del cobro: <strong>${escapar(pesos(recibo.saldoDespuesMinor))}</strong></p>`,
            ]
          : [],
      totales: [
        { etiqueta: "Total", valor: pesos(recibo.importeMinor), fuerte: true },
      ],
      firmas: ["Recibió:", "Entregó:"],
      leyenda: "Recibo de cobro de cuenta corriente · No válido como factura.",
    },
    opciones.plantilla,
  );
  return documentoHtml({
    titulo: `Recibo ${numero} · ${cliente.nombre}`,
    hojas: [hoja],
    plantilla: opciones.plantilla,
    fuente: opciones.fuente,
  });
}

export type NotaInternaParaImprimir = {
  numero: string;
  fecha: string;
  motivo: string;
  emisor: { nombre: string; razonSocial: string | null; cuit: string | null };
  farmacia: string;
  cuitFarmacia: string | null;
  pedido: string | null;
  renglones: readonly {
    descripcion: string;
    cantidad: number;
    importeMinor: string;
    repuesto: boolean;
  }[];
  totalMinor: string;
  aCuentaMinor: string;
  devueltoMinor: string;
};

/** Nota de crédito interna de un pedido (DRO-12): lo que volvió y cómo se acreditó. */
export function notaInternaHtml(
  nota: NotaInternaParaImprimir,
  opciones: { plantilla?: Plantilla; fuente?: string } = {},
): string {
  const aCuenta = BigInt(nota.aCuentaMinor);
  const devuelto = BigInt(nota.devueltoMinor);
  const hoja = hojaHtml(
    {
      emisor: {
        nombre: nota.emisor.nombre,
        lineas: [
          nota.emisor.razonSocial,
          nota.emisor.cuit ? `CUIT ${nota.emisor.cuit}` : null,
        ],
      },
      letra: "X",
      leyendaLetra: "Documento no válido como factura",
      tipo: "Nota de crédito",
      numero: nota.numero,
      datos: [["Fecha", fechaHora(nota.fecha)]],
      recuadros: [
        {
          titulo: "Cliente",
          destacado: nota.farmacia,
          filas: [["CUIT", nota.cuitFarmacia]],
        },
        {
          titulo: "Operación",
          filas: [
            ["Pedido", nota.pedido],
            ["Motivo", nota.motivo],
          ],
        },
      ],
      columnas: [
        { titulo: "Producto" },
        { titulo: "Cant.", tipo: "num" },
        { titulo: "Importe", tipo: "num" },
      ],
      filas: nota.renglones.map((r) => ({
        celdas: [
          {
            texto: r.descripcion,
            detalle: r.repuesto ? "Volvió al stock" : "Quedó apartada",
          },
          cantidad(r.cantidad),
          pesos(r.importeMinor),
        ],
      })),
      notas: [
        ...(aCuenta > 0n
          ? [
              `<p>Bajó de la cuenta corriente: <strong>${escapar(pesos(nota.aCuentaMinor))}</strong></p>`,
            ]
          : []),
        ...(devuelto > 0n
          ? [
              `<p>Quedó a favor o se devolvió: <strong>${escapar(pesos(nota.devueltoMinor))}</strong></p>`,
            ]
          : []),
      ],
      totales: [
        { etiqueta: "Total", valor: pesos(nota.totalMinor), fuerte: true },
      ],
      leyenda: "Comprobante interno · No válido como factura.",
    },
    opciones.plantilla,
  );
  return documentoHtml({
    titulo: `Nota de crédito ${nota.numero}`,
    hojas: [hoja],
    plantilla: opciones.plantilla,
    fuente: opciones.fuente,
  });
}
