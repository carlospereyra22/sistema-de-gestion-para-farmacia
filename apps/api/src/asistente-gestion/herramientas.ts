/**
 * Herramientas del asistente de la gestión (SISTEMA-135), «tipo MCP»: cada
 * cosa que el asistente sabe consultar o preparar, con lo que exige. En cada
 * mensaje se arma la lista con los módulos de la farmacia y los permisos de
 * quien pregunta: la IA sólo ve las que se pueden usar y, de las otras, por
 * qué no (así contesta «la preventa no está habilitada» en vez de inventar).
 * El servidor lo vuelve a comprobar antes de usar cada una, y cada servicio
 * aplica además sus propios permisos.
 */

/** Los módulos que el superadmin habilita para cada farmacia. */
export type ModulosDeLaFarmacia = {
  catalogo: boolean;
  preventa: boolean;
  puntos: boolean;
  juegos?: boolean;
  /** Módulos de la gestión (SISTEMA-178): sólo `false` los apaga. */
  ofertas?: boolean;
  compras?: boolean;
  mascotas?: boolean;
  optica?: boolean;
  seguimientos?: boolean;
  transferencias?: boolean;
  finanzas?: boolean;
};

export type NombreDeHerramienta =
  | "saldo_cliente"
  | "puntos_cliente"
  | "pedidos"
  | "producto"
  | "ofertas"
  | "compras"
  | "deuda_proveedor"
  | "ventas"
  | "reporte"
  | "ultimas_ventas"
  | "vencimientos"
  | "caja"
  | "crear_venta"
  | "crear_pedido"
  | "crear_compra"
  | "mover_stock"
  | "cobrar_cliente"
  | "pagar_proveedor"
  | "cambiar_precio"
  | "cambiar_oferta"
  | "crear_oferta"
  | "crear_cliente"
  | "crear_proveedor"
  | "modificar_cliente"
  | "modificar_proveedor";

export type Herramienta = {
  nombre: NombreDeHerramienta;
  /** Qué hace, en palabras para la IA que entiende (con ejemplos). */
  descripcion: string;
  /** Alcanza con uno de estos permisos. */
  permisos: readonly string[];
  /** Módulo que tiene que estar habilitado. */
  modulo?: keyof ModulosDeLaFarmacia;
  /** Prepara una operación (borrador): si preguntan «¿cómo…?», se explica. */
  haceAlgo?: boolean;
};

const NOMBRE_DEL_MODULO: Record<keyof ModulosDeLaFarmacia, string> = {
  catalogo: "Catálogo online",
  preventa: "Preventa",
  puntos: "Puntos de clientes",
  juegos: "Juegos",
  ofertas: "Ofertas",
  compras: "Compras",
  mascotas: "Mascotas",
  optica: "Recetas y trabajos",
  seguimientos: "Seguimientos",
  transferencias: "Transferencias",
  finanzas: "Finanzas",
};

/** Todas las herramientas, en el orden en que se le muestran a la IA. */
export const HERRAMIENTAS: readonly Herramienta[] = [
  {
    nombre: "crear_venta",
    descripcion:
      '"crear_venta": armar una venta de mostrador en Ventas (el punto de venta): «armame una venta con 2 ibuprofeno 400 y un actron», «cargá en ventas 3 amoxidal 500». cliente: SÓLO si nombra a quién se le vende; casi todas las ventas son a consumidor final, sin cliente (null). renglones: un objeto por producto, {"busqueda": el producto tan específico como lo escribió, "cantidad": las unidades (1 si no lo dice)}. Una venta NO es un pedido de preventa: si no dice «pedido» ni «preventa», es venta.',
    permisos: ["SALE_MANAGE"],
    haceAlgo: true,
  },
  {
    nombre: "crear_pedido",
    descripcion:
      '"crear_pedido": cargar un pedido de PREVENTA para un cliente (el preventista lo toma y después se reparte): «pedido de preventa para Juan Pérez: 10 ibuprofeno 400», «tomale un pedido a la clínica San Martín». cliente: a quién. renglones: un objeto por producto, {"busqueda", "cantidad"}. Sólo si dice pedido o preventa; una venta de mostrador es crear_venta.',
    permisos: ["PREVENTA_SELL", "PREVENTA_MANAGE"],
    modulo: "preventa",
    haceAlgo: true,
  },
  {
    nombre: "crear_compra",
    modulo: "compras",
    descripcion:
      '"crear_compra": cargar una compra o un pedido a un PROVEEDOR o droguería (mercadería que la farmacia compra), escrito en el chat: «cargá una compra a Droguería del Sur: 100 amoxidal 500 a 1500», «pedile a Monroe 50 ibuprofeno 400 y 30 actron». proveedor si lo nombra; renglones: {"busqueda", "cantidad", "costo": el costo por unidad en pesos si lo dice, "lote" y "vence" si los dice}. Las preguntas sobre compras ya hechas («¿qué le compramos a Monroe?») NO son crear_compra: son compras.',
    permisos: ["PURCHASE_MANAGE"],
    haceAlgo: true,
  },
  {
    nombre: "mover_stock",
    descripcion:
      '"mover_stock": sumar o sacar unidades del stock (Inventario), sin compra: «sumá 10 actron 600 al stock», «llegaron 20 ibuprofeno 400 lote A12 vence 05/2027», «sacá 3 amoxidal 500 que se rompieron», «ajustá el stock del ibupirac: restá 2». renglones: {"busqueda", "cantidad", "lote" y "vence" (dd/mm/aaaa o mm/aaaa) si los dice, "costo" si lo dice}. Si sólo pregunta cuánto stock hay, es producto.',
    permisos: ["INVENTORY_MANAGE"],
    haceAlgo: true,
  },
  {
    nombre: "cobrar_cliente",
    descripcion:
      '"cobrar_cliente": registrar un cobro de la cuenta corriente de un cliente: «cobrale 50.000 a Juan Pérez», «la señora Gómez pagó 30 mil por transferencia». cliente, importe y medio: "efectivo", "transferencia" o "tarjeta" (null si no lo dice).',
    permisos: ["ACCOUNT_COLLECT"],
    haceAlgo: true,
  },
  {
    nombre: "pagar_proveedor",
    descripcion:
      '"pagar_proveedor": registrar un pago a un proveedor o droguería: «pagale 120.000 a Droguería del Sur», «pagamos la factura de Monroe por transferencia». proveedor, importe y medio: "efectivo", "transferencia", "cheque" u "otro" (null si no lo dice).',
    permisos: ["PAYABLE_PAY"],
    haceAlgo: true,
  },
  {
    nombre: "cambiar_precio",
    descripcion:
      '"cambiar_precio": cambiar el precio de venta de un producto: «poné el ibupirac 400 a 2.500», «subí el actron 600 a 3100 en la lista Obra social». producto, importe (el precio nuevo) y lista si nombra una lista de precios.',
    permisos: ["CATALOG_PRICE"],
    haceAlgo: true,
  },
  {
    nombre: "cambiar_oferta",
    modulo: "ofertas",
    descripcion:
      '"cambiar_oferta": publicar, pausar, reanudar o finalizar una oferta existente: «pausá la oferta de Bagó», «terminá la promo 2x1 de actron». oferta: cómo la nombró. accion: "publicar", "pausar", "reanudar" o "finalizar".',
    permisos: ["OFFER_MANAGE"],
    haceAlgo: true,
  },
  {
    nombre: "crear_oferta",
    modulo: "ofertas",
    descripcion:
      '"crear_oferta": armar una oferta nueva: «hacé una oferta de 10% en ibupirac y actron». nombre si lo dice, productos (lista de nombres) y descuento (el porcentaje, número).',
    permisos: ["OFFER_MANAGE"],
    haceAlgo: true,
  },
  {
    nombre: "crear_cliente",
    descripcion:
      '"crear_cliente": dar de alta un cliente nuevo: «quiero crear un cliente», «agregá a Juan Pérez, DNI 30123456, tel 3794 123456». datos: {nombre, documento (CUIT o DNI), razonSocial, condicionIva ("Responsable inscripto", "Monotributo", "Exento", "Consumidor final"), direccion, ciudad, provincia, email, telefono} con lo que haya dicho (lo demás null).',
    permisos: ["PARTY_MANAGE"],
    haceAlgo: true,
  },
  {
    nombre: "modificar_cliente",
    descripcion:
      '"modificar_cliente": cambiar datos de un cliente que YA existe: «cambiá el CUIT de Juan Pérez por 20-42641309-5», «el teléfono de la señora Gómez ahora es 3794 111222». cliente: a quién (como lo nombró). datos: SOLO lo que cambia (documento, condicionIva, direccion, ciudad, provincia, email, telefono, razonSocial; nombre sólo si pide cambiarle el nombre).',
    permisos: ["PARTY_MANAGE"],
    haceAlgo: true,
  },
  {
    nombre: "crear_proveedor",
    descripcion:
      '"crear_proveedor": dar de alta un proveedor, droguería o laboratorio nuevo. datos: {nombre, documento (CUIT), telefono, email, contacto (la persona), direccion}.',
    permisos: ["SUPPLIER_MANAGE"],
    haceAlgo: true,
  },
  {
    nombre: "modificar_proveedor",
    descripcion:
      '"modificar_proveedor": cambiar datos de un proveedor que ya existe. proveedor: a quién. datos: SOLO lo que cambia (telefono, email, contacto, direccion; nombre sólo si pide cambiarlo).',
    permisos: ["SUPPLIER_MANAGE"],
    haceAlgo: true,
  },
  {
    nombre: "saldo_cliente",
    descripcion:
      '"saldo_cliente": cuánto debe un cliente en su cuenta corriente, qué compras tiene sin pagar o vencidas. cliente.',
    permisos: ["ACCOUNT_READ"],
  },
  {
    nombre: "puntos_cliente",
    descripcion:
      '"puntos_cliente": cuántos puntos tiene un cliente o cuándo le vencen. cliente.',
    permisos: ["PARTY_READ", "PARTY_MANAGE", "SALE_MANAGE", "ACCOUNT_READ"],
    modulo: "puntos",
  },
  {
    nombre: "ventas",
    descripcion:
      '"ventas": el TOTAL vendido en un período (cuánto, cuántas): «¿cuánto vendimos hoy?», «total de ventas del mes», «¿cuánto vendimos en los últimos 15 días?». periodo: "hoy", "ayer", "semana", "semana_pasada", "mes", "mes_pasado", "ultimos_7", "ultimos_30", "ultimos_90", "anio" o "anio_pasado" ("hoy" si no lo dice); o desde y hasta (AAAA-MM-DD) si nombra fechas o un mes. Si pregunta por una venta o las últimas ventas, es ultimas_ventas; si pregunta qué producto, cliente o laboratorio vendió más, o por la ganancia, es reporte.',
    permisos: ["SALE_READ", "REPORT_READ"],
  },
  {
    nombre: "reporte",
    // La descripción se arma con la fecha de hoy (asistente-gestion-ia.ts).
    descripcion: '"reporte": preguntas del negocio que contestan los Reportes.',
    permisos: ["REPORT_READ"],
  },
  {
    nombre: "ultimas_ventas",
    descripcion:
      '"ultimas_ventas": ver ventas puntuales como en el Historial de ventas: la última, las últimas, las más grandes, una por su número, las de un cliente, de un medio de pago o de un tipo de comprobante: «¿cuál fue la última venta?», «la última venta de hoy», «la última venta del mes», «mostrame las últimas 5 ventas», «la venta más grande de la semana», «las últimas 3 con tarjeta», «las facturas de ayer», «las ventas anuladas del mes», «la venta 8B855C3B», «la factura 00001-00000057», «la última venta a Juan Pérez». numero: el código interno o el número de factura tal como lo escribió (o null). cliente: si nombra uno (o null). cantidad: 1 si pide «la última» o «la más grande», el número si lo dice, 5 si pide «las últimas» sin número. periodo: SÓLO si nombra un período ("hoy", "ayer", "semana", "mes" o "mes_pasado"); si no lo nombra, null (es la última de todas, no la de hoy). orden: "mayor" si pide la más grande o las más caras, "menor" si pide la más chica; si no, "reciente". medio: "efectivo", "tarjeta", "transferencia" o "cuenta corriente" si lo nombra (o null). comprobante: "factura" o "interno" si lo nombra (o null). estado: "anulada" si pide las anuladas (o null).',
    permisos: ["SALE_READ"],
  },
  {
    nombre: "pedidos",
    descripcion:
      '"pedidos": cómo van los pedidos que hacen los clientes por el catálogo online o por preventa, los de un cliente o un pedido por número. cliente si nombra uno; numero si nombra un pedido, sólo el número sin ceros ni letras («P-00069» → 69, «el pedido 41» → 41).',
    permisos: [
      "SALE_READ",
      "PREVENTA_SELL",
      "PREVENTA_DELIVER",
      "PREVENTA_MANAGE",
    ],
  },
  {
    nombre: "producto",
    descripcion:
      '"producto": precio, stock, costo o datos de un producto: «¿cuánto sale el actron 600?», «¿hay stock de amoxicilina 500?». producto.',
    permisos: ["CATALOG_READ"],
  },
  {
    nombre: "vencimientos",
    descripcion:
      '"vencimientos": qué lotes de mercadería vencen pronto o ya vencieron en la sucursal: «¿qué se me vence este mes?», «lotes por vencer». producto si nombra uno; si no, null. Ojo: las facturas o deudas vencidas son saldo_cliente o deuda_proveedor, y si nombra a una persona o a un cliente («¿María Gómez tiene algo vencido?», «¿a Juan se le venció algo?») es saldo_cliente: los productos no son personas.',
    permisos: ["INVENTORY_READ"],
  },
  {
    nombre: "caja",
    descripcion:
      '"caja": cómo está la caja de la sucursal: si está abierta, quién la abrió y cuánto debería haber: «¿la caja está abierta?», «¿cuánto hay en caja?».',
    permisos: ["CASH_READ"],
  },
  {
    nombre: "ofertas",
    modulo: "ofertas",
    descripcion:
      '"ofertas": qué ofertas o promociones hay. busqueda: el producto, laboratorio u oferta si nombra uno; si no, null.',
    permisos: ["OFFER_READ", "OFFER_MANAGE"],
  },
  {
    nombre: "compras",
    modulo: "compras",
    descripcion:
      '"compras": lo que la farmacia le compró o le pidió a sus proveedores (pantalla Compras): «¿cuál fue la última compra?», «¿qué le compramos a Monroe?», «compras pendientes de recibir». proveedor si nombra uno; si no, null. No son las ventas ni los pedidos de los clientes.',
    permisos: ["PURCHASE_READ", "PURCHASE_RECEIVE", "PURCHASE_MANAGE"],
  },
  {
    nombre: "deuda_proveedor",
    descripcion:
      '"deuda_proveedor": cuánto le debemos a un proveedor, qué facturas de proveedores vencen o si tenemos deudas vencidas («¿tengo deudas vencidas?», «¿qué le debemos a Monroe?»). proveedor si nombra uno; si no, null.',
    permisos: ["PAYABLE_READ"],
  },
];

/** Una herramienta que no se puede usar, y por qué. */
export type NoDisponible = { nombre: NombreDeHerramienta; motivo: string };

/**
 * Las herramientas de esta farmacia para este usuario: las que puede usar y,
 * de las otras, por qué no (primero el módulo, después el permiso).
 */
export function herramientasDe(
  modulos: ModulosDeLaFarmacia,
  codigos: ReadonlySet<string>,
): { disponibles: Herramienta[]; noDisponibles: NoDisponible[] } {
  const disponibles: Herramienta[] = [];
  const noDisponibles: NoDisponible[] = [];
  for (const h of HERRAMIENTAS) {
    if (h.modulo && modulos[h.modulo] === false)
      noDisponibles.push({
        nombre: h.nombre,
        motivo: `el módulo ${NOMBRE_DEL_MODULO[h.modulo]} no está habilitado en esta empresa`,
      });
    else if (!h.permisos.some((p) => codigos.has(p)))
      noDisponibles.push({
        nombre: h.nombre,
        motivo: "tu usuario no tiene permiso para eso",
      });
    else disponibles.push(h);
  }
  return { disponibles, noDisponibles };
}

/** Lo que entiende la IA de las herramientas que no se pueden usar. */
export const QUE_HACE: Record<NombreDeHerramienta, string> = {
  saldo_cliente: "ver la cuenta corriente de un cliente",
  puntos_cliente: "ver los puntos de un cliente",
  pedidos: "ver los pedidos de los clientes",
  producto: "ver productos",
  ofertas: "ver ofertas",
  compras: "ver las compras a proveedores",
  deuda_proveedor: "ver la deuda con proveedores",
  ventas: "ver las ventas",
  reporte: "ver los reportes",
  ultimas_ventas: "ver las ventas",
  vencimientos: "ver lotes por vencer",
  caja: "ver la caja",
  crear_venta: "armar una venta",
  crear_pedido: "cargar un pedido de preventa",
  crear_compra: "cargar compras",
  mover_stock: "mover el stock",
  cobrar_cliente: "cobrarle a un cliente",
  pagar_proveedor: "pagarle a un proveedor",
  cambiar_precio: "cambiar precios",
  cambiar_oferta: "cambiar ofertas",
  crear_oferta: "crear ofertas",
  crear_cliente: "crear clientes",
  crear_proveedor: "crear proveedores",
  modificar_cliente: "cambiar datos de clientes",
  modificar_proveedor: "cambiar datos de proveedores",
};

/**
 * Qué contesta el asistente cuando piden una herramienta que no se puede
 * usar: el motivo real, sin inventar otro camino.
 */
export function textoNoDisponible(no: NoDisponible) {
  return `No puedo ${QUE_HACE[no.nombre]}: ${no.motivo}.`;
}
