import { minimoParaEscribir } from "./catalogo-online";
import { pesosAMinor, porcentajeABps } from "./oferta-formulario";
import {
  pesosTexto,
  reglasDe,
  textoPuntos,
  type ConfiguracionPuntos,
  type FormaDeSumar,
} from "./puntos-api";
import { descuentoDePuntos, puntosPorMonto } from "./puntos-reglas";

/**
 * Formulario de la configuración de puntos (SISTEMA-129): lo que se escribe
 * en pantalla y cómo se convierte a lo que guarda la API.
 */
export type FormularioPuntos = {
  paused: boolean;
  posActive: boolean;
  catalogActive: boolean;
  earnMode: FormaDeSumar;
  /** "10" o "12,5". */
  porcentaje: string;
  /** "1.000" (pesos). */
  cadaPesos: string;
  /** "[5] puntos = $[1]": cuántos puntos y cuánto descuentan. */
  puntosPorValor: string;
  valorPunto: string;
  /** Si hay un mínimo de puntos para canjear. */
  conMinimo: boolean;
  minimo: string;
  /** Parte máxima de la compra que se paga con puntos ("100"). */
  tope: string;
  /** "" = no vencen; si no, meses. */
  vencimiento: string;
};

export const OPCIONES_VENCIMIENTO = [
  { value: "", label: "No vencen" },
  { value: "3", label: "A los 3 meses" },
  { value: "6", label: "A los 6 meses" },
  { value: "12", label: "A los 12 meses" },
  { value: "18", label: "A los 18 meses" },
  { value: "24", label: "A los 24 meses" },
];

export const OPCIONES_FORMA = [
  { value: "PERCENT", label: "Porcentaje de la compra" },
  { value: "PER_AMOUNT", label: "1 punto cada $X" },
];

const bpsATexto = (bps: number | null) =>
  bps === null ? "" : String(bps / 100).replace(".", ",");

export function formularioDe(
  configuracion: ConfiguracionPuntos,
): FormularioPuntos {
  const meses = configuracion.expiryMonths;
  return {
    paused: configuracion.paused,
    posActive: configuracion.posActive,
    catalogActive: configuracion.catalogActive,
    earnMode: configuracion.earnMode,
    porcentaje: bpsATexto(configuracion.earnPercentBps ?? 1000),
    cadaPesos: minimoParaEscribir(configuracion.earnStepMinor ?? "100000"),
    puntosPorValor: String(configuracion.pointsPerValue ?? 1),
    valorPunto: minimoParaEscribir(configuracion.pointValueMinor),
    conMinimo: configuracion.minRedeemPoints > 0,
    minimo:
      configuracion.minRedeemPoints > 0
        ? String(configuracion.minRedeemPoints)
        : "",
    tope: bpsATexto(configuracion.maxRedeemPercentBps),
    // Un vencimiento guardado que no está en la lista se agrega igual.
    vencimiento: meses ? String(meses) : "",
  };
}

/** Opciones de vencimiento, con la guardada aunque no sea de las de siempre. */
export function opcionesVencimiento(actual: string) {
  if (!actual || OPCIONES_VENCIMIENTO.some((o) => o.value === actual))
    return OPCIONES_VENCIMIENTO;
  return [
    ...OPCIONES_VENCIMIENTO,
    { value: actual, label: `A los ${actual} meses` },
  ];
}

/** Lo que se manda a la API, o el error a mostrar. */
export function configuracionDe(
  formulario: FormularioPuntos,
): { configuracion: ConfiguracionPuntos } | { error: string } {
  let earnPercentBps: number | null = null;
  let earnStepMinor: string | null = null;
  if (formulario.earnMode === "PERCENT") {
    earnPercentBps = porcentajeABps(formulario.porcentaje);
    if (!earnPercentBps)
      return {
        error:
          "Escribí qué porcentaje de la compra vuelve en puntos (hasta 100 %).",
      };
  } else {
    const cada = pesosAMinor(formulario.cadaPesos);
    if (!cada) return { error: "Escribí cada cuántos pesos se suma un punto." };
    earnStepMinor = String(cada);
  }
  const valor = pesosAMinor(formulario.valorPunto);
  if (!valor) return { error: "Escribí cuántos pesos descuentan los puntos." };
  const puntosPorValor = Number(formulario.puntosPorValor);
  if (
    !Number.isInteger(puntosPorValor) ||
    puntosPorValor < 1 ||
    puntosPorValor > 1_000_000
  )
    return { error: "Escribí cuántos puntos hacen falta para ese descuento." };
  // Sin mínimo: se canjea desde 1 punto. Con mínimo, la farmacia elige cuántos.
  const minimo = formulario.conMinimo ? Number(formulario.minimo) : 0;
  if (
    formulario.conMinimo &&
    (!formulario.minimo.trim() ||
      !Number.isInteger(minimo) ||
      minimo < 1 ||
      minimo > 100_000_000)
  )
    return {
      error: "Escribí desde cuántos puntos se pueden canjear.",
    };
  const tope = porcentajeABps(formulario.tope);
  if (!tope)
    return {
      error:
        "Escribí qué parte de la compra se puede pagar con puntos (hasta 100 %).",
    };
  return {
    configuracion: {
      paused: formulario.paused,
      posActive: formulario.posActive,
      catalogActive: formulario.catalogActive,
      earnMode: formulario.earnMode,
      earnPercentBps,
      earnStepMinor,
      pointValueMinor: String(valor),
      pointsPerValue: puntosPorValor,
      minRedeemPoints: minimo,
      maxRedeemPercentBps: tope,
      expiryMonths: formulario.vencimiento
        ? Number(formulario.vencimiento)
        : null,
    },
  };
}

/** Ejemplo en una línea con lo que está escrito. */
export function ejemploPuntos(formulario: FormularioPuntos): string | null {
  const resultado = configuracionDe(formulario);
  if ("error" in resultado) return null;
  const reglas = reglasDe(resultado.configuracion);
  const compra =
    formulario.earnMode === "PER_AMOUNT" && reglas.earnStepMinor
      ? reglas.earnStepMinor * 10n
      : 1_000_000n;
  const puntos = puntosPorMonto(reglas, compra);
  const valen = descuentoDePuntos(reglas, puntos);
  return `Una compra de ${pesosTexto(compra)} suma ${textoPuntos(puntos)}, que valen ${pesosTexto(valen)} en la próxima compra.`;
}
