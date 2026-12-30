import type { PaymentMethod } from "@prisma/client";

import {
  documentosDe,
  medio,
  nombreDelComprobante,
  type ComprobanteDeVenta,
  type CuentaDelPortal,
} from "./cuenta-portal";

/**
 * "Todos mis movimientos" de Mi cuenta (SISTEMA-139, viene de DRO-39 de la
 * droguería): todo lo que el cliente hizo con la farmacia, tenga o no cuenta
 * corriente. Cada compra con cómo se pagó (efectivo, tarjeta, Mercado Pago, a
 * cuenta corriente...), cada pago de la cuenta con su recibo y cada devolución
 * (nota de crédito) con a dónde fue la plata. La cuenta corriente sigue en su
 * apartado con el saldo; acá no hay saldo porque no todo pasa por la cuenta.
 */

/** Compras que se muestran como mucho (las más nuevas). */
export const COMPRAS_DE_LA_ACTIVIDAD = 300;
/** Devoluciones que se muestran como mucho (las más nuevas). */
export const DEVOLUCIONES_DE_LA_ACTIVIDAD = 100;

export type TipoDeActividad = "COMPRA" | "PAGO" | "DEVOLUCION";

/** Una venta de la farmacia al cliente, con sus pagos. */
export type VentaParaActividad = ComprobanteDeVenta & {
  fecha: Date;
  totalMinor: bigint;
  pagos: readonly { method: PaymentMethod; amountMinor: bigint }[];
};

/** Una devolución con nota de crédito. */
export type NotaParaActividad = {
  id: string;
  saleId: string;
  fecha: Date;
  /** "NC C 00001-00000004" (ARCA) o "Nota de crédito". */
  nombre: string;
  totalMinor: bigint;
  /** Lo que se descontó de la cuenta corriente. */
  aCuentaMinor: bigint;
  /** Lo que se le devolvió en plata, y cómo. */
  devueltoMinor: bigint;
  devueltoCon: PaymentMethod | null;
};

export type FormaDePago = {
  /** "Cuenta corriente", "Efectivo", "Tarjeta", "Mercado Pago"... */
  forma: string;
  importeMinor: string;
  /** Pasó por la cuenta corriente (queda para pagar o se descontó de ahí). */
  cuentaCorriente: boolean;
};

/** Junta los pagos de una venta por forma, en el orden en que aparecen. */
function formasDeLaVenta(pagos: VentaParaActividad["pagos"]): FormaDePago[] {
  const porForma = new Map<string, { cuenta: boolean; total: bigint }>();
  for (const pago of pagos) {
    const cuenta = pago.method === "ACCOUNT";
    const forma = cuenta ? "Cuenta corriente" : (medio(pago.method) ?? "Otro");
    const total = (porForma.get(forma)?.total ?? 0n) + pago.amountMinor;
    porForma.set(forma, { cuenta, total });
  }
  return [...porForma].map(([forma, { cuenta, total }]) => ({
    forma,
    importeMinor: total.toString(),
    cuentaCorriente: cuenta,
  }));
}

/** Un pedido pagado online que todavía no es una venta (SISTEMA-179). */
export type PagoOnlineParaActividad = {
  id: string;
  fecha: Date;
  pedidoId: string;
  pedidoNumero: number;
  /** Lo que entró a la cuenta del local (el precio pagado, sin el interés). */
  totalMinor: bigint;
  /** «Visa crédito, 6 cuotas», «Mercado Pago» o «MODO, Visa crédito». */
  forma: string;
  devoluciones: readonly { id: string; fecha: Date; importeMinor: bigint }[];
};

const MARCAS: Record<string, string> = {
  visa: "Visa",
  master: "Mastercard",
  amex: "American Express",
  naranja: "Naranja X",
  cabal: "Cabal",
  debvisa: "Visa Débito",
  debmaster: "Mastercard Débito",
  maestro: "Maestro",
  debcabal: "Cabal Débito",
  // Como las nombra MODO (SISTEMA-225), que las escribe en mayúsculas.
  mastercard: "Mastercard",
  american_express: "American Express",
  diners_club: "Diners Club",
  confiable: "Confiable",
};

/** Cómo se pagó online, sin datos de la tarjeta: marca, tipo y cuotas. */
export function formaDelPagoOnline(p: {
  kind: string;
  cardBrand: string | null;
  cardType: string | null;
  installments: number | null;
  interestFree: boolean | null;
}): string {
  if (p.kind === "BILLETERA" && !p.cardBrand) return "Mercado Pago";
  if (p.kind === "MODO")
    return p.cardBrand
      ? `MODO, ${formaDelPagoOnline({ ...p, kind: "TARJETA" })}`
      : "MODO";
  const marca = p.cardBrand
    ? (MARCAS[p.cardBrand.toLowerCase().replace(/\s+/g, "_")] ?? p.cardBrand)
    : "Tarjeta";
  const tipo = marca.includes("Débito")
    ? ""
    : p.cardType === "debit_card"
      ? " débito"
      : p.cardType === "credit_card"
        ? " crédito"
        : "";
  const cuotas =
    p.installments && p.installments > 1
      ? `, ${p.installments} cuotas${p.interestFree ? " sin interés" : ""}`
      : "";
  return `${marca}${tipo}${cuotas}`;
}

export function actividadDelPortal(entrada: {
  ventas: readonly VentaParaActividad[];
  /** Total de compras del cliente (puede haber más que las que vienen). */
  comprasTotales: number;
  notas: readonly NotaParaActividad[];
  /** Las ventas que corrigen las notas, si son más viejas que las compras que vienen. */
  ventasDeLasNotas?: readonly VentaParaActividad[];
  /** Los pagos de la cuenta corriente, como los arma Mi cuenta (sin cuenta, ninguno). */
  pagos: CuentaDelPortal["pagos"];
  /** Pedidos pagados online que todavía no se entregaron (SISTEMA-179). */
  pagosOnline?: readonly PagoOnlineParaActividad[];
}) {
  const ventaDe = new Map(
    [...(entrada.ventasDeLasNotas ?? []), ...entrada.ventas].map((v) => [
      v.saleId,
      v,
    ]),
  );
  const compras = entrada.ventas.map((v) => {
    const formas = formasDeLaVenta(v.pagos);
    return {
      id: `compra-${v.saleId}`,
      fecha: v.fecha.toISOString(),
      tipo: "COMPRA" as TipoDeActividad,
      comprobante: nombreDelComprobante(v),
      referencia: null as string | null,
      pedido:
        v.pedidoNumero != null
          ? { numero: v.pedidoNumero, id: v.pedidoId }
          : null,
      documentos: documentosDe(v),
      reciboId: null as string | null,
      formas,
      importeMinor: v.totalMinor.toString(),
      /** Todo pagado en el momento (nada a la cuenta corriente). */
      contado: formas.length > 0 && formas.every((f) => !f.cuentaCorriente),
    };
  });
  const pagos = entrada.pagos.map((p) => ({
    id: `pago-${p.id}`,
    fecha: p.fecha,
    tipo: "PAGO" as TipoDeActividad,
    comprobante: p.recibo ? `Recibo ${p.recibo}` : "Recibo",
    referencia: p.aplicadoA.length
      ? `Pago de ${p.aplicadoA.map((a) => a.comprobante).join(", ")}`
      : null,
    pedido: null,
    documentos: null,
    reciboId: p.id,
    formas: p.medios.map((m) => ({
      forma: m.medio,
      importeMinor: m.importeMinor,
      cuentaCorriente: false,
    })),
    importeMinor: p.importeMinor,
    contado: false,
  }));
  const devoluciones = entrada.notas.map((n) => {
    const venta = ventaDe.get(n.saleId);
    const formas: FormaDePago[] = [
      ...(n.aCuentaMinor > 0n
        ? [
            {
              forma: "A tu cuenta corriente",
              importeMinor: n.aCuentaMinor.toString(),
              cuentaCorriente: true,
            },
          ]
        : []),
      ...(n.devueltoMinor > 0n
        ? [
            {
              forma: `Devuelto en ${(medio(n.devueltoCon) ?? "Otro").toLowerCase()}`,
              importeMinor: n.devueltoMinor.toString(),
              cuentaCorriente: false,
            },
          ]
        : []),
    ];
    return {
      id: `devolucion-${n.id}`,
      fecha: n.fecha.toISOString(),
      tipo: "DEVOLUCION" as TipoDeActividad,
      comprobante: n.nombre,
      referencia: venta ? `De ${nombreDelComprobante(venta)}` : null,
      pedido:
        venta?.pedidoNumero != null
          ? { numero: venta.pedidoNumero, id: venta.pedidoId }
          : null,
      // La nota no tiene hoja propia en el catálogo: abre lo que corrige.
      documentos: venta ? documentosDe(venta) : null,
      reciboId: null,
      formas,
      importeMinor: n.totalMinor.toString(),
      contado: false,
    };
  });
  // Pagado online y sin entregar: es una compra pagada en el momento. Al
  // entregarlo pasa a ser la venta de arriba (con su comprobante).
  const online = (entrada.pagosOnline ?? []).flatMap((p) => {
    const numero = String(p.pedidoNumero).padStart(6, "0");
    const compra = {
      id: `online-${p.id}`,
      fecha: p.fecha.toISOString(),
      tipo: "COMPRA" as TipoDeActividad,
      comprobante: `Pedido ${numero} · pagado online`,
      referencia: "La venta se registra cuando te lo entregan." as
        string | null,
      pedido: { numero: p.pedidoNumero, id: p.pedidoId },
      documentos: null,
      reciboId: null as string | null,
      formas: [
        {
          forma: p.forma,
          importeMinor: p.totalMinor.toString(),
          cuentaCorriente: false,
        },
      ],
      importeMinor: p.totalMinor.toString(),
      contado: true,
    };
    const vueltas = p.devoluciones.map((d) => ({
      id: `online-devolucion-${d.id}`,
      fecha: d.fecha.toISOString(),
      tipo: "DEVOLUCION" as TipoDeActividad,
      comprobante: "Devolución del pago online",
      referencia: `Del pedido ${numero}` as string | null,
      pedido: { numero: p.pedidoNumero, id: p.pedidoId },
      documentos: null,
      reciboId: null as string | null,
      formas: [
        {
          forma: `Devuelto a ${p.forma === "Mercado Pago" ? "tu Mercado Pago" : "tu tarjeta"}`,
          importeMinor: d.importeMinor.toString(),
          cuentaCorriente: false,
        },
      ],
      importeMinor: d.importeMinor.toString(),
      contado: false,
    }));
    return [compra, ...vueltas];
  });
  const movimientos = [...compras, ...pagos, ...devoluciones, ...online].sort(
    (a, b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id),
  );
  return {
    movimientos,
    /** Hay compras más viejas que no vinieron. */
    recortado: entrada.comprasTotales > entrada.ventas.length,
    comprasTotales: entrada.comprasTotales,
  };
}

export type ActividadDelPortal = ReturnType<typeof actividadDelPortal>;
