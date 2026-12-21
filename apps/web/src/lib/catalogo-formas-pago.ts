import type {
  DatosDeTransferencia,
  FormaDelCatalogo,
  FormasDePagoParaGuardar,
} from "./catalogo-online-api";
import { avisoCuit, digitosCuit } from "./cuit";

/**
 * Configuración → Formas de pago del catálogo (SISTEMA-179). La API es la
 * autoridad (revisa todo otra vez); acá se avisa mientras se escribe.
 */

export const TITULO_FORMA: Record<FormaDelCatalogo, string> = {
  CASH: "Efectivo",
  TRANSFER: "Transferencia",
  CARD: "Tarjeta de crédito o débito",
  MERCADO_PAGO: "Mercado Pago",
};

export const AYUDA_FORMA: Record<FormaDelCatalogo, string> = {
  CASH: "Para farmacias con reparto propio: el cliente paga al recibir el pedido o al retirarlo.",
  TRANSFER:
    "Al confirmar el pedido, el cliente ve tus cuentas (CBU, CVU o alias) para transferir y puede adjuntar el comprobante. Vos marcás «Pago recibido».",
  CARD: "El cliente paga con tarjeta al enviar el pedido, con el formulario de Mercado Pago, en tu cuenta.",
  MERCADO_PAGO:
    "El cliente paga con su cuenta de Mercado Pago al enviar el pedido. La plata entra a tu cuenta.",
};

/** Cuentas para transferir que se pueden cargar (como la API). */
export const MAXIMO_CUENTAS = 5;

export const cuentaVacia = (): DatosDeTransferencia => ({
  cbu: null,
  alias: null,
  titular: null,
  cuit: null,
  banco: null,
  nota: null,
});

const PESOS_1 = [7, 1, 3, 9, 7, 1, 3];
const PESOS_2 = [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3];
const verificador = (digitos: string, pesos: readonly number[]) =>
  (10 - (pesos.reduce((s, p, i) => s + p * Number(digitos[i]), 0) % 10)) % 10;

/** Deja sólo los números del CBU/CVU (hasta 22) de lo que se escribió o pegó. */
export const digitosCbu = (texto: string) =>
  texto.replace(/\D/g, "").slice(0, 22);

/** CBU o CVU de 22 números con sus dos dígitos verificadores (como la API). */
export function cbuValido(digitos: string) {
  return (
    /^\d{22}$/.test(digitos) &&
    verificador(digitos.slice(0, 7), PESOS_1) === Number(digitos[7]) &&
    verificador(digitos.slice(8, 21), PESOS_2) === Number(digitos[21])
  );
}

/** CBU/CVU en grupos de cuatro, como se lee en el banco. */
export const cbuLegible = (texto: string) =>
  digitosCbu(texto).replace(/(\d{4})(?=\d)/g, "$1 ");

/** Aviso debajo del CBU/CVU, o null. */
export function avisoCbu(digitos: string) {
  if (!digitos) return null;
  const faltan = 22 - digitos.length;
  if (faltan > 0)
    return faltan === 1 ? "Falta 1 número." : `Faltan ${faltan} números.`;
  return cbuValido(digitos)
    ? null
    : "Revisá el CBU o CVU: los dígitos verificadores no coinciden.";
}

/** Aviso debajo del alias, o null. */
export function avisoAlias(alias: string) {
  const limpio = alias.trim();
  if (!limpio) return null;
  return /^[A-Za-z0-9.-]{6,20}$/.test(limpio)
    ? null
    : "El alias lleva de 6 a 20 letras, números, puntos o guiones.";
}

const estaVacia = (c: DatosDeTransferencia) =>
  [c.cbu, c.alias, c.titular, c.cuit, c.banco, c.nota].every(
    (valor) => !(valor ?? "").trim(),
  );

/** El primer problema de una cuenta cargada, o null. */
export function problemaDeCuenta(c: DatosDeTransferencia) {
  const cbu = digitosCbu(c.cbu ?? "");
  const cuit = digitosCuit(c.cuit ?? "");
  const aviso = avisoCbu(cbu) ?? avisoAlias(c.alias ?? "") ?? avisoCuit(cuit);
  if (aviso) return aviso;
  if (!cbu && !(c.alias ?? "").trim())
    return "Cargá el CBU, el CVU o el alias.";
  if (!(c.titular ?? "").trim())
    return "Escribí a nombre de quién está la cuenta.";
  if (!cuit) return "Escribí el CUIT del titular.";
  return null;
}

/** Lo que impide guardar (el primer problema), o null. */
export function problemaDeFormasDePago(datos: FormasDePagoParaGuardar) {
  const cargadas = datos.cuentas.filter((cuenta) => !estaVacia(cuenta));
  if (cargadas.length > MAXIMO_CUENTAS)
    return `Se pueden cargar hasta ${MAXIMO_CUENTAS} cuentas.`;
  for (const [indice, cuenta] of cargadas.entries()) {
    const problema = problemaDeCuenta(cuenta);
    if (problema)
      return cargadas.length > 1
        ? `Cuenta ${indice + 1}: ${problema.charAt(0).toLowerCase()}${problema.slice(1)}`
        : problema;
  }
  if (datos.transferEnabled && !cargadas.length)
    return "Para cobrar por transferencia cargá al menos una cuenta.";
  return null;
}

/** Una cuenta como se manda: sólo números en CBU y CUIT, vacíos como null. */
export function cuentaParaGuardar(
  c: DatosDeTransferencia,
): DatosDeTransferencia {
  const texto = (valor: string | null) => valor?.trim() || null;
  return {
    cbu: digitosCbu(c.cbu ?? "") || null,
    alias: texto(c.alias),
    titular: texto(c.titular),
    cuit: digitosCuit(c.cuit ?? "") || null,
    banco: texto(c.banco),
    nota: texto(c.nota),
  };
}

/** Las cuentas como se mandan (sin las que quedaron vacías). */
export const cuentasParaGuardar = (cuentas: readonly DatosDeTransferencia[]) =>
  cuentas.filter((cuenta) => !estaVacia(cuenta)).map(cuentaParaGuardar);

/** Para saber si hay algo sin guardar. */
export const firmaDeFormas = (datos: FormasDePagoParaGuardar) =>
  JSON.stringify({ ...datos, cuentas: cuentasParaGuardar(datos.cuentas) });

/** «Mercado Pago · CVU terminado en 1239» o «alias farmacia.sol». */
export function resumenDeCuenta(cuenta: {
  banco: string | null;
  cbu: string | null;
  alias: string | null;
}) {
  const dato = cuenta.cbu
    ? `${cuenta.cbu.startsWith("000") ? "CVU" : "CBU"} terminado en ${cuenta.cbu.slice(-4)}`
    : `alias ${cuenta.alias ?? ""}`;
  return cuenta.banco ? `${cuenta.banco} · ${dato}` : dato;
}
