/**
 * Convenios y beneficios de pago (SISTEMA-179). Los contrata cada farmacia con
 * el banco, la billetera o el procesador y los carga en la gestión. Acá se
 * decide, sin base ni red, si un convenio corresponde a una compra:
 *
 * - CONFIRMADO: con los datos conocidos, aplica.
 * - POSIBLE: puede aplicar, pero falta un dato (la tarjeta, el emisor) o algo
 *   que sólo sabe el banco (activación, tope disponible del cliente).
 * - NO_APLICA: no corresponde, con el motivo.
 *
 * Un reintegro nunca baja lo que se cobra: sólo se informa. Un descuento
 * inmediato baja el cobro sólo si los datos de la tarjeta vienen del
 * proveedor y no dependen del emisor (ver `descuentoInmediatoAplicable`).
 */

export const TIPOS_DE_BENEFICIO = [
  "DESCUENTO_INMEDIATO",
  "REINTEGRO",
  "CUOTAS_SIN_INTERES",
] as const;
export type TipoDeBeneficio = (typeof TIPOS_DE_BENEFICIO)[number];

export const CANALES = ["TARJETA", "MODO", "BILLETERA_MP"] as const;
export type Canal = (typeof CANALES)[number];

export const ESTADOS_DE_CONVENIO = ["BORRADOR", "ACTIVO", "PAUSADO"] as const;
export type EstadoDeConvenio = (typeof ESTADOS_DE_CONVENIO)[number];

export const TIPOS_DE_TARJETA = [
  "credit_card",
  "debit_card",
  "prepaid_card",
] as const;

/** Lo que importa de un convenio para evaluarlo. */
export type Convenio = {
  id: string;
  entity: string;
  type: TipoDeBeneficio;
  channel: Canal;
  provider: string | null;
  cardBrand: string | null;
  issuerName: string | null;
  cardType: string | null;
  percentBps: number | null;
  capMinor: bigint | null;
  minPurchaseMinor: bigint | null;
  installments: number | null;
  weekdays: number[];
  /** "YYYY-MM-DD" (fecha civil de Argentina). */
  validFrom: string;
  validTo: string | null;
  branchIds: string[];
  excludedCategoryIds: string[];
  excludedProductIds: string[];
  activation: string | null;
  stackable: boolean;
  priority: number;
  terms: string | null;
  source: string;
  status: string;
  confirmedAt: Date | null;
};

/** La compra y lo que se sabe del medio de pago en este momento. */
export type Compra = {
  ahora: Date;
  branchId: string;
  canal: Canal;
  proveedor: string | null;
  /** Marca y tipo que informa el SDK del proveedor; null si todavía no se sabe. */
  marca: string | null;
  tipo: string | null;
  emisor: string | null;
  cuotas: number | null;
  items: {
    productId: string;
    categoryId: string | null;
    totalMinor: bigint;
  }[];
};

export type EstadoDeBeneficio = "CONFIRMADO" | "POSIBLE" | "NO_APLICA";

export type Beneficio = {
  id: string;
  entidad: string;
  tipo: TipoDeBeneficio;
  estado: EstadoDeBeneficio;
  /** Por qué no aplica o qué falta. */
  motivo: string | null;
  /** Para un convenio de MODO elegido con tarjeta: el canal que hay que elegir. */
  elegir: Canal | null;
  porcentajeBps: number | null;
  /** Lo que se ahorra o se reintegra en esta compra, con el tope aplicado. */
  importeMinor: bigint;
  topeMinor: bigint | null;
  cuotas: number | null;
  condiciones: string[];
  origen: string;
};

/** Fecha civil y día de la semana en Argentina (sin horario de verano). */
export function fechaArgentina(ahora: Date): { fecha: string; dia: number } {
  const local = new Date(ahora.getTime() - 3 * 3_600_000);
  return {
    fecha: local.toISOString().slice(0, 10),
    dia: local.getUTCDay(),
  };
}

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** "Banco Galicia" coincide con "Galicia" y al revés. */
export function mismoEmisor(a: string, b: string): boolean {
  const x = normalizar(a).replace(/^banco /, "");
  const y = normalizar(b).replace(/^banco /, "");
  return Boolean(x && y) && (x.includes(y) || y.includes(x));
}

const pesos = (minor: bigint) =>
  `$${(minor / 100n).toLocaleString("es-AR")}${minor % 100n ? `,${(minor % 100n).toString().padStart(2, "0")}` : ""}`;

const DIAS = [
  "domingos",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábados",
];

const NOMBRE_CANAL: Record<Canal, string> = {
  TARJETA: "pagando con tarjeta",
  MODO: "MODO",
  BILLETERA_MP: "la billetera de Mercado Pago",
};

/** Condiciones para mostrarle al cliente (sin datos internos de la farmacia). */
function condiciones(c: Convenio): string[] {
  const lista: string[] = [];
  if (c.weekdays.length && c.weekdays.length < 7)
    lista.push(`Válido los ${c.weekdays.map((d) => DIAS[d]).join(", ")}.`);
  if (c.validTo)
    lista.push(`Hasta el ${c.validTo.split("-").reverse().join("/")}.`);
  if (c.minPurchaseMinor)
    lista.push(`Compra mínima de ${pesos(c.minPurchaseMinor)}.`);
  if (c.capMinor)
    lista.push(
      c.type === "REINTEGRO"
        ? `Tope de reintegro ${pesos(c.capMinor)} por compra.`
        : `Tope de ${pesos(c.capMinor)} por compra.`,
    );
  if (c.activation) lista.push(c.activation);
  if (c.type === "REINTEGRO")
    lista.push("El reintegro lo acredita el banco, no el local.");
  if (c.terms) lista.push(c.terms);
  return lista;
}

/** Evalúa un convenio para una compra. */
export function evaluarConvenio(c: Convenio, compra: Compra): Beneficio {
  const base: Omit<Beneficio, "estado" | "motivo" | "importeMinor" | "elegir"> =
    {
      id: c.id,
      entidad: c.entity,
      tipo: c.type,
      porcentajeBps: c.percentBps,
      topeMinor: c.capMinor,
      cuotas: c.installments,
      condiciones: condiciones(c),
      origen: c.source,
    };
  const no = (motivo: string, elegir: Canal | null = null): Beneficio => ({
    ...base,
    estado: "NO_APLICA",
    motivo,
    elegir,
    importeMinor: 0n,
  });
  // Un borrador, uno pausado o uno sin confirmar no se ofrecen nunca.
  if (c.status !== "ACTIVO" || !c.confirmedAt) return no("No está activo.");
  const { fecha, dia } = fechaArgentina(compra.ahora);
  if (fecha < c.validFrom) return no("Todavía no empezó.");
  if (c.validTo && fecha > c.validTo) return no("Venció.");
  if (c.weekdays.length && !c.weekdays.includes(dia))
    return no("Hoy no es uno de los días del beneficio.");
  if (c.branchIds.length && !c.branchIds.includes(compra.branchId))
    return no("No vale en esta sucursal.");
  if (c.channel !== compra.canal)
    return no(
      c.channel === "MODO"
        ? "Para acceder a este beneficio, elegí MODO."
        : `Este beneficio es ${NOMBRE_CANAL[c.channel]}.`,
      c.channel,
    );
  if (c.provider && compra.proveedor && c.provider !== compra.proveedor)
    return no("No vale con el procesador de este local.");
  const alcanzado = compra.items
    .filter(
      (item) =>
        !c.excludedProductIds.includes(item.productId) &&
        !(item.categoryId && c.excludedCategoryIds.includes(item.categoryId)),
    )
    .reduce((suma, item) => suma + item.totalMinor, 0n);
  if (alcanzado <= 0n) return no("Los productos del carrito no participan.");
  if (c.minPurchaseMinor && alcanzado < c.minPurchaseMinor)
    return no(`La compra mínima es de ${pesos(c.minPurchaseMinor)}.`);
  const faltan: string[] = [];
  if (c.cardBrand) {
    if (!compra.marca) faltan.push("Ingresá la tarjeta para confirmarlo.");
    else if (c.cardBrand !== compra.marca) return no("No es con esta tarjeta.");
  }
  if (c.cardType) {
    if (!compra.tipo) faltan.push("Ingresá la tarjeta para confirmarlo.");
    else if (c.cardType !== compra.tipo)
      return no(
        c.cardType === "debit_card"
          ? "Es sólo con débito."
          : c.cardType === "credit_card"
            ? "Es sólo con crédito."
            : "No es con este tipo de tarjeta.",
      );
  }
  if (c.issuerName) {
    // La marca no dice el banco: hay que esperar el emisor.
    if (!compra.emisor)
      faltan.push(
        `Es con tarjetas de ${c.issuerName}: se confirma con el banco emisor.`,
      );
    else if (!mismoEmisor(c.issuerName, compra.emisor))
      return no(`Es con tarjetas de ${c.issuerName}.`);
  }
  if (
    c.type === "CUOTAS_SIN_INTERES" &&
    compra.cuotas &&
    c.installments &&
    compra.cuotas !== c.installments
  )
    faltan.push(`Elegí ${c.installments} cuotas para usarlo.`);
  // Lo que sólo sabe el banco (activación, tope disponible) queda posible.
  if (c.activation) faltan.push(c.activation);
  const importe =
    c.type === "CUOTAS_SIN_INTERES" || !c.percentBps
      ? 0n
      : (() => {
          const calculado = (alcanzado * BigInt(c.percentBps)) / 10_000n;
          return c.capMinor && calculado > c.capMinor ? c.capMinor : calculado;
        })();
  return {
    ...base,
    estado: faltan.length ? "POSIBLE" : "CONFIRMADO",
    motivo: faltan[0] ?? null,
    elegir: null,
    importeMinor: importe,
  };
}

/**
 * Evalúa todos y deja los que se pueden usar juntos: el de más prioridad (y,
 * si empatan, el de más importe) y, si él y otros son acumulables, también
 * esos. Los que no aplican vuelven aparte (para el aviso «elegí MODO»).
 */
export function beneficiosDeLaCompra(
  convenios: readonly Convenio[],
  compra: Compra,
): { aplican: Beneficio[]; otros: Beneficio[] } {
  const evaluados = convenios.map((c) => ({
    c,
    b: evaluarConvenio(c, compra),
  }));
  const candidatos = evaluados
    .filter(({ b }) => b.estado !== "NO_APLICA")
    .sort(
      (x, y) =>
        y.c.priority - x.c.priority ||
        (y.b.importeMinor > x.b.importeMinor
          ? 1
          : y.b.importeMinor < x.b.importeMinor
            ? -1
            : 0),
    );
  const primero = candidatos[0];
  const aplican = primero
    ? [
        primero.b,
        ...(primero.c.stackable
          ? candidatos
              .slice(1)
              .filter(({ c }) => c.stackable)
              .map(({ b }) => b)
          : []),
      ]
    : [];
  const elegidos = new Set(aplican.map((b) => b.id));
  return {
    aplican,
    otros: evaluados
      .map(({ b }) => b)
      .filter(
        (b) =>
          !elegidos.has(b.id) &&
          (b.estado === "NO_APLICA" ? b.elegir !== null : true),
      ),
  };
}

/**
 * Un descuento inmediato baja el cobro sólo si está confirmado con datos que
 * garantiza el proveedor. Con Mercado Pago, la marca y el tipo los controla él
 * contra el token de la tarjeta; el emisor no. Así que un descuento que exige
 * un banco emisor no se descuenta antes del cobro: se informa y se cobra el
 * total (nunca se cobra de menos por un dato del navegador).
 */
export function descuentoInmediatoAplicable(
  convenio: Pick<Convenio, "type" | "issuerName">,
  beneficio: Pick<Beneficio, "estado" | "importeMinor">,
): boolean {
  return (
    convenio.type === "DESCUENTO_INMEDIATO" &&
    !convenio.issuerName &&
    beneficio.estado === "CONFIRMADO" &&
    beneficio.importeMinor > 0n
  );
}

/**
 * Productos que participaron del descuento inmediato, guardados en la foto
 * del convenio del cobro. Null si no hay foto (participan todos).
 */
export function leerParticipantes(foto: unknown): string[] | null {
  if (!foto || typeof foto !== "object" || Array.isArray(foto)) return null;
  const lista = (foto as { participan?: unknown }).participan;
  return Array.isArray(lista) && lista.every((id) => typeof id === "string")
    ? (lista as string[])
    : null;
}

/** Problema para guardar un convenio desde la gestión, o null si está bien. */
export function problemaDelConvenio(c: {
  entity: string;
  type: string;
  channel: string;
  percentBps: number | null;
  installments: number | null;
  capMinor: bigint | null;
  minPurchaseMinor: bigint | null;
  validFrom: string;
  validTo: string | null;
  weekdays: number[];
  cardType: string | null;
}): string | null {
  if (!c.entity.trim()) return "Escribí el banco o la entidad del convenio.";
  if (!TIPOS_DE_BENEFICIO.includes(c.type as TipoDeBeneficio))
    return "Elegí el tipo de beneficio.";
  if (!CANALES.includes(c.channel as Canal))
    return "Elegí cómo tiene que pagar el cliente.";
  if (c.type === "CUOTAS_SIN_INTERES") {
    if (!c.installments || c.installments < 2 || c.installments > 36)
      return "Indicá cuántas cuotas sin interés da el convenio (de 2 a 36).";
  } else if (!c.percentBps || c.percentBps < 1 || c.percentBps > 10_000)
    return "Indicá el porcentaje del beneficio (hasta 100 %).";
  if (c.capMinor !== null && c.capMinor <= 0n)
    return "El tope tiene que ser mayor a $0.";
  if (c.minPurchaseMinor !== null && c.minPurchaseMinor <= 0n)
    return "La compra mínima tiene que ser mayor a $0.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.validFrom))
    return "Indicá desde cuándo vale.";
  if (
    c.validTo &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(c.validTo) || c.validTo < c.validFrom)
  )
    return "La fecha de fin tiene que ser posterior al inicio.";
  if (c.weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6))
    return "Revisá los días de la semana.";
  if (
    c.cardType &&
    !TIPOS_DE_TARJETA.includes(c.cardType as (typeof TIPOS_DE_TARJETA)[number])
  )
    return "Revisá el tipo de tarjeta.";
  return null;
}
