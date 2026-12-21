import { pesosAMinor, porcentajeABps } from "./oferta-formulario";

/**
 * Convenios y beneficios de pago del catálogo (SISTEMA-179). La API es la
 * autoridad: revisa todo otra vez y decide qué aplica en cada compra. Acá se
 * arma el formulario y se avisa mientras se escribe.
 */

export type TipoDeConvenio =
  "DESCUENTO_INMEDIATO" | "REINTEGRO" | "CUOTAS_SIN_INTERES";
export type CanalDeConvenio = "TARJETA" | "MODO" | "BILLETERA_MP";

export type Convenio = {
  id: string;
  entity: string;
  type: TipoDeConvenio;
  channel: CanalDeConvenio;
  provider: string | null;
  cardBrand: string | null;
  issuerName: string | null;
  cardType: string | null;
  campaignId: string | null;
  percentBps: number | null;
  capMinor: string | null;
  minPurchaseMinor: string | null;
  installments: number | null;
  weekdays: number[];
  validFrom: string;
  validTo: string | null;
  activation: string | null;
  stackable: boolean;
  priority: number;
  terms: string | null;
  reference: string | null;
  source: string;
  status: "BORRADOR" | "ACTIVO" | "PAUSADO";
  vencido: boolean;
  confirmedAt: string | null;
};

export type ConvenioParaGuardar = {
  entity: string;
  type: TipoDeConvenio;
  channel: CanalDeConvenio;
  cardBrand: string | null;
  issuerName: string | null;
  cardType: string | null;
  campaignId: string | null;
  percentBps: number | null;
  capMinor: string | null;
  minPurchaseMinor: string | null;
  installments: number | null;
  weekdays: number[];
  validFrom: string;
  validTo: string | null;
  activation: string | null;
  stackable: boolean;
  terms: string | null;
  reference: string | null;
};

/** Lo que se escribe en el formulario (todo texto). */
export type FormularioDeConvenio = {
  entity: string;
  type: TipoDeConvenio;
  channel: CanalDeConvenio;
  cardBrand: string;
  issuerName: string;
  cardType: string;
  campaignId: string;
  porcentaje: string;
  tope: string;
  minimo: string;
  cuotas: string;
  weekdays: number[];
  validFrom: string;
  validTo: string;
  activation: string;
  stackable: boolean;
  terms: string;
  reference: string;
};

export const TITULO_TIPO: Record<TipoDeConvenio, string> = {
  DESCUENTO_INMEDIATO: "Descuento inmediato",
  REINTEGRO: "Reintegro del banco",
  CUOTAS_SIN_INTERES: "Cuotas sin interés por convenio",
};

export const AYUDA_TIPO: Record<TipoDeConvenio, string> = {
  DESCUENTO_INMEDIATO:
    "Baja lo que se cobra. Sólo se aplica si el procesador confirma la tarjeta antes del cobro; un descuento que exige un banco emisor se informa pero no se descuenta.",
  REINTEGRO:
    "Lo devuelve el banco después de la compra. Se informa al cliente y no baja lo que se cobra.",
  CUOTAS_SIN_INTERES:
    "Las financia el emisor o el procesador según el acuerdo. Se informan; las aplica el procesador.",
};

export const TITULO_CANAL: Record<CanalDeConvenio, string> = {
  TARJETA: "Pagando con tarjeta",
  MODO: "Pagando con MODO",
  BILLETERA_MP: "Pagando con la billetera de Mercado Pago",
};

export const MARCAS = [
  { value: "", label: "Cualquier tarjeta" },
  { value: "visa", label: "Visa" },
  { value: "master", label: "Mastercard" },
  { value: "amex", label: "American Express" },
  { value: "naranja", label: "Naranja X" },
  { value: "cabal", label: "Cabal" },
  { value: "debvisa", label: "Visa Débito" },
  { value: "debmaster", label: "Mastercard Débito" },
  { value: "maestro", label: "Maestro" },
];

export const TIPOS_DE_TARJETA = [
  { value: "", label: "Crédito o débito" },
  { value: "credit_card", label: "Sólo crédito" },
  { value: "debit_card", label: "Sólo débito" },
];

export const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

const nulo = (texto: string) => texto.trim() || null;

export const formularioVacio = (hoy: string): FormularioDeConvenio => ({
  entity: "",
  type: "REINTEGRO",
  channel: "TARJETA",
  cardBrand: "",
  issuerName: "",
  cardType: "",
  campaignId: "",
  porcentaje: "",
  tope: "",
  minimo: "",
  cuotas: "",
  weekdays: [],
  validFrom: hoy,
  validTo: "",
  activation: "",
  stackable: false,
  terms: "",
  reference: "",
});

const centavosATexto = (minor: string | null) =>
  minor
    ? (Number(minor) / 100).toLocaleString("es-AR", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      })
    : "";

export const formularioDe = (c: Convenio): FormularioDeConvenio => ({
  entity: c.entity,
  type: c.type,
  channel: c.channel,
  cardBrand: c.cardBrand ?? "",
  issuerName: c.issuerName ?? "",
  cardType: c.cardType ?? "",
  campaignId: c.campaignId ?? "",
  porcentaje: c.percentBps ? String(c.percentBps / 100).replace(".", ",") : "",
  tope: centavosATexto(c.capMinor),
  minimo: centavosATexto(c.minPurchaseMinor),
  cuotas: c.installments ? String(c.installments) : "",
  weekdays: c.weekdays,
  validFrom: c.validFrom,
  validTo: c.validTo ?? "",
  activation: c.activation ?? "",
  stackable: c.stackable,
  terms: c.terms ?? "",
  reference: c.reference ?? "",
});

/** El formulario listo para mandar, o el primer problema para mostrar. */
export function convenioParaGuardar(
  f: FormularioDeConvenio,
): { datos: ConvenioParaGuardar } | { problema: string } {
  if (!f.entity.trim()) return { problema: "Escribí el banco o la entidad." };
  const cuotas = f.type === "CUOTAS_SIN_INTERES";
  const percentBps = cuotas ? null : porcentajeABps(f.porcentaje);
  if (!cuotas && (!percentBps || percentBps > 10_000))
    return { problema: "Escribí el porcentaje (por ejemplo 20)." };
  const installments = cuotas ? Number(f.cuotas) : null;
  if (
    cuotas &&
    (!Number.isInteger(installments) || installments! < 2 || installments! > 36)
  )
    return { problema: "Elegí cuántas cuotas sin interés da el convenio." };
  const tope = !cuotas && f.tope.trim() ? pesosAMinor(f.tope) : null;
  if (!cuotas && f.tope.trim() && !tope) return { problema: "Revisá el tope." };
  const minimo = f.minimo.trim() ? pesosAMinor(f.minimo) : null;
  if (f.minimo.trim() && !minimo)
    return { problema: "Revisá la compra mínima." };
  if (!f.validFrom) return { problema: "Elegí desde cuándo vale." };
  if (f.validTo && f.validTo < f.validFrom)
    return { problema: "La fecha de fin tiene que ser posterior al inicio." };
  return {
    datos: {
      entity: f.entity.trim(),
      type: f.type,
      channel: f.channel,
      cardBrand: f.channel === "TARJETA" ? nulo(f.cardBrand) : null,
      issuerName: nulo(f.issuerName),
      cardType: f.channel === "TARJETA" ? nulo(f.cardType) : null,
      campaignId: nulo(f.campaignId),
      percentBps,
      capMinor: tope ? String(tope) : null,
      minPurchaseMinor: minimo ? String(minimo) : null,
      installments,
      weekdays: [...f.weekdays].sort(),
      validFrom: f.validFrom,
      validTo: f.validTo || null,
      activation: nulo(f.activation),
      stackable: f.stackable,
      terms: nulo(f.terms),
      reference: nulo(f.reference),
    },
  };
}

/** «20 % de reintegro, tope $10.000» para la lista. */
export function resumenDeConvenio(c: Convenio): string {
  const pesos = (minor: string) =>
    `$${(Number(minor) / 100).toLocaleString("es-AR")}`;
  const marca = MARCAS.find((m) => m.value === c.cardBrand)?.label;
  const partes = [
    c.type === "CUOTAS_SIN_INTERES"
      ? `${c.installments} cuotas sin interés`
      : `${(c.percentBps ?? 0) / 100} % ${c.type === "REINTEGRO" ? "de reintegro" : "de descuento"}`,
    c.capMinor ? `tope ${pesos(c.capMinor)}` : null,
    marca && c.cardBrand ? marca : null,
    c.issuerName,
    c.channel !== "TARJETA" ? TITULO_CANAL[c.channel] : null,
    c.weekdays.length && c.weekdays.length < 7
      ? c.weekdays.map((d) => DIAS[d]).join(", ")
      : null,
  ];
  return partes.filter(Boolean).join(" · ");
}

/** Estado para la lista: vencido sale de la fecha aunque siga activo. */
export function estadoDeConvenio(c: Convenio): {
  texto: string;
  tono: "bien" | "atencion" | "neutro";
} {
  if (c.vencido) return { texto: "Vencido", tono: "neutro" };
  if (c.status === "ACTIVO") return { texto: "Activo", tono: "bien" };
  if (c.status === "PAUSADO") return { texto: "Pausado", tono: "atencion" };
  return { texto: "Borrador", tono: "atencion" };
}
