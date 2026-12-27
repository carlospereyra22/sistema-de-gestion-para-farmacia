// Reglas de la factura que usan la API y la web (SISTEMA-207): qué letra
// corresponde y cuánto IVA lleva. Importes en centavos, nunca con decimales.
//
// Todo va en este archivo: la API lo carga sin compilar y ahí un import entre
// archivos del paquete necesitaría la extensión. Tampoco puede haber `enum`.

/** Condición frente al IVA de quien factura. */
export type CondicionDelEmisor = "MONOTAX" | "EXEMPT" | "REGISTERED";

export type Emisor = {
  condicionIva: string;
  /** ARCA le autorizó la A «Operación sujeta a retención» en vez de la común. */
  aConRetencion?: boolean;
};

// ---------------------------------------------------------------- Receptor

/** Condición frente al IVA del cliente, con el código que usa ARCA. */
export const CONDICIONES_DEL_RECEPTOR = {
  "Consumidor final": 5,
  "Responsable inscripto": 1,
  Monotributista: 6,
  Exento: 4,
} as const;

export type CondicionDelReceptor = keyof typeof CONDICIONES_DEL_RECEPTOR;

/** Código de ARCA de la condición guardada en el cliente; null si no existe. */
export const condicionDelReceptor = (nombre: string): number | null =>
  (CONDICIONES_DEL_RECEPTOR as Record<string, number>)[nombre] ?? null;

/** Domicilio del cliente como va en la factura; vacío si no lo tiene cargado. */
export const domicilioDelCliente = (cliente: {
  billingAddress?: string | null;
  billingCity?: string | null;
  billingProvince?: string | null;
}) =>
  [cliente.billingAddress, cliente.billingCity, cliente.billingProvince]
    .map((parte) => parte?.trim())
    .filter(Boolean)
    .join(", ");

const CONSUMIDOR_FINAL = CONDICIONES_DEL_RECEPTOR["Consumidor final"];
/** Monotributista, monotributista social y trabajador promovido. */
const MONOTRIBUTISTAS = [6, 13, 16];
/** Les corresponde la A: responsables inscriptos y monotributistas. */
const RECIBEN_A = [1, ...MONOTRIBUTISTAS];

// ------------------------------------------------------- Tipo de comprobante

export const FACTURA_A = 1;
export const FACTURA_B = 6;
export const FACTURA_C = 11;
export const FACTURA_A_CON_RETENCION = 51;

export const TIPOS_DE_FACTURA = [
  FACTURA_A,
  FACTURA_B,
  FACTURA_C,
  FACTURA_A_CON_RETENCION,
] as const;
export type TipoDeFactura = (typeof TIPOS_DE_FACTURA)[number];

export const esTipoDeFactura = (tipo: number): tipo is TipoDeFactura =>
  (TIPOS_DE_FACTURA as readonly number[]).includes(tipo);

/** La factura que corresponde según quién factura y a quién. */
export function tipoDeFactura(
  emisor: Emisor,
  condicionReceptor: number = CONSUMIDOR_FINAL,
): TipoDeFactura {
  if (emisor.condicionIva !== "REGISTERED") return FACTURA_C;
  if (!RECIBEN_A.includes(condicionReceptor)) return FACTURA_B;
  return emisor.aConRetencion ? FACTURA_A_CON_RETENCION : FACTURA_A;
}

/** Los tipos que puede llegar a emitir, para mostrar qué está habilitado. */
export const tiposQueEmite = (emisor: Emisor): TipoDeFactura[] => [
  ...new Set([tipoDeFactura(emisor), tipoDeFactura(emisor, 1)]),
];

/** La nota de débito va siempre un código después de su factura. */
export const notaDeDebitoDe = (factura: TipoDeFactura) => factura + 1;

export const esNotaDeDebito = (tipo: number) => [2, 7, 12, 52].includes(tipo);

/** Lo que puede corregir una nota de crédito: una factura o una nota de débito. */
export const admiteNotaDeCredito = (tipo: number) =>
  esTipoDeFactura(tipo) || esNotaDeDebito(tipo);

/** La nota de crédito, con la misma letra que el comprobante que corrige. */
export const notaDeCreditoDe = (tipo: number) =>
  tipo + (esNotaDeDebito(tipo) ? 1 : 2);

export function letraDelTipo(tipo: number): "A" | "B" | "C" | "" {
  if ([1, 2, 3, 51, 52, 53].includes(tipo)) return "A";
  if ([6, 7, 8].includes(tipo)) return "B";
  if ([11, 12, 13].includes(tipo)) return "C";
  return "";
}

const esNotaDeCredito = (tipo: number) => [3, 8, 13, 53].includes(tipo);

/** «Factura A», «Nota de débito B», «Nota de crédito C». */
export const nombreDelTipo = (tipo: number) =>
  `${
    esNotaDeCredito(tipo)
      ? "Nota de crédito"
      : esNotaDeDebito(tipo)
        ? "Nota de débito"
        : "Factura"
  } ${letraDelTipo(tipo)}`.trim();

/** «Fact. A», «ND B», «NC C»: para listas y tablas. */
export const nombreCortoDelTipo = (tipo: number) =>
  `${
    esNotaDeCredito(tipo) ? "NC" : esNotaDeDebito(tipo) ? "ND" : "Fact."
  } ${letraDelTipo(tipo)}`.trim();

/** La C nunca informa IVA; la A y la B, siempre. */
export const llevaIva = (tipo: number) =>
  ["A", "B"].includes(letraDelTipo(tipo));

// ---------------------------------------------------------------------- IVA

export const ALICUOTAS_IVA = ["IVA_21", "IVA_10_5", "EXENTO"] as const;
export type AlicuotaIva = (typeof ALICUOTAS_IVA)[number];
export type AlicuotaGravada = Exclude<AlicuotaIva, "EXENTO">;

/** Lo que vale si no se elige: medicamentos sin IVA, el resto 21 %. */
export const ivaPredeterminado = (esMedicamento: boolean): AlicuotaIva =>
  esMedicamento ? "EXENTO" : "IVA_21";

export const NOMBRE_DE_ALICUOTA: Record<AlicuotaIva, string> = {
  IVA_21: "IVA 21 %",
  IVA_10_5: "IVA 10,5 %",
  EXENTO: "Exento",
};

const GRAVADAS = ["IVA_21", "IVA_10_5"] as const;
/** Tasa en milésimos. */
const TASA: Record<AlicuotaIva, bigint> = {
  IVA_21: 210n,
  IVA_10_5: 105n,
  EXENTO: 0n,
};
/** Código de cada alícuota en ARCA (FEParamGetTiposIva). */
export const CODIGO_DE_ALICUOTA: Record<AlicuotaGravada, number> = {
  IVA_21: 5,
  IVA_10_5: 4,
};

export type RenglonConIva = {
  /** Lo cobrado por el renglón, con el IVA adentro y ya sin descuentos. */
  importeMinor: bigint;
  alicuota: AlicuotaIva;
};

/** Cómo se reparte el total. Va a la base y a la web: importes como texto. */
export type DesgloseIva = {
  netoGravadoMinor: string;
  ivaMinor: string;
  exentoMinor: string;
  alicuotas: {
    alicuota: AlicuotaGravada;
    baseMinor: string;
    ivaMinor: string;
  }[];
};

const dividir = (a: bigint, b: bigint) => (2n * a + b) / (2n * b);

/** Importe sin el IVA que lleva adentro, redondeado al centavo. */
export const sinIva = (importeMinor: bigint, alicuota: AlicuotaIva) =>
  dividir(importeMinor * 1000n, 1000n + TASA[alicuota]);

/**
 * Discrimina el IVA de precios que ya lo incluyen. Se calcula por alícuota y no
 * por renglón, así neto + IVA + exento da siempre el total exacto.
 *
 * En una nota de crédito, `anteriores` son las notas de esa factura: el IVA sale
 * del total devuelto hasta ahora menos el ya informado, y así la suma de las
 * notas parciales cierra al centavo con la factura.
 */
export function desglosarIva(
  renglones: readonly RenglonConIva[],
  anteriores: readonly DesgloseIva[] = [],
): { desglose: DesgloseIva; netosMinor: bigint[] } {
  const netosMinor = renglones.map((renglon) => renglon.importeMinor);
  const alicuotas = GRAVADAS.flatMap((alicuota) => {
    const indices = renglones.flatMap((renglon, i) =>
      renglon.alicuota === alicuota ? [i] : [],
    );
    const importe = indices.reduce((s, i) => s + netosMinor[i]!, 0n);
    if (importe <= 0n) return [];
    const previas = anteriores.flatMap((anterior) =>
      anterior.alicuotas.filter((a) => a.alicuota === alicuota),
    );
    const basePrevia = previas.reduce((s, a) => s + BigInt(a.baseMinor), 0n);
    let acumulado = previas.reduce(
      (s, a) => s + BigInt(a.baseMinor) + BigInt(a.ivaMinor),
      0n,
    );
    // Si después ARCA rechazó una nota anterior, la resta puede irse un centavo.
    const calculada = sinIva(acumulado + importe, alicuota) - basePrevia;
    const base =
      calculada < 0n ? 0n : calculada > importe ? importe : calculada;
    // Cada renglón, con la misma cuenta; el último se lleva la diferencia.
    let asignado = 0n;
    indices.forEach((i, orden) => {
      acumulado += netosMinor[i]!;
      const hasta =
        orden === indices.length - 1
          ? base
          : sinIva(acumulado, alicuota) - basePrevia;
      netosMinor[i] = hasta - asignado;
      asignado = hasta;
    });
    return [
      {
        alicuota,
        baseMinor: base.toString(),
        ivaMinor: (importe - base).toString(),
      },
    ];
  });
  const suma = (campo: "baseMinor" | "ivaMinor") =>
    alicuotas.reduce((s, a) => s + BigInt(a[campo]), 0n).toString();
  return {
    netosMinor,
    desglose: {
      netoGravadoMinor: suma("baseMinor"),
      ivaMinor: suma("ivaMinor"),
      exentoMinor: renglones
        .reduce(
          (s, r) => s + (r.alicuota === "EXENTO" ? r.importeMinor : 0n),
          0n,
        )
        .toString(),
      alicuotas,
    },
  };
}

/** El desglose guardado en un comprobante, o null si no tiene o está roto. */
export function leerDesglose(valor: unknown): DesgloseIva | null {
  const importe = (v: unknown): v is string =>
    typeof v === "string" && /^\d+$/.test(v);
  const d = valor as Partial<DesgloseIva> | null | undefined;
  return d &&
    importe(d.netoGravadoMinor) &&
    importe(d.ivaMinor) &&
    importe(d.exentoMinor) &&
    Array.isArray(d.alicuotas) &&
    d.alicuotas.every(
      (a) =>
        (GRAVADAS as readonly string[]).includes(a.alicuota) &&
        importe(a.baseMinor) &&
        importe(a.ivaMinor),
    )
    ? (d as DesgloseIva)
    : null;
}

/** Neto + IVA + exento. */
export const totalDelDesglose = (d: DesgloseIva) =>
  BigInt(d.netoGravadoMinor) + BigInt(d.ivaMinor) + BigInt(d.exentoMinor);

// ----------------------------------------------------------------- Leyendas

/** RG 1415, art. 15: en la A a un monotributista. */
export const LEYENDA_A_MONOTRIBUTISTA =
  "El crédito fiscal discriminado en el presente comprobante, sólo podrá ser computado a efectos del Régimen de Sostenimiento e Inclusión Fiscal para Pequeños Contribuyentes de la Ley Nº 27.618";
/** RG 1415, Anexo II: título del recuadro con el IVA contenido en la B. */
export const TITULO_TRANSPARENCIA =
  "Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)";

/** Lo que tiene que decir el comprobante impreso además de sus importes. */
export function leyendasDelComprobante(tipo: number, receptor: number) {
  const leyendas: string[] = [];
  if ([51, 52, 53].includes(tipo))
    leyendas.push("OPERACIÓN SUJETA A RETENCIÓN");
  if (letraDelTipo(tipo) === "A" && MONOTRIBUTISTAS.includes(receptor))
    leyendas.push(LEYENDA_A_MONOTRIBUTISTA);
  return leyendas;
}

// ---------------------------------------------------------------- Impresión

/** Un renglón guardado en la factura. `netMinor` sólo está en la A y la B. */
export type RenglonGuardado = {
  quantity: number;
  unitPriceMinor: string;
  discountMinor: string;
  vatRate?: AlicuotaIva;
  netMinor?: string;
};

/**
 * Cómo se imprime: la A lleva precios sin IVA y la alícuota de cada renglón; la
 * B y la C, el precio final.
 */
export function renglonImpresoSegunLetra(
  tipo: number,
  {
    quantity,
    unitPriceMinor,
    discountMinor,
    vatRate,
    netMinor,
  }: RenglonGuardado,
) {
  const bruto = BigInt(unitPriceMinor) * BigInt(quantity);
  const descuento = BigInt(discountMinor || "0");
  if (letraDelTipo(tipo) !== "A" || !vatRate || netMinor === undefined)
    return {
      unitPriceMinor,
      discountMinor: descuento.toString(),
      amountMinor: (bruto - descuento).toString(),
      alicuota: null,
    };
  const rebaja = sinIva(bruto, vatRate) - BigInt(netMinor);
  return {
    unitPriceMinor: sinIva(BigInt(unitPriceMinor), vatRate).toString(),
    // Sin descuento, la diferencia es sólo el redondeo del renglón.
    discountMinor: (descuento > 0n && rebaja > 0n ? rebaja : 0n).toString(),
    amountMinor: netMinor,
    alicuota: NOMBRE_DE_ALICUOTA[vatRate],
  };
}

type FilaDeImporte = { etiqueta: string; minor: string };

/** Lo que va antes del total en una A. */
export const filasDeIva = (iva: DesgloseIva): FilaDeImporte[] => [
  ...(iva.netoGravadoMinor !== "0"
    ? [{ etiqueta: "Neto gravado", minor: iva.netoGravadoMinor }]
    : []),
  ...(iva.exentoMinor !== "0"
    ? [{ etiqueta: "Exento", minor: iva.exentoMinor }]
    : []),
  ...iva.alicuotas.map(({ alicuota, ivaMinor }) => ({
    etiqueta: NOMBRE_DE_ALICUOTA[alicuota],
    minor: ivaMinor,
  })),
];

/** Recuadro de transparencia de una B: cuánto IVA hay adentro del precio. */
export const filasDeTransparencia = (iva: DesgloseIva): FilaDeImporte[] => [
  { etiqueta: "IVA Contenido", minor: iva.ivaMinor },
  { etiqueta: "Otros Impuestos Nacionales Indirectos", minor: "0" },
];
