/**
 * Cobro online de un pedido del catálogo (SISTEMA-179), para la gestión: el
 * estado del pago va aparte del estado del pedido (recibido, confirmado,
 * entregado). Lo decide la API; acá sólo se pone en palabras.
 */

export type EstadoPagoPedido =
  | "ESPERANDO_CONFIRMACION"
  | "ESPERANDO_PAGO"
  | "PAGADO"
  | "REVISAR"
  | "DEVUELTO"
  | "VENCIDO";

export type PagoOnline = {
  id: string;
  estado: string;
  tipo: string;
  proveedor: string;
  amountMinor: string;
  pagadoMinor: string | null;
  cuotas: number | null;
  sinInteres: boolean | null;
  marca: string | null;
  tipoDeTarjeta: string | null;
  detalle: string | null;
  validarEn: string | null;
  pagarEn: string | null;
  pagadoAt: string | null;
};

const QUIEN_COBRA: Record<string, string> = {
  MERCADO_PAGO: "Mercado Pago",
  MODO: "MODO",
  PAYWAY: "Payway",
};

/** Cómo se nombra a quien cobró online (SISTEMA-225). */
export const nombreDeQuienCobra = (proveedor: string) =>
  QUIEN_COBRA[proveedor] ?? proveedor;

const MARCA: Record<string, string> = {
  visa: "Visa",
  master: "Mastercard",
  amex: "American Express",
  naranja: "Naranja X",
  cabal: "Cabal",
  debvisa: "Visa Débito",
  debmaster: "Mastercard Débito",
  maestro: "Maestro",
  debcabal: "Cabal Débito",
  account_money: "Dinero en cuenta",
  // Como las nombra MODO.
  mastercard: "Mastercard",
  american_express: "American Express",
};

/** «Visa crédito, 3 cuotas sin interés», «Mercado Pago» o «MODO, Visa crédito». */
export function comoSePago(pago: PagoOnline | null | undefined): string | null {
  if (!pago || (pago.estado !== "PAGADO" && pago.estado !== "DEVUELTO"))
    return null;
  if (pago.tipo === "BILLETERA" && !pago.marca) return "Mercado Pago";
  if (pago.tipo === "MODO")
    return pago.marca
      ? `MODO, ${comoSePago({ ...pago, tipo: "TARJETA" })}`
      : "MODO";
  const marca = pago.marca
    ? (MARCA[pago.marca.toLowerCase().replace(/\s+/g, "_")] ?? pago.marca)
    : "Tarjeta";
  const tipo = marca.includes("Débito")
    ? ""
    : pago.tipoDeTarjeta === "debit_card"
      ? " débito"
      : pago.tipoDeTarjeta === "credit_card"
        ? " crédito"
        : "";
  const cuotas =
    pago.cuotas && pago.cuotas > 1
      ? `, ${pago.cuotas} cuotas${pago.sinInteres ? " sin interés" : " con interés"}`
      : pago.cuotas === 1
        ? ", un pago"
        : "";
  return `${marca}${tipo}${cuotas}`;
}

/** Etiqueta del cobro para la lista y el detalle. */
export function etiquetaDelCobro(estado: EstadoPagoPedido | null | undefined): {
  texto: string;
  tono: "bien" | "atencion" | "mal" | "neutro";
} | null {
  switch (estado) {
    case "ESPERANDO_CONFIRMACION":
      return { texto: "Paga cuando lo confirmes", tono: "atencion" };
    case "ESPERANDO_PAGO":
      return { texto: "Pendiente de pago", tono: "atencion" };
    case "PAGADO":
      return { texto: "Pagado online", tono: "bien" };
    case "REVISAR":
      return { texto: "Requiere revisión", tono: "mal" };
    case "DEVUELTO":
      return { texto: "Devuelto", tono: "neutro" };
    case "VENCIDO":
      return { texto: "No se pagó a tiempo", tono: "neutro" };
    default:
      return null;
  }
}

/** Qué hacer con el pedido según el cobro (texto de ayuda en el detalle). */
export function ayudaDelCobro(
  estado: EstadoPagoPedido | null | undefined,
  proveedor = "MERCADO_PAGO",
): string | null {
  switch (estado) {
    case "ESPERANDO_CONFIRMACION":
      return "Tiene algo bajo receta o sin stock: confirmalo y el cliente paga desde Mis pedidos.";
    case "ESPERANDO_PAGO":
      return "El cliente todavía no pagó. Se puede confirmar cuando se acredite el pago.";
    case "PAGADO":
      return "Ya está cobrado: al entregarlo se registra la venta con ese cobro, sin cobrar de nuevo. Si lo rechazás, la plata vuelve sola al cliente.";
    case "REVISAR":
      return `El pago que informó ${nombreDeQuienCobra(proveedor)} no coincide, no terminó o tuvo un contracargo. ${proveedor === "MODO" ? "Revisalo en las liquidaciones de tu procesador" : `Revisalo en tu cuenta de ${nombreDeQuienCobra(proveedor)}`} y tocá «Resolver revisión».`;
    case "DEVUELTO":
      return "La plata se le devolvió al cliente por el mismo medio.";
    default:
      return null;
  }
}
