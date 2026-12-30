import type {
  DatosDeTransferencia,
  FormaDelCatalogo,
  FormasDePagoCatalogo,
  FormasDePagoParaGuardar,
  ProveedorDeCobro,
} from "./catalogo-online-api";
import { avisoCuit, digitosCuit } from "./cuit";
import type { OrganizationTab } from "./workspace-location";

/**
 * Configuración → Formas de pago del catálogo (SISTEMA-179). La API es la
 * autoridad (revisa todo otra vez); acá se avisa mientras se escribe.
 */

export const TITULO_FORMA: Record<FormaDelCatalogo, string> = {
  CASH: "Efectivo",
  TRANSFER: "Transferencia",
  CARD: "Tarjeta de crédito o débito",
  MERCADO_PAGO: "Mercado Pago",
  MODO: "MODO",
};

/**
 * Cómo se agrupan en la gestión (SISTEMA-179): tarjeta y billetera las cobra
 * el procesador conectado; MODO, su propia cuenta (SISTEMA-225); efectivo y
 * transferencia, el local.
 */
export const GRUPOS_DE_FORMAS: {
  titulo: string;
  online: boolean;
  formas: FormaDelCatalogo[];
}[] = [
  {
    titulo: "Tarjetas y billeteras",
    online: true,
    formas: ["CARD", "MERCADO_PAGO", "MODO"],
  },
  { titulo: "Otros medios", online: false, formas: ["CASH", "TRANSFER"] },
];

/**
 * Las cuentas que cobran online en la tienda, en orden: la del procesador
 * (tarjetas y billetera) y la de MODO, si la empresa la tiene habilitada.
 */
export function cuentasQueCobran(
  leidas: Pick<FormasDePagoCatalogo, "formas" | "proveedorTarjeta">,
): ProveedorDeCobro["proveedor"][] {
  return [
    leidas.proveedorTarjeta === "PAYWAY" ? "PAYWAY" : "MERCADO_PAGO",
    ...(leidas.formas.some(({ forma }) => forma === "MODO")
      ? (["MODO"] as const)
      : []),
  ];
}

/** Dónde se conecta cada cuenta, dentro de Organización → Medios de cobro. */
export const SECCION_DE_PROVEEDOR: Record<
  ProveedorDeCobro["proveedor"],
  OrganizationTab
> = { MERCADO_PAGO: "mercadopago", MODO: "modo", PAYWAY: "payway" };

/** Tope de cuotas del formulario de tarjeta. */
export const OPCIONES_DE_TOPE = [
  { value: "", label: "Las que ofrezca el procesador" },
  { value: "1", label: "Sólo en un pago" },
  ...[3, 6, 9, 12, 18, 24].map((n) => ({
    value: String(n),
    label: `Hasta ${n} cuotas`,
  })),
];

type PlanVerificado = { cuotas: number; sinInteres: boolean };

/**
 * De los planes que Mercado Pago tiene activos para una tarjeta, los que el
 * formulario del catálogo ofrece con lo elegido (aunque no esté guardado):
 * con crédito prendido, más de una cuota y dentro del tope. `afuera` cuenta
 * los activos que el tope o el crédito apagado dejan sin ofrecer (SISTEMA-182).
 */
export function planesQueSeOfrecen<P extends PlanVerificado>(
  planes: P[],
  tope: number | null,
  credito: boolean,
): { sinInteres: P[]; conInteres: P[]; afuera: number } {
  const enCuotas = planes.filter((plan) => plan.cuotas > 1);
  const dentro = enCuotas.filter(
    (plan) => credito && (tope === null || plan.cuotas <= tope),
  );
  return {
    sinInteres: dentro.filter((plan) => plan.sinInteres),
    conInteres: dentro.filter((plan) => !plan.sinInteres),
    afuera: enCuotas.length - dentro.length,
  };
}

/** Estado de una conexión que cobra online, en palabras. */
export function estadoDeConexion(proveedor: ProveedorDeCobro | undefined): {
  listo: boolean;
  titulo: string;
  detalle: string | null;
} {
  if (!proveedor)
    return {
      listo: false,
      titulo: "Sin conectar",
      detalle: "Conectá una cuenta para cobrar con tarjeta y billetera.",
    };
  if (!proveedor.conectada)
    return { listo: false, titulo: "Pendiente", detalle: proveedor.motivo };
  if (!proveedor.verificada)
    return {
      listo: false,
      titulo: "Falta verificar",
      detalle: proveedor.motivo,
    };
  if (!proveedor.habilitada)
    return {
      listo: false,
      titulo: "Deshabilitada para la tienda",
      detalle: proveedor.motivo,
    };
  return {
    listo: true,
    titulo: "Verificada y habilitada",
    detalle: proveedor.cuenta ? `Cuenta ${proveedor.cuenta}` : null,
  };
}

export const AYUDA_FORMA: Record<FormaDelCatalogo, string> = {
  CASH: "Para locales con reparto propio: el cliente paga al recibir el pedido o al retirarlo.",
  TRANSFER:
    "Al confirmar el pedido, el cliente ve tus cuentas (CBU, CVU o alias) para transferir y puede adjuntar el comprobante. Vos marcás «Pago recibido».",
  CARD: "El cliente carga la tarjeta en el formulario seguro de tu procesador (hoy Mercado Pago) y paga al enviar el pedido. La plata entra a tu cuenta.",
  MERCADO_PAGO:
    "El cliente paga con su cuenta de Mercado Pago al enviar el pedido. La plata entra a tu cuenta.",
  MODO: "El cliente paga en un pago con la app de MODO o la de su banco. La plata te llega por el procesador que tenés con MODO.",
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
  // El efectivo tiene que valer con envío, al retirar o con los dos (SISTEMA-182).
  if (
    datos.cashEnabled &&
    !datos.cashDeliveryEnabled &&
    !datos.cashPickupEnabled
  )
    return "Elegí si el efectivo vale con envío, al retirar o en los dos casos.";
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
