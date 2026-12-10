import type {
  AccionOfertaAsistente,
  BorradorAsistenteGestion,
  ColaDeInventarioAsistente,
  EleccionAsistenteGestion,
  ElegidosAsistenteGestion,
  MedioCobroAsistente,
  MedioPagoAsistente,
  PantallaDelAsistente,
  RenglonBorradorPedido,
  RespuestaAsistenteGestion,
  TurnoAsistenteGestion,
} from "@gestion/contracts";

import type { DatoParaLaCola } from "./cola-inventario";
import { pesos } from "./importes-asistente";
import type { ProductoPreventa } from "./preventa-api";
import type { Borrador } from "./preventa-borrador";

/**
 * Lógica del panel del asistente de la gestión (DRO-46): la charla que se
 * manda, los textos del borrador y lo que se manda al confirmar.
 */

export type MensajeDelPanel = {
  id: string;
  quien: "usuario" | "asistente";
  texto: string;
  /** Repregunta: botones para elegir. */
  elegir?: EleccionAsistenteGestion[];
  borrador?: BorradorAsistenteGestion;
  /** Pedidos nombrados: un botón abre cada uno con sus comprobantes. */
  pedidos?: { id: string; numero: string }[];
  /** Botón para ir a la pantalla de lo consultado. */
  irA?: PantallaDelAsistente;
  /** El borrador ya se confirmó o se descartó. */
  cerrado?: "confirmado" | "descartado";
  /** El pedido ya se cargó en Nuevo pedido: volver no lo suma otra vez. */
  cargado?: boolean;
  /** Lo que se mandó, para repetirlo con lo elegido. */
  pedido?: { mensaje: string; elegidos: ElegidosAsistenteGestion };
  /**
   * El archivo que se subió (queda en la PC, no en el servidor): para
   * volver a leerlo con lo elegido (el cliente, venta o pedido de preventa) o
   * llevarlo a Compras.
   */
  archivo?: { file: File; mensaje: string; cliente?: string };
  /** Factura: botón para abrir Compras con el archivo o los renglones. */
  abrirCompra?: NonNullable<RespuestaAsistenteGestion["abrirCompra"]>;
  /** Lista de un cliente en un archivo: botones venta / pedido de preventa. */
  preguntarUso?: boolean;
  /**
   * La compra que abrió «Ir a Compras»: abierta, guardada o recibida (el
   * botón no se repite y la charla sigue lo que pasó en Compras).
   */
  compra?: "abierta" | "guardada" | "recibida";
  /** Mercadería para el stock: botones ajuste / recepción. */
  preguntarIngreso?: boolean;
  /** Ajuste de stock: botones «Sumar» / «Restar», como en Inventario (DRO-47). */
  preguntarDireccion?: boolean;
  /** Mover stock: botón para abrir Inventario con esto cargado (DRO-47). */
  abrirInventario?: ColaDeInventarioAsistente;
  /** Ya se abrió en Inventario: el botón no se repite. */
  inventarioAbierto?: boolean;
  /** «¿A qué lote lo sumo?»: un botón por lote y «Lote nuevo» (DRO-47). */
  opcionesDeLote?: { dato: DatoParaLaCola; texto: string }[];
  error?: boolean;
};

/**
 * La charla no crece sin fin (pedido del usuario): en pantalla quedan los
 * últimos mensajes, y si pasaron unas horas sin usarla, al abrirla empieza una
 * nueva (como los chats de IA). Tampoco se guarda en la base.
 */
export const MENSAJES_EN_PANTALLA = 60;
export const CHARLA_VENCE_MS = 3 * 60 * 60_000;

/** Suma mensajes y deja sólo los últimos {@link MENSAJES_EN_PANTALLA}. */
export function sumarALaCharla(
  mensajes: readonly MensajeDelPanel[],
  ...nuevos: MensajeDelPanel[]
): MensajeDelPanel[] {
  return [...mensajes, ...nuevos].slice(-MENSAJES_EN_PANTALLA);
}

/** Al abrir el chat: ¿la charla quedó vieja y conviene empezar otra? */
export const charlaVencida = (ultimaActividad: number | null, ahora: number) =>
  ultimaActividad !== null && ahora - ultimaActividad > CHARLA_VENCE_MS;

/** Turnos que se le mandan a la IA para entender el contexto. */
export const TURNOS_DE_CHARLA = 8;

/** Los últimos turnos (sin errores), del más viejo al más nuevo. */
export function charlaParaEnviar(
  mensajes: readonly MensajeDelPanel[],
): TurnoAsistenteGestion[] {
  return mensajes
    .filter((m) => !m.error && m.texto.trim())
    .slice(-TURNOS_DE_CHARLA)
    .map((m) => ({ quien: m.quien, texto: m.texto.slice(0, 2000) }));
}

/** Para el campo de importe: "12.500,00", o vacío. */
export const importeInicial = (minor: string | null | undefined) =>
  minor ? pesos(minor).replace("$ ", "") : "";

export const MEDIOS_DE_COBRO: { value: MedioCobroAsistente; label: string }[] =
  [
    { value: "CASH", label: "Efectivo" },
    { value: "TRANSFER", label: "Transferencia" },
    { value: "CARD", label: "Tarjeta" },
  ];

export const MEDIOS_DE_PAGO: { value: MedioPagoAsistente; label: string }[] = [
  { value: "TRANSFER", label: "Transferencia" },
  { value: "CASH", label: "Efectivo" },
  { value: "CHECK", label: "Cheque" },
  { value: "OTHER", label: "Otro" },
];

export const VERBO_DE_LA_OFERTA: Record<AccionOfertaAsistente, string> = {
  publicar: "Publicar",
  pausar: "Pausar",
  reanudar: "Reanudar",
  finalizar: "Finalizar",
};

/** Título del botón y de la ventana de cada borrador. */
export function tituloDelBorrador(borrador: BorradorAsistenteGestion) {
  switch (borrador.tipo) {
    case "crear_venta":
      return borrador.customerName
        ? `Venta a ${borrador.customerName}`
        : "Venta de mostrador";
    case "crear_pedido":
      return `Pedido de preventa para ${borrador.customerName}`;
    case "cobrar_cliente":
      return `Cobro a ${borrador.customerName}`;
    case "pagar_proveedor":
      return `Pago a ${borrador.supplierName}`;
    case "cambiar_precio":
      return `Precio de ${borrador.productName}`;
    case "cambiar_oferta":
      return `${VERBO_DE_LA_OFERTA[borrador.accion]} «${borrador.offerName}»`;
    case "crear_oferta":
      return "Oferta nueva";
    case "crear_cliente":
      return `Cliente nuevo: ${borrador.nombre}`;
    case "crear_proveedor":
      return `Proveedor nuevo: ${borrador.nombre}`;
    case "modificar_cliente":
    case "modificar_proveedor":
      return `Cambios para ${borrador.nombre}`;
  }
}

/** Renglones listos para cargar: con producto y cantidad. */
export function renglonesDelPedido(
  renglones: readonly Pick<RenglonBorradorPedido, "productId" | "cantidad">[],
) {
  const juntos = new Map<string, number>();
  for (const r of renglones)
    if (r.productId && Number.isInteger(r.cantidad) && r.cantidad >= 1)
      juntos.set(r.productId, (juntos.get(r.productId) ?? 0) + r.cantidad);
  return [...juntos].map(([productId, quantity]) => ({ productId, quantity }));
}

/**
 * Suma lo que armó el asistente al pedido a medio armar de esa farmacia (el
 * carrito de Nuevo pedido): si ya tenía el producto, se suman las cantidades.
 */
export function sumarAlCarrito(
  previo: Borrador,
  items: readonly { productId: string; quantity: number }[],
  productos: readonly ProductoPreventa[],
  ahora = Date.now(),
): Borrador {
  const renglones = previo.renglones.map((r) => ({ ...r }));
  for (const item of items) {
    const existente = renglones.find((r) => r.productId === item.productId);
    if (existente) existente.quantity += item.quantity;
    else renglones.push({ productId: item.productId, quantity: item.quantity });
  }
  return {
    ...previo,
    renglones,
    productos: {
      ...previo.productos,
      ...Object.fromEntries(productos.map((p) => [p.id, p])),
    },
    actualizado: ahora,
  };
}

/**
 * Lo que el asistente no cargó solo, para avisarlo en Nuevo pedido: productos
 * con varias presentaciones (no adivina) y los que no encontró.
 */
export function avisosDelPedido(
  borrador: Pick<
    Extract<BorradorAsistenteGestion, { tipo: "crear_pedido" | "crear_venta" }>,
    "renglones" | "noEncontrados"
  > & { sinStock?: string[] },
) {
  return [
    ...borrador.renglones
      .filter((r) => !r.productId)
      .map((r) => {
        const nombres = r.opciones.slice(0, 3).map((o) => o.nombre);
        const mas = r.opciones.length - nombres.length;
        return `«${r.busqueda}» (${r.cantidad} u.): hay ${r.opciones.length} presentaciones (${nombres.join(", ")}${mas > 0 ? ` y ${mas} más` : ""}). Buscalo y elegí el que va.`;
      }),
    ...(borrador.sinStock ?? []).map((b) => `«${b}»: sin stock, no lo cargué.`),
    ...borrador.noEncontrados.map(
      (b) => `«${b}»: no lo encontré en el catálogo. Buscalo con otro nombre.`,
    ),
  ];
}

/** Datos de facturación del cliente nuevo (sólo los que dio). */
export function facturacionDelCliente(
  b: Extract<BorradorAsistenteGestion, { tipo: "crear_cliente" }>,
) {
  const campos: [string, string | null][] = [
    ["billingName", b.razonSocial],
    ["billingTaxId", b.documento],
    ["billingVatCondition", b.condicionIva],
    ["billingAddress", b.direccion],
    ["billingCity", b.ciudad],
    ["billingProvince", b.provincia],
    ["billingEmail", b.email],
    ["billingPhone", b.telefono],
  ];
  return Object.fromEntries(
    campos.filter((c): c is [string, string] => Boolean(c[1])),
  );
}

/** El pedido se puede guardar: todos los renglones con producto y cantidad. */
export function pedidoCompleto(
  renglones: readonly Pick<RenglonBorradorPedido, "productId" | "cantidad">[],
) {
  return (
    renglones.length > 0 &&
    renglones.every(
      (r) => r.productId && Number.isInteger(r.cantidad) && r.cantidad >= 1,
    )
  );
}

/** El pago no puede superar el saldo de la factura elegida. */
export function problemaDelPago(
  importeMinor: number | null,
  saldoMinor: string | undefined,
) {
  if (!saldoMinor) return "Elegí la factura que pagás.";
  if (!importeMinor) return "Escribí el importe del pago.";
  if (BigInt(importeMinor) > BigInt(saldoMinor))
    return `El pago no puede superar el saldo de la factura (${pesos(saldoMinor)}).`;
  return null;
}

/**
 * Clientes o proveedores que cambiaron (DRO-46): el panel avisa cuando crea o
 * modifica uno, para que la pantalla se recargue; la pantalla avisa cuando se
 * guarda lo que el asistente abrió con «Revisar en …», para que la charla lo
 * dé por hecho.
 */
export const EVENTO_PARTE_GUARDADA = "asistente-gestion:parte-guardada";

export type ParteGuardada = {
  que: "clientes" | "proveedores" | "compras";
  /** Quién lo guardó: el panel del asistente o la pantalla. */
  desde: "asistente" | "pantalla";
  /** Compras: se guardó el pedido o ya se recibió la mercadería. */
  paso?: "guardada" | "recibida";
};

export const avisarParteGuardada = (detalle: ParteGuardada) =>
  window.dispatchEvent(
    new CustomEvent<ParteGuardada>(EVENTO_PARTE_GUARDADA, { detail: detalle }),
  );

/** Escucha los avisos; devuelve cómo dejar de escuchar. */
export function alGuardarParte(alAviso: (detalle: ParteGuardada) => void) {
  const escuchar = (evento: Event) =>
    alAviso((evento as CustomEvent<ParteGuardada>).detail);
  window.addEventListener(EVENTO_PARTE_GUARDADA, escuchar);
  return () => window.removeEventListener(EVENTO_PARTE_GUARDADA, escuchar);
}

/** Lo que dice la charla cuando el alta o el cambio se guardó en la pantalla. */
export function textoDeLoGuardado(borrador: BorradorAsistenteGestion) {
  switch (borrador.tipo) {
    case "crear_cliente":
      return `Listo: cliente «${borrador.nombre}» creado desde Clientes.`;
    case "crear_proveedor":
      return `Listo: proveedor «${borrador.nombre}» creado desde Proveedores.`;
    case "modificar_cliente":
    case "modificar_proveedor":
      return `Listo: guardaste los cambios de «${borrador.nombre}».`;
    default:
      return null;
  }
}

/**
 * Lo que el asistente le pasa a Compras (DRO-46): la factura en Excel o PDF
 * para el importador, o los renglones que leyó de un TXT o CSV.
 */
export type CompraDelAsistente = {
  supplierId: string | null;
  file?: File;
  renglones?: {
    productId: string;
    cantidad: number;
    costoMinor: string | null;
    /** Para recibir la compra: lote y vencimiento (AAAA-MM-DD). */
    lote?: string | null;
    vence?: string | null;
  }[];
};

/** Renglones de Nueva compra (el costo en pesos, como se escribe ahí). */
export const lineasDeLaCompra = (
  renglones: NonNullable<CompraDelAsistente["renglones"]>,
) =>
  renglones.map((r) => ({
    productId: r.productId,
    quantity: String(r.cantidad),
    cost: r.costoMinor ? (Number(r.costoMinor) / 100).toFixed(2) : "",
  }));

/**
 * Lotes que trajo el archivo, por producto, para el segundo paso de la
 * compra (Recibir mercadería): número, vencimiento y cantidad.
 */
export function lotesDeLaCompra(
  renglones: NonNullable<CompraDelAsistente["renglones"]>,
) {
  const lotes = new Map<
    string,
    { lotNumber: string; expiresAt: string; quantity: number }[]
  >();
  for (const r of renglones) {
    if (!r.lote?.trim() && !r.vence) continue;
    lotes.set(r.productId, [
      ...(lotes.get(r.productId) ?? []),
      {
        lotNumber: r.lote?.trim() ?? "",
        expiresAt: r.vence ?? "",
        quantity: r.cantidad,
      },
    ]);
  }
  return lotes;
}
