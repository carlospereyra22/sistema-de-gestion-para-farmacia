import type { PantallaDelAsistente } from "@gestion/contracts";

import type { ModulosDeLaFarmacia } from "./herramientas";

import { sinTipeos } from "./asistente-gestion-reglas";

/**
 * Guía de la gestión de la farmacia para el asistente (SISTEMA-135, de DRO-46
 * de la droguería): qué hay en cada pantalla y cómo se hacen las tareas. Es
 * lo que «sabe» del sistema: con las preguntas frecuentes que le enseña la
 * farmacia, contesta «¿cómo hago…?» y lleva a la pantalla.
 *
 * Botones, pestañas y campos van entre «» y escritos EXACTAMENTE como se ven
 * en la pantalla, verificados en el código de apps/web (DRO-47). La IA los
 * copia tal cual; no poner pasos ni campos que la pantalla no tiene. Si un
 * botón cambia en la web, se cambia también acá. Las secciones de un módulo
 * (Preventa, Catálogo online, Puntos) sólo se usan si la farmacia lo tiene.
 */
export type SeccionDeLaGuia = {
  pantalla: string;
  /** Si se puede ir con el botón «Ir a …». */
  ir?: PantallaDelAsistente;
  /** Palabras con las que se la busca (además del texto). */
  claves: string[];
  texto: string;
  /** Módulo que la farmacia tiene que tener habilitado. */
  modulo?: keyof ModulosDeLaFarmacia;
};

export const GUIA_DEL_SISTEMA: readonly SeccionDeLaGuia[] = [
  {
    pantalla: "Ventas",
    ir: "Ventas",
    claves: [
      "venta",
      "vender",
      "cobrar venta",
      "mostrador",
      "ticket",
      "factura",
      "facturar",
      "nota de credito",
      "nota de debito",
      "devolucion",
      "anular",
      "historial de ventas",
      "concepto",
    ],
    texto: [
      "Ventas (menú lateral) es el punto de venta del mostrador.",
      "Vender: buscá o escaneá cada producto para sumarlo al carrito (con «Restar unidad» y «Sumar unidad» cambiás la cantidad). Arriba elegís el «Cliente» (o «Consumidor final») y la «Lista de precios». Para algo que no está en el catálogo, «Agregar concepto». Después «Cobrar venta»: elegí el «Medio de pago» (Efectivo, Tarjeta, Transferencia o Cuenta corriente; con varios es un pago mixto) y el «Comprobante» (comprobante interno o factura) y tocá «Confirmar venta».",
      "Con Mercado Pago (si la farmacia lo tiene activado): elegí «Mercado Pago» como medio y tocá «Confirmar y mostrar QR»; el cliente escanea y la venta se registra sola al acreditarse. Si un pago quedó sin venta, Ventas avisa arriba: con «Ver» se registra la venta o se devuelve la plata.",
      "Para cobrar en efectivo tiene que haber una caja abierta en Caja (salvo que la sucursal permita vender sin caja).",
      "Ventas hechas: «Historial de ventas», con filtros de fecha, estado, comprobante y medio de pago. Desde una venta se reimprime el comprobante y se hace la devolución con «Nota de crédito». Para sumarle un importe a una venta ya hecha (un interés, un flete), «Nota de débito»: se elige qué se cobra, cuánto y con qué medio. Si la venta tiene factura va a ARCA; si es un comprobante interno, queda interna.",
      "Desde el asistente: «armame una venta con 2 ibuprofeno 400 y un actron» abre Ventas con el carrito cargado.",
    ].join("\n"),
  },
  {
    pantalla: "Caja",
    ir: "Caja",
    claves: [
      "caja",
      "abrir caja",
      "cerrar caja",
      "cierre",
      "arqueo",
      "fondo inicial",
      "ingreso",
      "egreso",
      "retiro",
      "efectivo",
    ],
    texto: [
      "Caja (menú lateral): las cajas de la sucursal y su efectivo.",
      "Abrir: «Abrir caja», con el «Fondo inicial». Una persona puede tener varias cajas abiertas a la vez: arriba se elige con cuál trabaja ese equipo y Ventas cobra en esa.",
      "Movimientos de efectivo: «Movimiento manual», elegís «↑ Ingreso» o «↓ Egreso», el «Importe» y el «Motivo».",
      "Cerrar: «Cerrar caja» → cargá el «Efectivo contado»; si no coincide con el «Efectivo esperado», escribí el «Motivo de diferencia» y confirmá el cierre. Los cierres anteriores quedan en el «Historial».",
    ].join("\n"),
  },
  {
    pantalla: "Clientes",
    ir: "Clientes",
    claves: [
      "cliente",
      "alta",
      "nuevo cliente",
      "crear cliente",
      "dni",
      "cuit",
      "editar cliente",
      "datos del cliente",
    ],
    texto: [
      "Clientes (menú lateral): las personas y empresas a las que les vende la farmacia.",
      "Crear un cliente: «Nuevo cliente» → «CUIT / CUIL / DNI», «Nombre o razón social», «Condición frente al IVA», «Domicilio de facturación», «Teléfono / WhatsApp» y la «Lista de precios» si tiene una propia → «Guardar cliente».",
      "Desde el asistente: «creá un cliente…» o «cambiá el teléfono de Juan Pérez por…».",
    ].join("\n"),
  },
  {
    pantalla: "Cuentas corrientes",
    ir: "Cuentas corrientes",
    claves: [
      "cuenta corriente",
      "cobro",
      "cobrar",
      "saldo",
      "deuda",
      "fiado",
      "credito",
      "limite",
      "vencimientos",
      "pago de cliente",
    ],
    texto: [
      "Cuentas corrientes (menú lateral): lo que deben los clientes que compran a cuenta.",
      "Habilitar o cambiar el crédito de un cliente: «Configurar crédito» (plazo de pago y «Límite autorizado»).",
      "Cobrar: abrí el cliente y tocá «Cobrar»: el importe, los medios de pago (o «Pago mixto») y qué compras cancela; se confirma y queda el comprobante para imprimir («Imprimir ticket»). Si la sucursal exige caja, tiene que haber una abierta.",
      "Cada cliente tiene su «Historial de movimientos» (debe y haber).",
      "Desde el asistente: «cobrale 20.000 a Juan Pérez en efectivo».",
    ].join("\n"),
  },
  {
    pantalla: "Proveedores",
    ir: "Proveedores",
    claves: [
      "proveedor",
      "drogueria",
      "laboratorio",
      "nuevo proveedor",
      "alta proveedor",
    ],
    texto: [
      "Proveedores (menú lateral): droguerías, laboratorios y otros proveedores.",
      "Crear uno: «Nuevo proveedor» → completá los datos → «Guardar proveedor».",
      "Desde el asistente: «agregá el proveedor X, CUIT…».",
    ].join("\n"),
  },
  {
    pantalla: "Compras",
    ir: "Compras",
    claves: [
      "compra",
      "nueva compra",
      "factura de proveedor",
      "importar",
      "excel",
      "pdf",
      "recibir",
      "recepcion",
      "mercaderia",
      "pedido a la drogueria",
    ],
    texto: [
      "Compras (menú lateral): lo que se le compra a los proveedores.",
      "«Nueva compra» → elegí «Todavía no llegó» (se recibe después) o «Ya llegó», el proveedor y «Factura / remito / referencia» → sumá los productos. Para cargar la factura del proveedor en Excel, PDF o foto, «Importar archivo».",
      "Un pedido pendiente se guarda con «Guardar pedido» y se recibe después con «Recibir mercadería»; una compra directa sigue con «Continuar a recepción» → lotes y vencimientos → «Confirmar recepción».",
      "Desde el asistente: subí la factura con el clip (📎) y abro Compras con el archivo en el importador.",
    ].join("\n"),
  },
  {
    pantalla: "Cuentas por pagar",
    ir: "Cuentas por pagar",
    claves: [
      "cuentas por pagar",
      "pagar",
      "pago a proveedor",
      "deuda con proveedor",
      "factura de un proveedor",
      "factura de proveedor",
      "pago una factura",
    ],
    texto: [
      "Cuentas por pagar (menú lateral): lo que se le debe a los proveedores, por sucursal.",
      "Anotar una factura: «Registrar deuda». Pagarla: «Registrar pago» en su fila (importe, medio y fecha).",
      "Desde el asistente: «pagale 120.000 a Droguería del Sur por transferencia».",
    ].join("\n"),
  },
  {
    pantalla: "Productos",
    ir: "Productos",
    claves: [
      "producto",
      "nuevo producto",
      "precio",
      "pvp",
      "padron",
      "precio manual",
      "codigo de barras",
      "foto",
      "fraccionar",
      "blister",
    ],
    texto: [
      "Productos (menú lateral): el catálogo de la farmacia.",
      "Alta: «Nuevo producto» → datos, código de barras y precio → «Guardar».",
      "Precio de venta: un medicamento vinculado al padrón vende al PVP, que se actualiza solo a las 9 y a las 17. Al lado del precio hay un candado: «El precio acompaña al PVP» (con un aumento si le pusiste uno); tocalo para dejarlo «Precio fijo», que ya no lo sigue. Tocalo de nuevo para que lo acompañe otra vez. Los productos sin PVP (perfumería, etc.) tienen precio manual, con su costo de compra aparte.",
      "Vender por blíster o unidad: «Fraccionar precio».",
    ].join("\n"),
  },
  {
    pantalla: "Listas de precios",
    ir: "Listas de precios",
    claves: [
      "lista de precios",
      "listas",
      "ajuste masivo",
      "aumento",
      "aumentar una categoria",
      "aumentar un laboratorio",
      "exportar",
      "precio de lista",
    ],
    texto: [
      "Listas de precios (menú lateral): precios distintos para algunos clientes.",
      "El Precio general es el de venta. También se cambia acá; un producto con PVP lo sigue con su aumento.",
      "Otra lista: «Nueva lista». Para cambiar un precio, cargá el «Nuevo precio» y tocá «Guardar cambios». «Exportar PDF» la baja.",
      "«Ajuste masivo» sube o baja muchos precios juntos, por porcentaje o monto. En «¿A qué productos?» elegís una categoría entera (con sus subcategorías), un laboratorio o marca y, en farmacia, «Sólo genéricos»; sin elegir nada, van todos. Muestra una vista previa y un botón para aplicarlo a todos los elegidos.",
    ].join("\n"),
  },
  {
    pantalla: "Inventario",
    ir: "Inventario",
    claves: [
      "inventario",
      "stock",
      "lote",
      "vencimiento",
      "ajuste",
      "ajustar",
      "recibir",
      "devolver",
      "devolucion al proveedor",
      "vence",
    ],
    texto: [
      "Inventario (menú lateral): el stock por lote y vencimiento de la sucursal.",
      "Tiene «Recibir» (mercadería nueva con lote y vencimiento), «Ajustar» (sumar o restar unidades de un lote, con motivo) y «Devolver» (al proveedor).",
      "Desde el asistente: subí un archivo con la mercadería («llegó mercadería», «ajuste de stock») y te la cargo de a uno en Inventario.",
    ].join("\n"),
  },
  {
    pantalla: "Ofertas",
    ir: "Ofertas",
    claves: [
      "oferta",
      "promocion",
      "promo",
      "descuento",
      "2x1",
      "publicar oferta",
      "pausar oferta",
    ],
    texto: [
      "Ofertas (menú lateral): promociones para Ventas y la tienda online.",
      "Crear: «Nueva oferta» → tipo, productos, condiciones y fechas. En cada oferta: «Publicar», «Pausar», «Reanudar», «Finalizar ya» o «Archivar».",
      "Desde el asistente: «hacé una oferta de 10% en ibupirac» o «pausá la oferta de Bagó».",
    ].join("\n"),
  },
  {
    pantalla: "Transferencias",
    claves: [
      "transferencia",
      "pasar stock",
      "otra sucursal",
      "mandar mercaderia",
      "otra empresa",
      "entre empresas",
      "cancelar transferencia",
    ],
    texto: [
      "Transferencias (menú lateral): mandar stock de una sucursal a otra. Con «Nueva transferencia» se abre una ventana: elegí a dónde va, tocá «Cargar» en cada producto o escanealo (van todos los que quieras), poné cuánto mandás de cada uno y tocá «Preparar transferencia». Si la cerrás, queda para seguirla. Después «Despachar»: ahí sale del stock. La otra sucursal la recibe con «Recibir».",
      "Si el dueño tiene más de una empresa, en «Empresa destino» se elige a cuál mandar. La mercadería pasa al costo, no es una venta. Allá, al tocar «Recibir», se elige a qué producto entra cada uno: uno que ya tienen o uno nuevo.",
      "Quien envía puede tocar «Cancelar» mientras no la recibieron: el stock vuelve al mismo lote.",
      "Si tenés más de una empresa, arriba está «Cuánto se pasaron»: lo que se mandó y se recibió con cada una, al costo.",
    ].join("\n"),
  },
  {
    pantalla: "Preventa",
    modulo: "preventa",
    claves: [
      "preventa",
      "preventista",
      "nuevo pedido",
      "reparto",
      "repartidor",
      "comisiones",
    ],
    texto: [
      "Preventa (menú lateral): pedidos que toma un preventista para entregar después.",
      "Pestañas: «Nuevo pedido», «Pedidos», «Reparto», «Clientes», «Ofertas», «Comisiones», «Resumen» y «Configuración».",
      "Desde el asistente: «pedido de preventa para Juan Pérez: 10 ibuprofeno 400».",
    ].join("\n"),
  },
  {
    pantalla: "Tienda online",
    modulo: "catalogo",
    claves: [
      "catalogo",
      "catalogo online",
      "tienda online",
      "pagina",
      "portal",
      "usuarios del portal",
      "vitrina",
      "chat",
      "mensajes",
      "pedidos del catalogo",
    ],
    texto: [
      "Tienda online (menú lateral): la página donde los clientes ven productos y hacen pedidos.",
      "Pestañas: «Mensajes» (el chat con los clientes; contesta quien acepta los pedidos o administra), «Pedidos», «Usuarios del portal» (quién puede entrar), «Vitrina» y «Configuración».",
      "Publicarla: «Configuración» → «Cobros»: prendé una forma de pago y guardala. Después, en «General», prendé «Tienda publicada» y guardá. El link para los clientes está ahí mismo.",
      "Los banners y avisos se cargan en «Vitrina»; el diseño, en «Configuración» → «Apariencia y productos».",
      "Sacar a un usuario de la tienda: «Usuarios del portal» → en su renglón, «Desactivar» (no entra hasta activarlo) o «Eliminar» (sale de la lista; sus pedidos y su cliente quedan).",
    ].join("\n"),
  },
  {
    pantalla: "Tesorería",
    modulo: "finanzas",
    claves: [
      "tesoreria",
      "cuanta plata hay",
      "plata en el banco",
      "banco",
      "cuenta bancaria",
      "conciliar",
      "transferir entre cuentas",
      "tarjetas a acreditar",
      "liquidacion",
      "liquidacion de tarjeta",
      "gasto del banco",
    ],
    texto: [
      "Tesorería (menú lateral, en Finanzas): cuánta plata hay, en qué cuenta está y por qué cambió. Lo que se cobra y se paga en el sistema se anota solo.",
      "Pestañas: «Cuentas» (caja, banco, tarjetas…), «Movimientos», «Cierres de caja», «Mercado Pago» y «Guía», que lo explica con un mes de ejemplo.",
      "Para empezar: en cada cuenta, «Saldo inicial» con la plata que ya había. Se hace una sola vez. Para sumar otra: «Nueva cuenta».",
      "Lo que no pasa por el sistema (un gasto del banco, un aporte): «Nuevo movimiento». Pasar plata de una cuenta a otra: «Transferir». Cuando la tarjeta deposita: «Acreditar liquidación», con el total, la comisión y las retenciones.",
    ].join("\n"),
  },
  {
    pantalla: "Contabilidad",
    modulo: "finanzas",
    claves: [
      "contabilidad",
      "asiento",
      "asientos",
      "libro diario",
      "balance",
      "estado de resultados",
      "sumas y saldos",
      "plan de cuentas",
      "ejercicio",
      "cerrar el mes",
      "contador",
      "contadora",
      "impuestos",
      "monotributo",
      "ingresos brutos",
      "categoria del monotributo",
    ],
    texto: [
      "Contabilidad (menú lateral, en Finanzas): si la empresa gana o pierde, qué tiene y qué debe. Pestañas: «Libro diario», «Sumas y saldos», «Plan de cuentas», «Impuestos» y «Guía», entre otras.",
      "Una vez por mes: «Generar asientos» arma los del período con lo ya cargado. Lo que no pasa por el sistema, como los sueldos: «Nuevo asiento». Las roturas y los vencidos que se restan en Inventario → «Ajustar» también van, a la cuenta Mermas y diferencias de stock. Para que nadie cambie un mes terminado: «Períodos» → «Cerrar».",
      "«Impuestos» muestra cuánto falta para el tope del monotributo o, si es responsable inscripto, la posición de IVA. Es una ayuda: lo que se presenta lo define el contador.",
      "Darle acceso al contador: «Contador» → elegí qué puede hacer → «Generar link» y pasáselo. Vale 7 días y una sola vez; no ve ventas, stock ni clientes.",
    ].join("\n"),
  },
  {
    pantalla: "Mascotas",
    modulo: "mascotas",
    claves: [
      "mascota",
      "mascotas",
      "paciente",
      "perro",
      "gato",
      "historia clinica",
      "vacuna",
      "vacunas",
      "antiparasitario",
      "turno",
      "turnos",
      "agenda",
      "libreta sanitaria",
      "atencion veterinaria",
      "archivar una mascota",
    ],
    texto: [
      "Mascotas (menú lateral): pestañas «Turnos», «Mascotas» y «Para avisar».",
      "Alta: «Nueva mascota» → dueño, nombre, especie y sus alergias o cuidados → «Guardar mascota». Dar un turno: en «Turnos», «Nuevo turno» → la mascota, el día y la hora → «Dar turno».",
      "Atender o vacunar: abrí la ficha → «Nueva atención» → qué se hizo, el detalle y cuándo le toca de nuevo → «Guardar atención». La historia clínica no se borra: una atención cargada mal se corrige con «Corregir» o se anula con motivo.",
      "«Cobrar» en la ficha abre Ventas con el dueño elegido. En «Para avisar» están las que tienen algo pendiente: «Avisar» abre WhatsApp con el mensaje armado; lo mandás vos.",
    ].join("\n"),
  },
  {
    pantalla: "Trabajos",
    modulo: "optica",
    claves: [
      "trabajo",
      "trabajos",
      "anteojos",
      "lentes",
      "receta",
      "recetas",
      "graduacion",
      "armazon",
      "cristal",
      "lentes de contacto",
      "obra social",
      "obras sociales",
      "libro recetario",
      "sena",
      "laboratorio de anteojos",
    ],
    texto: [
      "Trabajos (menú lateral): recetas, trabajos al laboratorio, avisos, obras sociales y libro recetario.",
      "Cargar una receta: «Nueva receta» → cliente, médico y graduación de cada ojo → «Guardar receta». Encargar anteojos: «Nuevo trabajo» → cliente, receta, qué lleva y cuánto se cobra, laboratorio y para cuándo → «Guardar trabajo».",
      "En la ficha del trabajo: «Para el laboratorio» (hoja sin precios), «Para el cliente» (comprobante de retiro) y «Hacer otro igual».",
      "Cobrar o tomar una seña: «Cobrar» en el trabajo abre Ventas con todo cargado; se carga lo que entrega y el resto queda en Cuenta corriente. Lo de la obra social va en otra venta a su nombre.",
      "«Libro recetario»: los trabajos con receta entre dos fechas, para imprimir.",
    ].join("\n"),
  },
  {
    pantalla: "Productos",
    ir: "Productos",
    claves: [
      "talle",
      "talles",
      "colores",
      "talles y colores",
      "ropa",
      "combinacion",
      "calzado",
    ],
    texto: [
      "Talles y colores (ropa y calzado; no está en las empresas que venden medicamentos): en Productos, «Nuevo producto» → prendé «Tiene talles o colores» → elegí los talles y los colores → cargá el «Stock inicial» de cada uno. Se crean sólo los que tienen stock.",
      "Sumar un talle o cambiar precios después: «Talles y colores», en la fila del producto. En Ventas se busca el producto y se elige el talle en la grilla.",
    ].join("\n"),
  },
  {
    pantalla: "Productos",
    ir: "Productos",
    claves: [
      "abrir caja x",
      "abrir cajas",
      "caja x100",
      "blisteres",
      "blister",
      "blisters",
      "suelto",
      "vender suelto",
      "pack",
    ],
    texto: [
      "Abrir una caja para vender por blíster o unidad: en Productos o en Inventario, «Abrir cajas» → el lote, cuántas cajas y en qué producto se abren. Pasa el stock con el mismo lote, vencimiento y el costo dividido.",
      "El vínculo se carga una vez, al editar la caja, en «Se abre en unidades»: el producto que se arma y las «Unidades por caja». Ninguna caja se abre sola al vender.",
    ].join("\n"),
  },
  {
    pantalla: "Productos",
    ir: "Productos",
    claves: [
      "etiqueta",
      "etiquetas",
      "codigo interno",
      "codigo de barras interno",
      "gondola",
    ],
    texto: [
      "Etiquetas de precio: en Productos, «Imprimir» → etiquetas → elegí los productos y cuántas de cada uno → «Ver e imprimir». Pueden salir con el código interno o con el de barras del envase.",
      "El diseño se cambia con «Configurar etiqueta»: qué lleva, tamaño, colores y franja de oferta. Vale para toda la empresa.",
      "Crear el código interno de un producto: al editarlo, «Códigos y etiquetas». Hoja A4, al 100 % y sin ajustar escala.",
    ].join("\n"),
  },
  {
    pantalla: "Categorías",
    claves: [
      "categoria",
      "categorias",
      "subcategoria",
      "crear una categoria",
      "marca nueva",
    ],
    texto: [
      "Categorías (menú lateral; la pantalla incluye laboratorios o marcas): «Nueva categoría», o «Agregar subcategoría» para ponerla dentro de otra. Con «Editar nombre» se le cambia el nombre y con «Cambiar icono», el dibujo. Una categoría con productos no se elimina: primero hay que pasarlos a otra.",
    ].join("\n"),
  },
  {
    pantalla: "Listas de precios",
    ir: "Listas de precios",
    claves: [
      "precios para revisar",
      "subio el costo",
      "mantener margen",
      "para revisar",
    ],
    texto: [
      "Cuando sube el costo de un producto que no sigue al PVP, aparece en Listas de precios, en los precios para revisar. Ahí elegís «Mantener margen» (sube el precio con el costo), escribís otro o tocás «Dejar precio».",
    ].join("\n"),
  },
  {
    pantalla: "Redondeo",
    claves: ["redondeo", "redondear", "redondea", "precios redondos"],
    texto: [
      "Redondeo de precios: Organización → «Redondeo» → «Nueva regla» → a qué se aplica (categorías, laboratorios o marcas, productos o todo el catálogo), «Redondear de a» cuánto y hacia dónde → «Guardar regla».",
      "Se aplica al vender en Ventas; la ficha del producto y la tienda online siguen con el precio exacto. Los medicamentos con PVP no se redondean, salvo que la regla lo pida. Para dejar afuera un producto: «Excepción: dejar el precio exacto».",
    ].join("\n"),
  },
  {
    pantalla: "Stock mínimo",
    claves: [
      "stock minimo",
      "minimo de stock",
      "minimos",
      "poco stock",
      "aviso de stock",
      "volver a pedir",
    ],
    texto: [
      "Stock mínimo: Organización → «Stock mínimo» → con cuántas unidades avisa cada sucursal → «Guardar mínimos». Hay un «Mínimo general» y se puede poner otro a una categoría, un laboratorio o marca, o un producto; manda el más puntual.",
      "Los que están por debajo salen en la campanita de arriba y en Reportes.",
    ].join("\n"),
  },
  {
    pantalla: "Puntos",
    ir: "Clientes",
    modulo: "puntos",
    claves: ["puntos", "canjear puntos", "programa de puntos"],
    texto: [
      "Puntos de clientes: se configuran en Organización → Datos generales → «Puntos de clientes» (cómo se suman, cuánto valen, mínimo para canjear y vencimiento) → «Guardar puntos». Suma sólo la venta con un cliente elegido; lo que va a cuenta corriente suma cuando se cobra.",
      "Los puntos de un cliente y sus movimientos están en su ficha, en Clientes. En Ventas, con el cliente elegido, se usan como descuento. Necesita conexión.",
    ].join("\n"),
  },
  {
    pantalla: "Juegos",
    modulo: "juegos",
    claves: [
      "juego",
      "juegos",
      "ruleta",
      "raspadita",
      "premio",
      "canjear un premio",
      "tickets para jugar",
    ],
    texto: [
      "Juegos de la tienda online: Tienda online → «Juegos» → «Nuevo juego» → tipo, premios y probabilidades → «Guardar juego». Los clientes juegan con los tickets que ganan comprando o con puntos.",
      "Entregar un premio: ahí mismo, en «Canjear un premio», con el código del cliente. Un descuento se usa en Ventas, en el menú de tres puntos, con «Canjear premio».",
    ].join("\n"),
  },
  {
    pantalla: "Seguimientos",
    ir: "Clientes",
    modulo: "seguimientos",
    claves: [
      "seguimiento",
      "seguimientos",
      "reponer",
      "recordarle",
      "avisarle a un cliente",
      "remedio todos los meses",
    ],
    texto: [
      "Seguimientos (dentro de Clientes): avisarle a un cliente cuando se le termina lo que lleva siempre. «Nuevo seguimiento» → el cliente, el producto y cuánto lleva cada vez → «Guardar».",
      "En «Para avisar» están los que les toca: «Avisar» → «Abrir WhatsApp» con el mensaje armado. Para que se manden solos hace falta cargar una cuenta de WhatsApp Business en «WhatsApp y mensaje».",
    ].join("\n"),
  },
  {
    pantalla: "Pedidos",
    claves: ["ver los pedidos juntos", "pedidos juntos", "unificar pedidos"],
    texto: [
      "Con Tienda online y Preventa se pueden ver todos los pedidos en una sola pantalla: Organización → Datos generales → «Ver los pedidos juntos». Desde ahí quedan en Pedidos, en el menú.",
    ].join("\n"),
  },
  {
    pantalla: "Facturación",
    claves: [
      "facturacion",
      "facturacion electronica",
      "facturar electronico",
      "electronico",
      "electronica",
      "empezar a facturar",
      "arca",
      "afip",
      "certificado",
      "autorizar al sistema",
      "punto de venta",
      "factura a",
      "factura b",
      "factura c",
      "iva",
    ],
    texto: [
      "Para facturar electrónicamente: Organización → «Facturación». Es un paso por vez y se puede seguir otro día: «Datos de la empresa» (como figuran en la constancia de ARCA), «Cómo te conectás», «Punto de venta» y «Factura de prueba».",
      "Hay dos formas de conectarse: autorizar al sistema en ARCA («Elegir autorización») o usar un certificado propio («Elegir certificado»). La clave fiscal nunca se carga en el sistema.",
      "Qué factura sale lo decide el sistema con la condición de la empresa y la del cliente: un monotributista o un exento hace C; un responsable inscripto, A o B. Si arriba dice «Modo prueba.», esas facturas no tienen validez fiscal.",
      "Si ARCA no responde, la factura queda en espera y se reintenta sola; no hay que hacer la venta de nuevo.",
    ].join("\n"),
  },
  {
    pantalla: "Tickets e impresión",
    claves: [
      "impresora",
      "imprimir ticket",
      "ticket",
      "encabezado del ticket",
      "logo",
      "comprobante a4",
      "formato de impresion",
      "impresora termica",
      "pie de pagina",
    ],
    texto: [
      "El logo, los datos y el formato de los comprobantes: Organización → «Tickets y comprobantes». Se guarda el encabezado con «Guardar configuración» y la hoja con «Guardar plantilla A4».",
      "Ahí también se elige con qué sale cada sucursal: «Ticket térmico» (rollo de 80 mm) u «Hoja A4» (impresora común o PDF).",
      "Reimprimir una venta: Ventas → «Historial de ventas» → abrí la venta.",
    ].join("\n"),
  },
  {
    pantalla: "Mi cuenta",
    claves: [
      "mi contrasena",
      "cambiar contrasena",
      "cambiar la contrasena",
      "contrasena",
      "mi clave",
      "modo oscuro",
      "cerrar sesion",
      "sesiones abiertas",
      "cambiar de sucursal",
      "cambiar de empresa",
    ],
    texto: [
      "Arriba a la derecha, al tocar tu nombre: cambiás de sucursal o de empresa, «Cambiar contraseña», «Modo oscuro», «Sesiones abiertas» y «Cerrar sesión».",
      "Si otra persona se olvidó la suya: Usuarios → su usuario → «Restablecer contraseña» (lo hace quien administra usuarios).",
    ].join("\n"),
  },
  {
    pantalla: "Sin internet",
    claves: [
      "sin internet",
      "se corto internet",
      "se corta internet",
      "se cae internet",
      "se fue internet",
      "no hay internet",
      "sin conexion",
      "se cayo internet",
      "trabajar sin conexion",
    ],
    texto: [
      "Sin internet se puede seguir vendiendo desde una PC que ya estaba en uso: las ventas quedan guardadas en esa PC y se mandan solas cuando vuelve. No borres los datos del navegador hasta que se envíen.",
      "Sin conexión no andan Mercado Pago, los puntos ni los pedidos de la tienda, y una factura electrónica se completa cuando vuelve internet.",
    ].join("\n"),
  },
  {
    pantalla: "Reportes",
    claves: [
      "reporte",
      "reportes",
      "estadistica",
      "rentabilidad",
      "ganancia",
      "mas vendidos",
    ],
    texto: [
      "Reportes (menú lateral): ventas, rentabilidad, productos, inventario, compras y clientes por período, con filtros.",
      "Bajar una pestaña a Excel: arriba a la derecha, «Exportar» (con el permiso «Exportar reportes»). Lleva los mismos filtros que la pantalla.",
    ].join("\n"),
  },
  {
    pantalla: "Organización",
    claves: [
      "organizacion",
      "sucursal",
      "sucursales",
      "datos de la farmacia",
      "datos de la empresa",
      "asistente con ia",
    ],
    texto: [
      "Organización (menú lateral), por pestañas: «Datos generales», «Facturación», «Medios de cobro» (donde se conectan Mercado Pago, MODO y Payway), «Sucursales», «Tickets y comprobantes», «Stock mínimo» y «Redondeo».",
      "Otra sucursal: en «Sucursales», «Nueva sucursal». El «Asistente con IA» se prende y se le enseñan respuestas en Datos generales.",
    ].join("\n"),
  },
  {
    pantalla: "Mercado Pago",
    claves: [
      "mercado pago",
      "mercadopago",
      "conectar mercado pago",
      "cobrar con qr",
      "qr",
    ],
    texto: [
      "Mercado Pago (si está habilitado para la empresa): Organización → «Medios de cobro» → Mercado Pago → «Conectar con Mercado Pago» con la cuenta del dueño → «Activar cobro con QR» en cada sucursal.",
      "Después, en Ventas se elige «Mercado Pago» como medio de pago y el cliente escanea el QR. Para cobrar pedidos de la tienda: «Habilitar en la tienda».",
    ].join("\n"),
  },
  {
    pantalla: "MODO",
    claves: [
      "conectar modo",
      "cobrar con modo",
      "pagar con modo",
      "apps bancarias",
    ],
    texto: [
      "MODO (si está habilitado para la empresa) cobra los pedidos de la tienda online, en un pago: Organización → «Medios de cobro» → MODO → cargar el usuario, la contraseña y el código de procesador que manda MODO → prender «Cobrar en la tienda online».",
      "Después se prende «MODO» en Tienda online → «Configuración» → «Cobros». Esas claves las pide la empresa en la página de MODO para comercios, y antes tiene que estar dada de alta en Payway, Fiserv o Getnet. En el mostrador todavía no se cobra con MODO.",
    ].join("\n"),
  },
  {
    pantalla: "Usuarios y permisos",
    claves: [
      "usuario",
      "usuarios",
      "permiso",
      "permisos",
      "rol",
      "roles",
      "empleado",
      "empleada",
      "cajera",
      "cajero",
      "vendedor nuevo",
      "dar acceso",
    ],
    texto: [
      "Alguien nuevo: Usuarios (menú lateral) → «Nuevo usuario» → sus datos, la contraseña, el rol y las sucursales → «Crear usuario». Si alguien ya no trabaja, se desactiva: su historial queda.",
      "Qué puede hacer cada uno: Roles y permisos (menú lateral) → «Nuevo rol» o editar uno. Para cambiarle algo a una sola persona, en su usuario: «Ajustar permisos».",
    ].join("\n"),
  },
];

/**
 * Si el mensaje nombra la clave como palabra. Las largas valen también como
 * principio («venta» en «ventas»); en el medio no: «marca» no es «arca» ni
 * «archivar» es «iva» (SISTEMA-215).
 */
function nombra(mensaje: string, clave: string) {
  const buscada = sinTipeos(clave);
  const hasta = buscada.length >= 5 ? "" : " ";
  return ` ${mensaje} `.includes(` ${buscada}${hasta}`);
}

/**
 * Las secciones de la guía que tienen que ver con la pregunta, de la más a la
 * menos parecida (por palabras clave y por el texto). Vacío si ninguna.
 */
export function seccionesParaLaPregunta(
  pregunta: string,
  maximo = 2,
  /** Sin ellos (pruebas), todas las secciones. */
  modulos?: ModulosDeLaFarmacia,
) {
  // Sin tipeos de los dos lados: «conpra» encuentra Compras (SISTEMA-146).
  const palabras = sinTipeos(pregunta)
    .split(" ")
    .filter((p) => p.length >= 4);
  const texto = sinTipeos(pregunta);
  return GUIA_DEL_SISTEMA.filter(
    (seccion) => !seccion.modulo || !modulos || modulos[seccion.modulo],
  )
    .map((seccion) => {
      const claves = seccion.claves.filter((c) => nombra(texto, c));
      const cuerpo = sinTipeos(`${seccion.pantalla} ${seccion.texto}`);
      const enElTexto = palabras.filter((p) => cuerpo.includes(p)).length;
      return { seccion, puntaje: claves.length * 3 + enElTexto };
    })
    .filter((x) => x.puntaje >= 3)
    .sort((a, b) => b.puntaje - a.puntaje)
    .slice(0, maximo)
    .map((x) => x.seccion);
}
