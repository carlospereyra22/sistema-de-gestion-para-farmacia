import { BadRequestException } from "@nestjs/common";

import { archivoDelChat } from "./catalogo-chat-archivos";

/**
 * Formas de pago del catálogo online (SISTEMA-179). Cada farmacia elige qué
 * acepta: efectivo (para farmacias con reparto propio), transferencia (con sus
 * datos), tarjeta, Mercado Pago y MODO. Todas arrancan apagadas. La cuenta corriente
 * no se configura acá: depende de cada cliente.
 *
 * Reglas puras, sin base: las usan la configuración de la gestión, la portada
 * del catálogo, el alta del pedido y los comprobantes de transferencia.
 */

/** Formas de pago que la farmacia prende o apaga en la configuración. */
export const FORMAS_CONFIGURABLES = [
  "CASH",
  "TRANSFER",
  "CARD",
  "MERCADO_PAGO",
  "MODO",
] as const;
export type FormaConfigurable = (typeof FORMAS_CONFIGURABLES)[number];

/** Todo lo que puede elegir el cliente en el carrito. */
export const FORMAS_DEL_PEDIDO = [...FORMAS_CONFIGURABLES, "ACCOUNT"] as const;
export type FormaDePagoDelPedido = (typeof FORMAS_DEL_PEDIDO)[number];

/** Quién cobra con tarjeta. Hoy sólo Mercado Pago; Payway, después. */
export const PROVEEDORES_DE_TARJETA = ["MERCADO_PAGO"] as const;
export type ProveedorDeTarjeta = (typeof PROVEEDORES_DE_TARJETA)[number];

/**
 * Cobro con tarjeta y con la billetera de Mercado Pago (SISTEMA-179, etapa
 * 2). Se deja como llave para apagarlos de golpe si hiciera falta.
 */
export const COBRO_ONLINE_LISTO = { tarjeta: true, mercadoPago: true };

export type DatosDeTransferencia = {
  cbu: string | null;
  alias: string | null;
  titular: string | null;
  cuit: string | null;
  banco: string | null;
  nota: string | null;
};

export type AjustesDePago = {
  cashEnabled: boolean;
  transferEnabled: boolean;
  cardEnabled: boolean;
  mercadoPagoEnabled: boolean;
  modoEnabled: boolean;
  /** Cuántas cuentas para transferir tiene cargadas (todas válidas). */
  cuentasDeTransferencia: number;
};

/** Con el efectivo prendido, en qué entregas vale (SISTEMA-182). */
export type EfectivoPorEntrega = {
  cashDeliveryEnabled: boolean;
  cashPickupEnabled: boolean;
};

/** Si el cliente puede pagar en efectivo con esa entrega. */
export const efectivoVale = (
  ajustes: EfectivoPorEntrega,
  entrega: "PICKUP" | "DELIVERY",
) =>
  entrega === "DELIVERY"
    ? ajustes.cashDeliveryEnabled
    : ajustes.cashPickupEnabled;

/** Lo que falta para guardar el efectivo; null si está bien. */
export function problemaDelEfectivo(
  cashEnabled: boolean,
  ajustes: EfectivoPorEntrega,
): string | null {
  if (cashEnabled && !ajustes.cashDeliveryEnabled && !ajustes.cashPickupEnabled)
    return "Elegí si el efectivo vale con envío, al retirar o en los dos casos.";
  return null;
}

/** El aviso al cliente que eligió efectivo con una entrega en la que no vale. */
export const efectivoNoVale = (entrega: "PICKUP" | "DELIVERY") =>
  entrega === "DELIVERY"
    ? "El local acepta efectivo sólo al retirar en el local. Elegí retiro u otra forma de pago."
    : "El local acepta efectivo sólo con envío a domicilio. Elegí envío u otra forma de pago.";

/** Estado de la cuenta de Mercado Pago de la farmacia, para tarjeta y billetera. */
export type EstadoMercadoPago = {
  /** La plataforma habilitó el módulo para la farmacia. */
  habilitado: boolean;
  /** Hay una cuenta conectada y Mercado Pago no rechazó el permiso. */
  conectada: boolean;
  /** Tiene la clave pública que pide el formulario de tarjeta. */
  conClavePublica: boolean;
  /** La cuenta está habilitada para el catálogo (aparte del QR). */
  enCatalogo: boolean;
};

/** Las cuentas de la empresa con las que se cobra online. */
export type CuentasDeCobro = {
  mercadoPago: EstadoMercadoPago;
  /**
   * La de MODO (SISTEMA-225): si la plataforma la habilitó para la empresa y
   * qué falta para cobrar (null si ya se puede).
   */
  modo: { habilitado: boolean; motivo: string | null };
};

const PESOS_CBU_BLOQUE_1 = [7, 1, 3, 9, 7, 1, 3];
const PESOS_CBU_BLOQUE_2 = [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3];
const PESOS_CUIT = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

const verificadorCbu = (digitos: string, pesos: readonly number[]) => {
  const suma = pesos.reduce((s, p, i) => s + p * Number(digitos[i]), 0);
  return (10 - (suma % 10)) % 10;
};

/** Deja sólo los números de lo que se escribió o pegó (con espacios o guiones). */
export const soloNumeros = (valor: string) => valor.replace(/\D/g, "");

/**
 * CBU o CVU: 22 números en dos bloques, cada uno con su dígito verificador
 * (el CVU de las billeteras usa el mismo cálculo y empieza con 000).
 */
export function cbuValido(valor: string) {
  if (!/^\d{22}$/.test(valor)) return false;
  return (
    verificadorCbu(valor.slice(0, 7), PESOS_CBU_BLOQUE_1) ===
      Number(valor[7]) &&
    verificadorCbu(valor.slice(8, 21), PESOS_CBU_BLOQUE_2) === Number(valor[21])
  );
}

/** Alias de CBU/CVU: de 6 a 20 letras, números, puntos o guiones. */
export const aliasValido = (valor: string) =>
  /^[A-Za-z0-9.-]{6,20}$/.test(valor);

/** CUIT/CUIL de 11 números con su dígito verificador (el mismo cálculo que ARCA). */
export function cuitValido(valor: string) {
  if (!/^\d{11}$/.test(valor)) return false;
  const resto =
    11 - (PESOS_CUIT.reduce((s, p, i) => s + p * Number(valor[i]), 0) % 11);
  const verificador = resto === 11 ? 0 : resto === 10 ? 9 : resto;
  return verificador === Number(valor[10]);
}

const textoOpcional = (valor: string | null | undefined, largo: number) => {
  const limpio = (valor ?? "").replace(/\s+/g, " ").trim();
  return limpio ? limpio.slice(0, largo) : null;
};

/** Cuentas para transferir que puede cargar una farmacia. */
export const MAXIMO_CUENTAS = 5;

type CuentaEscrita = {
  cbu?: string | null;
  alias?: string | null;
  titular?: string | null;
  cuit?: string | null;
  banco?: string | null;
  nota?: string | null;
};

/** Una cuenta normalizada y su problema (o null si está bien). */
export function cuentaNueva(datos: CuentaEscrita): {
  datos: DatosDeTransferencia;
  problema: string | null;
} {
  const cbu = soloNumeros(datos.cbu ?? "") || null;
  const alias = (datos.alias ?? "").trim() || null;
  const cuit = soloNumeros(datos.cuit ?? "") || null;
  const limpios: DatosDeTransferencia = {
    cbu,
    alias,
    titular: textoOpcional(datos.titular, 120),
    cuit,
    banco: textoOpcional(datos.banco, 80),
    nota: textoOpcional(datos.nota, 200),
  };
  const problema = (() => {
    if (cbu && !cbuValido(cbu))
      return cbu.length === 22
        ? "revisá el CBU o CVU: los dígitos verificadores no coinciden."
        : "el CBU o CVU lleva 22 números.";
    if (alias && !aliasValido(alias))
      return "el alias lleva de 6 a 20 letras, números, puntos o guiones.";
    if (cuit && !cuitValido(cuit))
      return cuit.length === 11
        ? "revisá el CUIT: el dígito verificador no coincide."
        : "el CUIT lleva 11 números.";
    if (!cbu && !alias) return "cargá el CBU, el CVU o el alias.";
    if (!limpios.titular) return "escribí a nombre de quién está la cuenta.";
    if (!cuit) return "escribí el CUIT del titular.";
    return null;
  })();
  return { datos: limpios, problema };
}

const vacia = (c: CuentaEscrita) =>
  [c.cbu, c.alias, c.titular, c.cuit, c.banco, c.nota].every(
    (valor) => !(valor ?? "").trim(),
  );

const mayuscula = (texto: string) =>
  texto.charAt(0).toUpperCase() + texto.slice(1);

/**
 * Normaliza las cuentas que manda la gestión (las que quedaron vacías no
 * cuentan) y devuelve el primer problema para mostrar, o null. Toda cuenta
 * cargada tiene que estar completa; con la transferencia prendida hace falta
 * al menos una.
 */
export function cuentasNuevas(
  lista: readonly CuentaEscrita[],
  prendida: boolean,
): { cuentas: DatosDeTransferencia[]; problema: string | null } {
  const escritas = lista.filter((cuenta) => !vacia(cuenta));
  if (escritas.length > MAXIMO_CUENTAS)
    return {
      cuentas: [],
      problema: `Se pueden cargar hasta ${MAXIMO_CUENTAS} cuentas para transferir.`,
    };
  const revisadas = escritas.map(cuentaNueva);
  const conProblema = revisadas.findIndex((cuenta) => cuenta.problema);
  if (conProblema >= 0)
    return {
      cuentas: [],
      problema:
        revisadas.length > 1
          ? `Cuenta ${conProblema + 1}: ${revisadas[conProblema]!.problema}`
          : mayuscula(revisadas[conProblema]!.problema!),
    };
  if (prendida && !revisadas.length)
    return {
      cuentas: [],
      problema: "Para cobrar por transferencia cargá al menos una cuenta.",
    };
  return { cuentas: revisadas.map((cuenta) => cuenta.datos), problema: null };
}

/** Por qué una forma prendida no se ofrece (para la gestión), o null si se ofrece. */
export function motivoNoDisponible(
  forma: FormaConfigurable,
  ajustes: AjustesDePago,
  { mercadoPago, modo }: CuentasDeCobro,
  listo = COBRO_ONLINE_LISTO,
): string | null {
  switch (forma) {
    case "CASH":
      return null;
    case "TRANSFER":
      return ajustes.cuentasDeTransferencia > 0
        ? null
        : "Cargá al menos una cuenta para transferir.";
    case "CARD":
    case "MERCADO_PAGO": {
      if (forma === "CARD" ? !listo.tarjeta : !listo.mercadoPago)
        return "Todavía no está disponible en la tienda.";
      if (!mercadoPago.habilitado)
        return "Mercado Pago no está habilitado para la empresa.";
      if (!mercadoPago.conectada)
        return "Conectá la cuenta de Mercado Pago en Organización → Medios de cobro.";
      if (forma === "CARD" && !mercadoPago.conClavePublica)
        return "Volvé a conectar la cuenta de Mercado Pago para cobrar con tarjeta.";
      if (!mercadoPago.enCatalogo)
        return "Habilitá la cuenta para la tienda en Organización → Medios de cobro.";
      return null;
    }
    case "MODO":
      return modo.motivo;
  }
}

export const PRENDIDA = {
  CASH: "cashEnabled",
  TRANSFER: "transferEnabled",
  CARD: "cardEnabled",
  MERCADO_PAGO: "mercadoPagoEnabled",
  MODO: "modoEnabled",
} as const satisfies Record<FormaConfigurable, keyof AjustesDePago>;

/** Las formas que la farmacia prendió y que de verdad se pueden usar hoy. */
export function formasDisponibles(
  ajustes: AjustesDePago,
  cuentas: CuentasDeCobro,
  listo = COBRO_ONLINE_LISTO,
): FormaConfigurable[] {
  return FORMAS_CONFIGURABLES.filter(
    (forma) =>
      ajustes[PRENDIDA[forma]] &&
      motivoNoDisponible(forma, ajustes, cuentas, listo) === null,
  );
}

/**
 * A qué cuenta transfirió el cliente (SISTEMA-179): la foto que se guarda en
 * el pedido, sin la aclaración.
 */
export type CuentaTransferida = {
  banco: string | null;
  cbu: string | null;
  alias: string | null;
  titular: string;
  cuit: string;
};

export const fotoDeCuenta = (
  cuenta: DatosDeTransferencia,
): CuentaTransferida => ({
  banco: cuenta.banco,
  cbu: cuenta.cbu,
  alias: cuenta.alias,
  titular: cuenta.titular ?? "",
  cuit: cuenta.cuit ?? "",
});

const textoONulo = (valor: unknown) =>
  typeof valor === "string" && valor ? valor : null;

/** Lee la foto guardada en el pedido (JSON); null si no hay o no se entiende. */
export function leerCuentaTransferida(
  valor: unknown,
): CuentaTransferida | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const v = valor as Record<string, unknown>;
  const cbu = textoONulo(v.cbu);
  const alias = textoONulo(v.alias);
  if (!cbu && !alias) return null;
  return {
    banco: textoONulo(v.banco),
    cbu,
    alias,
    titular: textoONulo(v.titular) ?? "",
    cuit: textoONulo(v.cuit) ?? "",
  };
}

/**
 * La cuenta que queda indicada: la elegida (por su lugar en la lista) o, si
 * la farmacia tiene una sola, ésa. Null si hay varias y no se eligió ninguna.
 * Lanza el problema si se eligió una que ya no existe.
 */
export function cuentaElegida(
  cuentas: readonly DatosDeTransferencia[],
  posicion: number | undefined,
): DatosDeTransferencia | null {
  if (posicion === undefined) return cuentas.length === 1 ? cuentas[0]! : null;
  const cuenta = cuentas[posicion];
  if (!cuenta)
    throw new BadRequestException(
      "Esa cuenta ya no está. Actualizá y elegí otra.",
    );
  return cuenta;
}

/** Comprobantes de transferencia que se pueden adjuntar a un pedido. */
export const MAXIMO_COMPROBANTES = 5;

/** Extensiones de comprobante que se aceptan (también para el selector de archivos). */
export const EXTENSIONES_DE_COMPROBANTE = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".pdf",
];

/**
 * Revisa el comprobante de una transferencia: foto (JPG, PNG o WebP) o PDF de
 * hasta 10 MB. El tipo sale de la extensión y se confirma con los primeros
 * bytes, como en los archivos del chat.
 */
export function comprobanteDeTransferencia(nombre: string, contenido: Buffer) {
  const extension = /\.[^.]+$/.exec(nombre.trim())?.[0].toLowerCase() ?? "";
  if (!EXTENSIONES_DE_COMPROBANTE.includes(extension))
    throw new BadRequestException(
      "El comprobante tiene que ser una foto (JPG, PNG o WebP) o un PDF.",
    );
  return archivoDelChat(nombre, contenido);
}

/** Nombre de la forma de pago para los mensajes al cliente. */
export const NOMBRE_DE_FORMA: Record<FormaDePagoDelPedido, string> = {
  CASH: "efectivo",
  TRANSFER: "transferencia",
  CARD: "tarjeta",
  MERCADO_PAGO: "Mercado Pago",
  MODO: "MODO",
  ACCOUNT: "cuenta corriente",
};

/** "efectivo, transferencia o cuenta corriente", para decir qué puede elegir. */
export function listaDeFormas(formas: readonly FormaDePagoDelPedido[]) {
  const nombres = formas.map((forma) => NOMBRE_DE_FORMA[forma]);
  if (nombres.length <= 1) return nombres.join("");
  return `${nombres.slice(0, -1).join(", ")} o ${nombres[nombres.length - 1]}`;
}
