import { consolidar, debe, haber, type LineaAsiento } from "./asientos-reglas";

/**
 * Impuestos de la farmacia (SISTEMA-151): monotributo, IVA de responsable
 * inscripto e ingresos brutos. Puro, en centavos. Ver docs/FINANZAS.md.
 */

export const CONDICIONES_FISCALES = [
  "MONOTRIBUTO",
  "RESPONSABLE_INSCRIPTO",
] as const;
export type CondicionFiscal = (typeof CONDICIONES_FISCALES)[number];

export const CATEGORIAS = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "I",
  "J",
  "K",
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export type CategoriaMonotributo = {
  categoria: Categoria;
  /** Ingresos brutos de los últimos 12 meses permitidos. */
  topeMinor: bigint;
  /** Cuota mensual total (impuesto integrado, jubilación y obra social). */
  cuotaMinor: bigint;
};

/**
 * Escala de venta de bienes vigente desde el 01/08/2026 (publicada por ARCA).
 * Cada farmacia la puede actualizar en Contabilidad → Impuestos cuando ARCA
 * publica la nueva (cada seis meses).
 */
export const ESCALA_MONOTRIBUTO_VIGENTE_DESDE = "2026-08-01";
export const ESCALA_MONOTRIBUTO_INICIAL: readonly CategoriaMonotributo[] = [
  { categoria: "A", topeMinor: 1200941045n, cuotaMinor: 4952718n },
  { categoria: "B", topeMinor: 1759518274n, cuotaMinor: 5637908n },
  { categoria: "C", topeMinor: 2467049431n, cuotaMinor: 6453058n },
  { categoria: "D", topeMinor: 3062865143n, cuotaMinor: 8256481n },
  { categoria: "E", topeMinor: 3602823133n, cuotaMinor: 10826751n },
  { categoria: "F", topeMinor: 4515165941n, cuotaMinor: 12993065n },
  { categoria: "G", topeMinor: 5399579887n, cuotaMinor: 15881505n },
  { categoria: "H", topeMinor: 8192466037n, cuotaMinor: 31789501n },
  { categoria: "I", topeMinor: 9169976190n, cuotaMinor: 47499278n },
  { categoria: "J", topeMinor: 10501251920n, cuotaMinor: 58079369n },
  { categoria: "K", topeMinor: 12661083875n, cuotaMinor: 70210324n },
];

/** Desde qué parte del tope se avisa (en centésimos de por ciento). */
export const AVISO_ATENCION_BP = 8000;
export const AVISO_ALERTA_BP = 9500;

export type NivelMonotributo =
  "OK" | "ATENCION" | "ALERTA" | "EXCEDE_CATEGORIA" | "EXCLUSION";

/**
 * Cómo viene el monotributo: lo de los últimos 12 meses contra el tope de la
 * categoría. Pasar el tope obliga a recategorizarse; pasar el de la K saca
 * del régimen (pasa a responsable inscripto).
 */
export function evaluarMonotributo(input: {
  ingresos12MesesMinor: bigint;
  /** Promedio mensual reciente, para proyectar. */
  promedioMensualMinor: bigint;
  categoriaActual: Categoria | null;
  escala: readonly CategoriaMonotributo[];
}) {
  const escala = [...input.escala].sort((a, b) =>
    a.topeMinor < b.topeMinor ? -1 : a.topeMinor > b.topeMinor ? 1 : 0,
  );
  const maxima = escala.at(-1);
  const corresponde =
    escala.find((item) => input.ingresos12MesesMinor <= item.topeMinor) ?? null;
  const actual =
    escala.find((item) => item.categoria === input.categoriaActual) ?? null;
  const referencia = actual ?? corresponde ?? maxima ?? null;
  const tope = referencia?.topeMinor ?? 0n;
  const usoBp =
    tope > 0n ? Number((input.ingresos12MesesMinor * 10000n) / tope) : 0;
  const nivel: NivelMonotributo =
    maxima && input.ingresos12MesesMinor > maxima.topeMinor
      ? "EXCLUSION"
      : actual && input.ingresos12MesesMinor > actual.topeMinor
        ? "EXCEDE_CATEGORIA"
        : usoBp >= AVISO_ALERTA_BP
          ? "ALERTA"
          : usoBp >= AVISO_ATENCION_BP
            ? "ATENCION"
            : "OK";
  const margen = tope - input.ingresos12MesesMinor;
  // Meses que faltan para llegar al tope al ritmo actual (aproximado: los
  // meses viejos que salen de la cuenta se suponen parecidos al promedio).
  const mesesHastaTope =
    margen > 0n && input.promedioMensualMinor > 0n
      ? Number(margen / input.promedioMensualMinor)
      : null;
  return {
    categoriaQueCorresponde: corresponde?.categoria ?? null,
    categoriaDeReferencia: referencia?.categoria ?? null,
    topeMinor: tope,
    usoBp,
    margenMinor: margen,
    nivel,
    mesesHastaTope,
    cuotaMinor: actual?.cuotaMinor ?? null,
  };
}

/** Texto del aviso, el mismo en Contabilidad y en las pantallas de venta. */
export function mensajeMonotributo(
  evaluacion: ReturnType<typeof evaluarMonotributo>,
) {
  const porcentaje = (evaluacion.usoBp / 100).toFixed(1).replace(".", ",");
  switch (evaluacion.nivel) {
    case "EXCLUSION":
      return "Los ingresos de los últimos 12 meses superan el tope de la categoría más alta: corresponde salir del monotributo. Consultá con tu contador.";
    case "EXCEDE_CATEGORIA":
      return `Los ingresos de los últimos 12 meses superan el tope de tu categoría ${evaluacion.categoriaDeReferencia ?? ""}: corresponde la ${evaluacion.categoriaQueCorresponde ?? "siguiente"} en la próxima recategorización.`;
    case "ALERTA":
      return `Usaste el ${porcentaje} % del tope de la categoría ${evaluacion.categoriaDeReferencia}. Estás muy cerca del límite.`;
    case "ATENCION":
      return `Usaste el ${porcentaje} % del tope de la categoría ${evaluacion.categoriaDeReferencia}.`;
    default:
      return null;
  }
}

// --- IVA ---

/** Alícuota en centésimos de por ciento. */
export const ALICUOTA_BP: Record<string, number> = {
  IVA_21: 2100,
  IVA_10_5: 1050,
  EXENTO: 0,
};

/** IVA contenido en un precio final (los precios de farmacia lo incluyen). */
export function ivaContenido(totalMinor: bigint, alicuotaBp: number): bigint {
  if (alicuotaBp <= 0 || totalMinor === 0n) return 0n;
  const bp = BigInt(alicuotaBp);
  const divisor = 10000n + bp;
  const numerador = totalMinor * bp;
  // Redondeo al centavo más cercano.
  return (numerador * 2n + divisor) / (divisor * 2n);
}

/**
 * Posición de IVA de un mes: débito menos crédito, percepciones y el saldo a
 * favor que viene del mes anterior. Positivo se paga; negativo queda a favor.
 */
export function posicionIva(input: {
  debitoMinor: bigint;
  creditoMinor: bigint;
  percepcionesMinor: bigint;
  saldoAFavorAnteriorMinor: bigint;
}) {
  const saldo =
    input.debitoMinor -
    input.creditoMinor -
    input.percepcionesMinor -
    input.saldoAFavorAnteriorMinor;
  return {
    aPagarMinor: saldo > 0n ? saldo : 0n,
    saldoAFavorMinor: saldo < 0n ? -saldo : 0n,
  };
}

/** Las ventas incluyen el IVA: pasa de Ventas a IVA débito fiscal (y al revés en las devoluciones). */
export function asientoDeIvaVentas(input: {
  debitoVentasMinor: bigint;
  debitoDevolucionesMinor: bigint;
}): LineaAsiento[] {
  return consolidar([
    debe(
      { sistema: "VENTAS" },
      input.debitoVentasMinor,
      "IVA contenido en las ventas",
    ),
    haber({ sistema: "IVA_DF" }, input.debitoVentasMinor),
    debe({ sistema: "IVA_DF" }, input.debitoDevolucionesMinor),
    haber(
      { sistema: "DEVOLUCIONES" },
      input.debitoDevolucionesMinor,
      "IVA contenido en las notas de crédito",
    ),
  ]);
}

/**
 * Liquidación mensual: cancela débito contra crédito, percepciones y saldo a
 * favor anterior; la diferencia va a IVA a pagar o queda como saldo a favor.
 */
export function asientoDeLiquidacionIva(input: {
  debitoMinor: bigint;
  creditoMinor: bigint;
  percepcionesMinor: bigint;
  saldoAFavorAnteriorMinor: bigint;
}): LineaAsiento[] {
  const { aPagarMinor, saldoAFavorMinor } = posicionIva(input);
  return consolidar([
    debe({ sistema: "IVA_DF" }, input.debitoMinor),
    haber({ sistema: "IVA_CF" }, input.creditoMinor),
    haber({ sistema: "PERCEPCIONES_IVA" }, input.percepcionesMinor),
    haber({ sistema: "IVA_SALDO_A_FAVOR" }, input.saldoAFavorAnteriorMinor),
    haber({ sistema: "IVA_A_PAGAR" }, aPagarMinor),
    debe({ sistema: "IVA_SALDO_A_FAVOR" }, saldoAFavorMinor),
  ]);
}

/**
 * IVA y percepciones de una factura de compra: salen de Mercaderías (donde
 * entró el total) hacia sus cuentas de crédito fiscal.
 */
export function asientoDeIvaCompra(input: {
  ivaMinor: bigint;
  percepcionIvaMinor: bigint;
  percepcionIibbMinor: bigint;
}): LineaAsiento[] {
  const total =
    input.ivaMinor + input.percepcionIvaMinor + input.percepcionIibbMinor;
  return consolidar([
    debe({ sistema: "IVA_CF" }, input.ivaMinor),
    debe({ sistema: "PERCEPCIONES_IVA" }, input.percepcionIvaMinor),
    debe({ sistema: "RETENCIONES" }, input.percepcionIibbMinor),
    haber({ sistema: "MERCADERIAS" }, total),
  ]);
}

/** Valida los importes fiscales cargados de una factura de compra. */
export function validarIvaCompra(input: {
  totalMinor: bigint;
  netoGravadoMinor: bigint;
  ivaMinor: bigint;
  percepcionIvaMinor: bigint;
  percepcionIibbMinor: bigint;
  noGravadoMinor: bigint;
}): string | null {
  const partes = [
    input.netoGravadoMinor,
    input.ivaMinor,
    input.percepcionIvaMinor,
    input.percepcionIibbMinor,
    input.noGravadoMinor,
  ];
  if (partes.some((parte) => parte < 0n))
    return "Los importes no pueden ser negativos.";
  const suma = partes.reduce((total, parte) => total + parte, 0n);
  if (suma !== input.totalMinor)
    return "Neto, IVA, percepciones y no gravado tienen que sumar el total de la factura.";
  return null;
}

// --- Ingresos brutos y monotributo ---

/** Ingresos brutos del mes: base por alícuota (centésimos de por ciento). */
export function impuestoIibb(baseMinor: bigint, alicuotaBp: number): bigint {
  if (alicuotaBp <= 0 || baseMinor <= 0n) return 0n;
  return (baseMinor * BigInt(alicuotaBp) * 2n + 10000n) / 20000n;
}

export function asientoDeIibb(impuestoMinor: bigint): LineaAsiento[] {
  return consolidar([
    debe({ sistema: "IIBB" }, impuestoMinor),
    haber({ sistema: "IIBB_A_PAGAR" }, impuestoMinor),
  ]);
}

export function asientoDeMonotributo(cuotaMinor: bigint): LineaAsiento[] {
  return consolidar([
    debe({ sistema: "MONOTRIBUTO" }, cuotaMinor),
    haber({ sistema: "IMPUESTOS_A_PAGAR" }, cuotaMinor),
  ]);
}
