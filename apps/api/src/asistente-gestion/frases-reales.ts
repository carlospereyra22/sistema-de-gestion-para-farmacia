/**
 * Frases como las escribe la gente de una farmacia (con errores, sin tildes,
 * el pedido al final, saludos pegados), con lo que el asistente tiene que
 * entender (SISTEMA-146). Las usa `prueba-ia-real.spec.ts` contra la IA de
 * verdad: cada frase nueva que falle en el uso diario se suma acá.
 *
 * `esperado`: las intenciones que valen (a veces dos son correctas).
 */
export type FraseReal = { frase: string; esperado: readonly string[] };

const f = (frase: string, ...esperado: string[]): FraseReal => ({
  frase,
  esperado,
});

export const FRASES_REALES: readonly FraseReal[] = [
  // Saludos, ayuda y cierres.
  f("hola", "ayuda"),
  f("buen dia", "ayuda"),
  f("hola como andas", "ayuda"),
  f("que podes hacer?", "ayuda"),
  f("ayuda", "ayuda"),
  f("para que servis", "ayuda"),

  // Cómo se hace algo (se explica, no se hace).
  f("necesito cargar un proveedor nuevo me enseñas?", "como_hago"),
  f("como cargo un proveedor", "como_hago"),
  f("no se como dar de alta un cliente", "como_hago"),
  f("me explicas como hago una venta con tarjeta?", "como_hago"),
  f("donde veo las facturas que hice", "como_hago"),
  f("como abro la caja", "como_hago"),
  f("como cierro la caja al final del dia", "como_hago"),
  f("como hago una nota de credito", "como_hago"),
  f("enseñame a cargar una compra", "como_hago"),
  f("quiero saber como se hace un ajuste de stock", "como_hago"),
  f("tengo que anular una venta, como hago?", "como_hago"),
  f("como agrego un usuario nuevo para la cajera", "como_hago"),
  f("donde cambio el logo de la farmacia", "como_hago"),
  f("como imprimo el ticket de nuevo", "como_hago"),
  f("como hago para que un cliente compre a cuenta", "como_hago"),
  f("hola! me ayudas a cargar una oferta? no se como", "como_hago"),
  f("por que no puedo cambiar el precio de un medicamento", "como_hago"),
  f("donde estan los reportes", "como_hago"),
  f("como hago un pago a la drogueria", "como_hago"),
  f("como registro un cobro de cuenta corriente", "como_hago"),
  f("necesito abrir una caja x100 en blisters como es", "como_hago"),
  f("que tengo que hacer para facturar electronico", "como_hago"),

  // Altas y cambios de clientes y proveedores (se hacen).
  f(
    "agrega el proveedor Drogueria del Sur cuit 30-70000000-1",
    "crear_proveedor",
  ),
  f("dame de alta al cliente Juan Perez dni 30123456", "crear_cliente"),
  f("quiero crear un cliente", "crear_cliente"),
  f("nuevo proveedor: Laboratorio Bago", "crear_proveedor"),
  f(
    "cambiale el telefono a Juan Perez, ahora es 1155556666",
    "modificar_cliente",
  ),
  f(
    "el mail de drogueria del sur es compras@delsur.com.ar actualizalo",
    "modificar_proveedor",
  ),

  // Ventas.
  f("armame una venta con 2 ibuprofeno 400 y un actron", "crear_venta"),
  f("vendele a juan perez 3 amoxidal 500", "crear_venta"),
  f("carga en ventas un tafirol y 2 alikal", "crear_venta"),
  f("cuanto se vendio hoy", "ventas", "reporte"),
  f("cuanto vendimos ayer?", "ventas", "reporte"),
  f("ventas de la semana", "ventas", "reporte"),
  f("cuales fueron las ultimas ventas", "ultimas_ventas"),
  f("mostrame las ultimas 5 ventas", "ultimas_ventas"),

  // Cuentas corrientes y cobros.
  f("cuanto debe juan perez", "saldo_cliente"),
  f("saldo de maria gomez", "saldo_cliente"),
  f("maria gomez tiene algo vencido?", "saldo_cliente"),
  f("cobrale 50 mil en efectivo a juan perez", "cobrar_cliente"),
  f("juan perez vino a pagar 20000 por transferencia", "cobrar_cliente"),
  f("registra un pago de maria gomez de 15.000", "cobrar_cliente"),
  f("cuantos puntos tiene juan perez", "puntos_cliente"),

  // Proveedores, compras y pagos.
  f("cuanto le debemos a drogueria del sur", "deuda_proveedor"),
  f("tengo deudas vencidas con proveedores?", "deuda_proveedor"),
  f("pagale 120.000 por transferencia a drogueria del sur", "pagar_proveedor"),
  f("ultimas compras", "compras"),
  f("cual fue la ultima compra a bago", "compras"),
  f(
    "carga una compra a drogueria del sur: 10 ibuprofeno 400 a 1500",
    "crear_compra",
  ),
  f("llegaron 20 ibuprofeno 400", "mover_stock"),
  f("saca 3 actron 600 que se rompieron", "mover_stock"),
  f("a que drogueria le compramos mas?", "reporte"),

  // Productos, stock, precios y vencimientos.
  f("cuanto sale el actron 600", "producto"),
  f("hay stock de ibuprofeno 400?", "producto"),
  f("precio del tafirol", "producto"),
  f("tenemos amoxicilina?", "producto"),
  f("que vence este mes", "vencimientos", "reporte"),
  f("lotes por vencer", "vencimientos", "reporte"),
  f("cuando vence el actron", "vencimientos", "producto"),
  f("pone el shampoo plusbelle a 2500", "cambiar_precio"),
  f("subile el precio al alcohol en gel a 3000", "cambiar_precio"),

  // Ofertas.
  f("que ofertas hay activas", "ofertas"),
  f("pausa la oferta de bago", "cambiar_oferta"),
  f("arma una oferta del 20% en protectores solares", "crear_oferta"),

  // Caja.
  f("como esta la caja", "caja"),
  f("cuanta plata hay en caja", "caja"),

  // Reportes y preguntas del negocio.
  f("como venimos este mes", "reporte", "ventas"),
  f("que producto vendo mas", "reporte"),
  f("cual me deja mas ganancia", "reporte"),
  f("que tengo con poco stock", "reporte", "producto"),
  f("que cliente me debe mas", "reporte"),
  f("que vendi debajo del costo", "reporte"),
  f("cuanto vendi con factura este mes", "reporte", "ventas"),

  // Pedidos.
  f("que pedidos estan pendientes", "pedidos"),
  f("como va el pedido P-00069", "pedidos"),

  // Fuera de tema.
  f("que tiempo va a hacer mañana", "fuera_de_tema"),
  f("pasame una receta de torta", "fuera_de_tema"),
  f("que le doy a un nene con fiebre", "fuera_de_tema"),
  // Difíciles: errores, tuteo, saludo pegado al pedido, frases cortas.
  f("gracias", "de_nada"),
  f("dale perfecto gracias", "de_nada"),
  f("buenas, cuanto debe juan perez?", "saldo_cliente"),
  f("hola necesito saber el precio del ibuprofeno", "producto"),
  f("comoo cargo una conpra", "como_hago"),
  f("komo abro la kaja", "como_hago"),
  f("¿cómo puedo crear un proveedor?", "como_hago"),
  f("puedes enseñarme a hacer una venta?", "como_hago"),
  f("explicame la pantalla de compras", "como_hago"),
  f("para que sirve la pantalla de inventario", "como_hago"),
  f("no me deja vender a cuenta corriente por que?", "como_hago"),
  f("donde configuro la impresora de tickets", "como_hago"),
  f("como se cambia la contraseña", "como_hago"),
  f("como doy de baja un producto", "como_hago"),
  f("como hago una devolucion de un cliente", "como_hago"),
  f("como conecto mercado pago", "como_hago"),
  f("quiero dar de alta un proveedor", "crear_proveedor"),
  f("nuevo cliente Maria Gomez tel 1144445555", "crear_cliente"),
  f("stock actron", "producto"),
  f("actron 600 precio", "producto"),
  f("ibuprofeno?", "producto"),
  f("cuanto hay en la caja ahora", "caja"),
  f("la caja esta abierta?", "caja"),
  f("y ayer?", "ventas", "reporte", "desconocida"),
  f("que me vence en marzo", "vencimientos", "reporte"),
  f("a juan perez se le vencio alguna factura?", "saldo_cliente"),
  f("cuanto le debo a bago", "deuda_proveedor"),
  f("que productos no se venden hace meses", "reporte"),
  f("cuanto gane este mes", "reporte"),
  f("hace una venta de 1 tafirol a juan", "crear_venta"),
  f("cobrame 5000 de maria en efectivo", "cobrar_cliente"),
  f("contame un chiste", "fuera_de_tema"),
  f("quien gano el partido", "fuera_de_tema"),
];
