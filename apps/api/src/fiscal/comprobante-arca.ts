import { createHash } from "node:crypto";
import { BadRequestException } from "@nestjs/common";
import type { FiscalDocument } from "@prisma/client";
import {
  CODIGO_DE_ALICUOTA,
  admiteNotaDeCredito,
  esTipoDeFactura,
  leerDesglose,
  letraDelTipo,
  llevaIva,
  notaDeCreditoDe,
  notaDeDebitoDe,
  totalDelDesglose,
} from "@gestion/fiscal";
import { obj, str, list } from "./arca-soap";
import { esPuntoValido } from "./puntos-arca";
import {
  type FiscalEnvironment,
  assertFiscalEnvironment,
} from "./fiscal-environment";

// Pasa un comprobante guardado al pedido de ARCA y compara lo que ARCA contesta.
// Es el mismo en prueba y en producción (SISTEMA-207): lo que se prueba en
// homologación es lo que después sale en real. No consulta la base ni la red.

/** ARCA admite importes de 13 enteros y 2 decimales. */
export const TOPE_COMPROBANTE_MINOR = 999_999_999_999_999n;
const MAYOR_NUMERO = 99_999_999;

export function validFiscalDate(value: string) {
  if (!/^\d{8}$/.test(value)) return false;
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  const date = new Date(iso);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso
  );
}

/** Lo que se le informa a ARCA de un comprobante. Los importes, en centavos. */
export type ContenidoFiscal = {
  ambiente: FiscalEnvironment;
  cuit: string;
  punto: number;
  tipo: number;
  fecha: string;
  concepto: number;
  docTipo: number;
  docNro: string;
  condicionIva: number;
  total: string;
  noGravado: string;
  neto: string;
  exento: string;
  tributos: string;
  iva: string;
  moneda: string;
  /** El comprobante que corrige una nota. */
  asociado: {
    tipo: number;
    punto: number;
    numero: number;
    cuit: string;
    fecha: string;
  } | null;
  // Sólo cuando corresponden: la huella de una C de productos no cambia.
  /** A y B: base e IVA de cada alícuota. */
  alicuotas?: { codigo: number; base: string; iva: string }[];
  /** Con servicios: cuándo se prestaron y cuándo vence el pago. */
  servicio?: { desde: string; hasta: string; vence: string };
};

/** Los importes de una A o una B, si cierran con el total. */
function importesConIva(doc: FiscalDocument) {
  const desglose = leerDesglose(doc.vatDetail);
  if (
    !desglose ||
    totalDelDesglose(desglose) !== doc.totalMinor ||
    BigInt(desglose.netoGravadoMinor) !== doc.netMinor ||
    BigInt(desglose.ivaMinor) !== doc.vatMinor ||
    BigInt(desglose.exentoMinor) !== doc.exemptMinor
  )
    throw new BadRequestException(
      "El IVA del comprobante no coincide con su total. No se envió nada.",
    );
  return {
    neto: desglose.netoGravadoMinor,
    exento: desglose.exentoMinor,
    iva: desglose.ivaMinor,
    alicuotas: desglose.alicuotas.map(({ alicuota, baseMinor, ivaMinor }) => ({
      codigo: CODIGO_DE_ALICUOTA[alicuota],
      base: baseMinor,
      iva: ivaMinor,
    })),
  };
}

/**
 * La nota corresponde a ese comprobante: autorizado, del mismo emisor y
 * receptor. La de crédito no puede superarlo y es de la misma venta; la de
 * débito es un cargo aparte, con su propia venta.
 */
function corrigeA(doc: FiscalDocument, original?: FiscalDocument | null) {
  if (
    !original?.number ||
    original.status !== "AUTHORIZED" ||
    original.environment !== doc.environment ||
    original.id !== doc.originalId ||
    original.organizationId !== doc.organizationId ||
    original.issuerCuit !== doc.issuerCuit ||
    original.docType !== doc.docType ||
    original.docNumber !== doc.docNumber
  )
    return false;
  return doc.kind === "DEBIT_NOTE"
    ? original.sourceSaleId !== doc.sourceSaleId &&
        esTipoDeFactura(original.voucherType) &&
        doc.voucherType === notaDeDebitoDe(original.voucherType)
    : original.sourceSaleId === doc.sourceSaleId &&
        original.totalMinor >= doc.totalMinor &&
        admiteNotaDeCredito(original.voucherType) &&
        doc.voucherType === notaDeCreditoDe(original.voucherType);
}

/**
 * Datos fiscales de un comprobante, revisados. No llevan el número: recién se
 * sabe al enviar, y sin él la misma factura da siempre la misma huella.
 */
export function contenidoFiscal(
  doc: FiscalDocument,
  original?: FiscalDocument | null,
): ContenidoFiscal {
  const ambiente = doc.environment;
  assertFiscalEnvironment(ambiente);
  const esNota = doc.kind !== "INVOICE";
  if (
    !["INVOICE", "DEBIT_NOTE", "CREDIT_NOTE"].includes(doc.kind) ||
    // El tipo de una nota se revisa abajo, contra su factura.
    (!esNota && !esTipoDeFactura(doc.voucherType)) ||
    !esPuntoValido(doc.point) ||
    !/^\d{11}$/.test(doc.issuerCuit) ||
    ![80, 96, 99].includes(doc.docType) ||
    ![1, 4, 5, 6].includes(doc.recipientVatId) ||
    !/^\d{1,11}$/.test(doc.docNumber) ||
    (doc.docType === 99 ? doc.docNumber !== "0" : Number(doc.docNumber) <= 0) ||
    // La A es siempre a un CUIT.
    (letraDelTipo(doc.voucherType) === "A" && doc.docType !== 80) ||
    ![1, 2, 3].includes(doc.concept) ||
    (doc.concept === 1
      ? doc.serviceDate !== null
      : !validFiscalDate(doc.serviceDate ?? "")) ||
    !validFiscalDate(doc.date) ||
    doc.totalMinor <= 0n ||
    doc.totalMinor > TOPE_COMPROBANTE_MINOR
  )
    throw new BadRequestException(
      "El comprobante tiene datos que ARCA no admite. No se envió nada.",
    );
  if (esNota && !corrigeA(doc, original))
    throw new BadRequestException(
      `La nota de ${doc.kind === "DEBIT_NOTE" ? "débito" : "crédito"} requiere la factura original autorizada del mismo emisor y receptor.`,
    );
  const total = doc.totalMinor.toString();
  const { alicuotas, ...conIva } = llevaIva(doc.voucherType)
    ? importesConIva(doc)
    : { neto: total, exento: "0", iva: "0", alicuotas: [] };
  return {
    ambiente,
    cuit: doc.issuerCuit,
    punto: doc.point,
    tipo: doc.voucherType,
    fecha: doc.date,
    concepto: doc.concept,
    docTipo: doc.docType,
    docNro: doc.docNumber,
    condicionIva: doc.recipientVatId,
    total,
    noGravado: "0",
    neto: conIva.neto,
    exento: conIva.exento,
    tributos: "0",
    iva: conIva.iva,
    moneda: "PES",
    asociado:
      esNota && original?.number
        ? {
            tipo: original.voucherType,
            punto: original.point,
            numero: original.number,
            cuit: original.issuerCuit,
            fecha: original.date,
          }
        : null,
    ...(alicuotas.length ? { alicuotas } : {}),
    ...(doc.serviceDate
      ? {
          servicio: {
            desde: doc.serviceDate,
            hasta: doc.serviceDate,
            vence: doc.date,
          },
        }
      : {}),
  };
}

/** Huella de los datos fiscales: dos envíos iguales dan la misma. */
export const huellaFiscal = (contenido: ContenidoFiscal) =>
  createHash("sha256").update(JSON.stringify(contenido)).digest("hex");

/** Centavos en el formato de ARCA. El cero va sin decimales. */
function importe(centavos: string) {
  const valor = BigInt(centavos);
  return valor === 0n
    ? "0"
    : `${valor / 100n}.${String(valor % 100n).padStart(2, "0")}`;
}

/** Cuerpo de FECAESolicitar para un solo comprobante. */
export function pedidoDeCae(contenido: ContenidoFiscal, numero: number) {
  if (!Number.isInteger(numero) || numero < 1 || numero > MAYOR_NUMERO)
    throw new BadRequestException("El número del comprobante no es válido.");
  const c = contenido;
  const asociado = c.asociado
    ? `<CbtesAsoc><CbteAsoc><Tipo>${c.asociado.tipo}</Tipo><PtoVta>${c.asociado.punto}</PtoVta><Nro>${c.asociado.numero}</Nro><Cuit>${c.asociado.cuit}</Cuit><CbteFch>${c.asociado.fecha}</CbteFch></CbteAsoc></CbtesAsoc>`
    : "";
  const servicio = c.servicio
    ? `<FchServDesde>${c.servicio.desde}</FchServDesde><FchServHasta>${c.servicio.hasta}</FchServHasta><FchVtoPago>${c.servicio.vence}</FchVtoPago>`
    : "";
  const iva = c.alicuotas
    ? `<Iva>${c.alicuotas.map((a) => `<AlicIva><Id>${a.codigo}</Id><BaseImp>${importe(a.base)}</BaseImp><Importe>${importe(a.iva)}</Importe></AlicIva>`).join("")}</Iva>`
    : "";
  return `<FeCAEReq><FeCabReq><CantReg>1</CantReg><PtoVta>${c.punto}</PtoVta><CbteTipo>${c.tipo}</CbteTipo></FeCabReq><FeDetReq><FECAEDetRequest><Concepto>${c.concepto}</Concepto><DocTipo>${c.docTipo}</DocTipo><DocNro>${c.docNro}</DocNro><CbteDesde>${numero}</CbteDesde><CbteHasta>${numero}</CbteHasta><CbteFch>${c.fecha}</CbteFch><ImpTotal>${importe(c.total)}</ImpTotal><ImpTotConc>${importe(c.noGravado)}</ImpTotConc><ImpNeto>${importe(c.neto)}</ImpNeto><ImpOpEx>${importe(c.exento)}</ImpOpEx><ImpTrib>${importe(c.tributos)}</ImpTrib><ImpIVA>${importe(c.iva)}</ImpIVA>${servicio}<MonId>${c.moneda}</MonId><MonCotiz>1</MonCotiz><CondicionIVAReceptorId>${c.condicionIva}</CondicionIVAReceptorId>${asociado}${iva}</FECAEDetRequest></FeDetReq></FeCAEReq>`;
}

type Cae = { cae: string; caeExpires: string };

/** El CAE y su vencimiento, o null si no tienen la forma que da ARCA. */
function leerCae(cae: unknown, vence: unknown, fecha: string): Cae | null {
  return /^[1-9]\d{13}$/.test(str(cae)) &&
    validFiscalDate(str(vence)) &&
    str(vence) >= fecha
    ? { cae: str(cae), caeExpires: str(vence) }
    : null;
}

/** La respuesta de FECAESolicitar habla de este comprobante y de ningún otro. */
function esLaRespuesta(
  response: Record<string, unknown>,
  contenido: ContenidoFiscal,
  numero: number,
) {
  const head = obj(response.FeCabResp);
  const detail = obj(obj(response.FeDetResp).FECAEDetResponse);
  return (
    Number(str(head.Cuit)) === Number(contenido.cuit) &&
    str(head.CantReg) === "1" &&
    Number(str(head.PtoVta)) === contenido.punto &&
    Number(str(head.CbteTipo)) === contenido.tipo &&
    str(detail.CbteFch) === contenido.fecha &&
    Number(str(detail.DocTipo)) === contenido.docTipo &&
    str(detail.DocNro) === contenido.docNro &&
    Number(str(detail.CbteDesde)) === numero &&
    Number(str(detail.CbteHasta)) === numero
  );
}

const resultados = (response: Record<string, unknown>) => [
  str(obj(response.FeCabResp).Resultado),
  str(obj(obj(response.FeDetResp).FECAEDetResponse).Resultado),
];

/** El CAE, sólo si ARCA autorizó exactamente lo que se mandó. */
export function respuestaAutorizada(
  response: Record<string, unknown>,
  contenido: ContenidoFiscal,
  numero: number,
): Cae | null {
  const detail = obj(obj(response.FeDetResp).FECAEDetResponse);
  return resultados(response).every((valor) => valor === "A") &&
    esLaRespuesta(response, contenido, numero)
    ? leerCae(detail.CAE, detail.CAEFchVto, contenido.fecha)
    : null;
}

/**
 * ARCA rechazó este comprobante. Es lo único que libera el número: una
 * respuesta incompleta o de otro comprobante deja la duda y se consulta.
 */
export const respuestaRechazada = (
  response: Record<string, unknown>,
  contenido: ContenidoFiscal,
  numero: number,
) =>
  resultados(response).every((valor) => valor === "R") &&
  esLaRespuesta(response, contenido, numero);

/** Importe de ARCA en centavos; null si no vino o no es un número. */
function centavos(valor: unknown) {
  const texto = str(valor);
  const numero = Number(texto);
  return texto !== "" && Number.isFinite(numero)
    ? BigInt(Math.round(numero * 100)).toString()
    : null;
}

/** El CAE de lo que ARCA tiene guardado, sólo si es exactamente lo enviado. */
export function consultaCoincide(
  result: Record<string, unknown>,
  contenido: ContenidoFiscal,
  numero: number,
): Cae | null {
  const c = contenido;
  if (c.asociado) {
    const asociados = list(obj(result.CbtesAsoc).CbteAsoc).map(obj);
    if (
      asociados.length !== 1 ||
      Number(str(asociados[0]!.Tipo)) !== c.asociado.tipo ||
      Number(str(asociados[0]!.PtoVta)) !== c.asociado.punto ||
      Number(str(asociados[0]!.Nro)) !== c.asociado.numero
    )
      return null;
  }
  return str(result.Resultado) === "A" &&
    Number(str(result.PtoVta)) === c.punto &&
    Number(str(result.CbteTipo)) === c.tipo &&
    Number(str(result.CbteDesde)) === numero &&
    Number(str(result.CbteHasta)) === numero &&
    str(result.CbteFch) === c.fecha &&
    Number(str(result.DocTipo)) === c.docTipo &&
    str(result.DocNro) === c.docNro &&
    str(result.Concepto) === String(c.concepto) &&
    str(result.MonId) === c.moneda &&
    Number(str(result.MonCotiz)) === 1 &&
    centavos(result.ImpTotal) === c.total &&
    centavos(result.ImpNeto) === c.neto &&
    centavos(result.ImpIVA) === c.iva &&
    centavos(result.ImpTrib) === c.tributos &&
    centavos(result.ImpOpEx) === c.exento &&
    centavos(result.ImpTotConc) === c.noGravado
    ? leerCae(result.CodAutorizacion, result.FchVto, c.fecha)
    : null;
}

/**
 * ARCA tiene ese número autorizado con otra fecha, otro cliente u otro total: es
 * un comprobante completo que no es el nuestro. Si la diferencia es otra no
 * alcanza para afirmarlo, y el nuestro sigue sin confirmar.
 */
export function esOtroComprobante(
  result: Record<string, unknown>,
  contenido: ContenidoFiscal,
  numero: number,
) {
  const c = contenido;
  const [desde, hasta] = [str(result.CbteDesde), str(result.CbteHasta)];
  const total = centavos(result.ImpTotal);
  const completo =
    str(result.Resultado) === "A" &&
    Number(str(result.PtoVta)) === c.punto &&
    Number(str(result.CbteTipo)) === c.tipo &&
    /^\d+$/.test(desde) &&
    Number(desde) <= numero &&
    Number(hasta) >= numero &&
    validFiscalDate(str(result.CbteFch)) &&
    /^\d+$/.test(str(result.DocTipo)) &&
    /^\d+$/.test(str(result.DocNro)) &&
    total !== null &&
    /^[1-9]\d{13}$/.test(str(result.CodAutorizacion));
  return (
    completo &&
    (Number(desde) !== numero ||
      Number(hasta) !== numero ||
      str(result.CbteFch) !== c.fecha ||
      Number(str(result.DocTipo)) !== c.docTipo ||
      Number(str(result.DocNro)) !== Number(c.docNro) ||
      total !== c.total)
  );
}
