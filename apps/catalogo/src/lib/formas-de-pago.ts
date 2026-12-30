import type {
  CuentaTransferida,
  DatosDeTransferencia,
  FormaDelCatalogo,
  FormaDePago,
} from "./api";

/**
 * Formas de pago del carrito (SISTEMA-179). La farmacia elige cuáles acepta y
 * el servidor dice cuáles se pueden usar; acá sólo se arma lo que se muestra.
 */

/** Las que puede ofrecer el carrito, en orden: primero las que se pagan online. */
const EN_EL_CARRITO: readonly FormaDelCatalogo[] = [
  "CARD",
  "MERCADO_PAGO",
  "MODO",
  "CASH",
  "TRANSFER",
];

/** Se paga online: el pedido le llega al local recién pagado. */
export const sePagaOnline = (forma: FormaDePago | "" | null | undefined) =>
  forma === "CARD" || forma === "MERCADO_PAGO" || forma === "MODO";

/** En qué entregas vale el efectivo (SISTEMA-182). */
export type EfectivoPorEntrega = { envio: boolean; retiro: boolean };

/**
 * En el orden en que se muestran; cuenta corriente al final, si la tiene.
 * Con la entrega elegida, el efectivo sólo si el local lo acepta con ella
 * (SISTEMA-182).
 */
export function opcionesDePago(
  disponibles: readonly FormaDelCatalogo[] | undefined,
  conCuentaCorriente: boolean,
  entrega: "PICKUP" | "DELIVERY" | "" = "",
  efectivo?: EfectivoPorEntrega,
): FormaDePago[] {
  const efectivoVale =
    !entrega ||
    !efectivo ||
    (entrega === "DELIVERY" ? efectivo.envio : efectivo.retiro);
  const deLaFarmacia = EN_EL_CARRITO.filter(
    (forma) =>
      (disponibles ?? []).includes(forma) && (forma !== "CASH" || efectivoVale),
  ) as FormaDePago[];
  return conCuentaCorriente ? [...deLaFarmacia, "ACCOUNT"] : deLaFarmacia;
}

/** La que queda elegida de entrada: sólo si hay una sola. */
export const formaInicial = (opciones: readonly FormaDePago[]) =>
  opciones.length === 1 ? opciones[0]! : "";

export const NOMBRE_FORMA: Record<FormaDePago, string> = {
  CARD: "Tarjeta de crédito o débito",
  MERCADO_PAGO: "Mercado Pago",
  // Como pide MODO que se lo nombre (SISTEMA-225).
  MODO: "MODO y Apps Bancarias",
  CASH: "Efectivo",
  TRANSFER: "Transferencia",
  ACCOUNT: "Cuenta corriente",
};

/** La línea chica debajo de cada opción. */
export const AYUDA_FORMA: Record<FormaDePago, string> = {
  CARD: "Pagás online, en un pago o en cuotas",
  MERCADO_PAGO: "Con tu cuenta de Mercado Pago",
  MODO: "Con la app de MODO o la de tu banco",
  CASH: "Al retirarlo o recibirlo",
  TRANSFER: "A la cuenta del local",
  ACCOUNT: "Se suma a tu cuenta",
};

/** Lo que pasa después de confirmar, según cómo paga. */
export function despuesDeConfirmar(forma: FormaDePago | "") {
  const revisa = "El local revisa el pedido y te avisa si lo confirma.";
  if (forma === "ACCOUNT")
    return `${revisa} Al entregártelo se suma a tu cuenta corriente.`;
  if (forma === "TRANSFER")
    return `${revisa} Transferís cuando veas las cuentas, después de confirmar.`;
  if (forma === "CARD")
    return "En el paso siguiente pagás con tarjeta, con el formulario seguro del procesador. Apenas se aprueba, el pedido le llega al local. Si tiene algo bajo receta o sin stock, primero lo revisa el local y pagás cuando lo confirme.";
  if (forma === "MERCADO_PAGO")
    return "En el paso siguiente pagás con tu cuenta de Mercado Pago. Apenas se aprueba, el pedido le llega al local. Si tiene algo bajo receta o sin stock, primero lo revisa el local y pagás cuando lo confirme.";
  if (forma === "MODO")
    return "En el paso siguiente pagás con la app de MODO o la de tu banco, en un pago. Apenas se aprueba, el pedido le llega al local. Si tiene algo bajo receta o sin stock, primero lo revisa el local y pagás cuando lo confirme.";
  return `${revisa} Pagás al retirarlo o al recibirlo.`;
}

/**
 * La línea del carrito al elegir transferencia: las cuentas se ven recién al
 * confirmar (en el pedido), para que el botón quede a la vista.
 */
export function avisoDeTransferencia(cuentas: readonly DatosDeTransferencia[]) {
  const nombres = cuentas
    .map((cuenta) => cuenta.banco?.trim())
    .filter((nombre): nombre is string => Boolean(nombre));
  const cuales =
    nombres.length === cuentas.length && nombres.length
      ? ` (${
          nombres.length > 1
            ? `${nombres.slice(0, -1).join(", ")} o ${nombres[nombres.length - 1]}`
            : nombres[0]
        })`
      : "";
  return `Al confirmar te mostramos ${
    cuentas.length > 1 ? "las cuentas" : "la cuenta"
  } para transferir${cuales} y podés adjuntar el comprobante.`;
}

/** CBU/CVU en grupos de cuatro para leerlo mejor: 2850 5909 4009 … */
export const cbuLegible = (cbu: string) => cbu.replace(/(\d{4})(?=\d)/g, "$1 ");

/** CUIT como 30-50001091-2. */
export const cuitLegible = (cuit: string) =>
  /^\d{11}$/.test(cuit)
    ? `${cuit.slice(0, 2)}-${cuit.slice(2, 10)}-${cuit.slice(10)}`
    : cuit;

/** Las filas que se muestran (y se copian) de los datos para transferir. */
export function filasDeTransferencia(datos: DatosDeTransferencia) {
  return [
    datos.cbu
      ? {
          etiqueta: datos.cbu.startsWith("000") ? "CVU" : "CBU",
          valor: cbuLegible(datos.cbu),
          copiar: datos.cbu,
        }
      : null,
    datos.alias
      ? { etiqueta: "Alias", valor: datos.alias, copiar: datos.alias }
      : null,
    datos.titular
      ? { etiqueta: "Titular", valor: datos.titular, copiar: null }
      : null,
    datos.cuit
      ? {
          etiqueta: "CUIT",
          valor: cuitLegible(datos.cuit),
          copiar: datos.cuit,
        }
      : null,
  ].filter((fila) => fila !== null);
}

/** El título de cada cuenta: el banco o la billetera, o «Cuenta 2». */
export const tituloDeCuenta = (
  datos: DatosDeTransferencia,
  indice: number,
  total: number,
) => datos.banco ?? (total > 1 ? `Cuenta ${indice + 1}` : "Cuenta");

/** «Transferí $X a esta cuenta» o «a cualquiera de estas cuentas». */
export const encabezadoDeCuentas = (
  cantidad: number,
  importe: string | null | undefined,
) =>
  `Transferí${importe ? ` ${importe}` : ""} ${
    cantidad > 1 ? "a cualquiera de estas cuentas" : "a esta cuenta"
  }`;

/** Lo que acepta el selector de archivos del comprobante. */
export const ACEPTA_COMPROBANTE = ".jpg,.jpeg,.png,.webp,.pdf";

export const PESO_MAXIMO_COMPROBANTE = 10 * 1024 * 1024;

/** Antes de subirlo: tipo y peso, para avisar sin esperar al servidor. */
export function problemaDeComprobante(archivo: { name: string; size: number }) {
  if (!/\.(jpe?g|png|webp|pdf)$/i.test(archivo.name))
    return "El comprobante tiene que ser una foto (JPG, PNG o WebP) o un PDF.";
  if (archivo.size > PESO_MAXIMO_COMPROBANTE)
    return "El comprobante pesa más de 10 MB.";
  if (!archivo.size) return "El archivo está vacío.";
  return null;
}

/** Si la cuenta de la lista es la que quedó indicada en el pedido. */
export const esLaCuentaTransferida = (
  cuenta: DatosDeTransferencia,
  transferida: CuentaTransferida | null | undefined,
) =>
  Boolean(transferida) &&
  cuenta.cbu === transferida!.cbu &&
  cuenta.alias === transferida!.alias;

/** «Mercado Pago · CVU terminado en 1239» o «Alias farmacia.sol». */
export function resumenDeCuenta(cuenta: CuentaTransferida) {
  const dato = cuenta.cbu
    ? `${cuenta.cbu.startsWith("000") ? "CVU" : "CBU"} terminado en ${cuenta.cbu.slice(-4)}`
    : `alias ${cuenta.alias}`;
  return cuenta.banco ? `${cuenta.banco} · ${dato}` : dato;
}
