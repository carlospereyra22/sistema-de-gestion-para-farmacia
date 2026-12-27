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
      "«Nueva compra» → elegí «Pedido pendiente» (se recibe después) o «Compra directa», el proveedor y «Factura / remito / referencia» → sumá los productos. Para cargar la factura del proveedor en Excel o PDF, «Importar archivo».",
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
      "Alta: «Nuevo producto» → datos, código de barras y precio → «Guardar producto».",
      "Precio de venta: un medicamento vinculado al padrón vende al PVP, que se actualiza solo a las 9 y a las 17 («Se actualiza solo con el padrón»). Si le cambiás el precio, queda «Precio manual: no se actualiza solo»; con «Volver al automático» vuelve al PVP. Los productos sin PVP (perfumería, etc.) tienen precio manual, con su costo de compra aparte.",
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
      "«Ajuste masivo» sube o baja muchos precios juntos, por porcentaje o monto. En «¿A qué productos?» elegís una categoría entera (con sus subcategorías), un laboratorio o marca y, en farmacia, «Sólo genéricos»; sin elegir nada, van todos. Muestra una vista previa antes de «Guardar ajuste».",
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
      "Ofertas (menú lateral): promociones para Ventas y el catálogo online.",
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
    pantalla: "Catálogo online",
    modulo: "catalogo",
    claves: [
      "catalogo",
      "catalogo online",
      "pagina",
      "portal",
      "usuarios del portal",
      "vitrina",
      "chat",
      "mensajes",
      "pedidos del catalogo",
    ],
    texto: [
      "Catálogo online (menú lateral): la página donde los clientes ven productos y hacen pedidos.",
      "Pestañas: «Mensajes» (el chat con los clientes), «Pedidos», «Usuarios del portal» (quién puede entrar), «Vitrina» y «Configuración».",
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
      "Reportes (menú lateral): ventas, rentabilidad, productos, inventario, compras y clientes por período, con filtros y para exportar.",
    ].join("\n"),
  },
  {
    pantalla: "Organización",
    claves: [
      "organizacion",
      "sucursal",
      "datos de la farmacia",
      "logo",
      "ticket",
      "facturacion electronica",
      "arca",
      "asistente con ia",
      "conectar mercado pago",
    ],
    texto: [
      "Organización (menú lateral): datos de la farmacia, sucursales, el encabezado del ticket, el logo y la facturación electrónica. El «Asistente con IA» se prende y se le enseñan respuestas en Datos generales.",
      "Mercado Pago (si Farmatec lo habilitó): en la pestaña «Mercado Pago», «Conectar con Mercado Pago» y después «Activar cobro con QR» en cada sucursal.",
    ].join("\n"),
  },
  {
    pantalla: "Administración",
    claves: [
      "usuario",
      "usuarios",
      "permisos",
      "roles",
      "empleado",
      "contraseña",
    ],
    texto: [
      "Administración (menú lateral): pestañas «Usuarios» (con «Nuevo usuario») y «Roles» (con «Nuevo rol»): quién entra al sistema y qué permisos tiene cada rol.",
    ].join("\n"),
  },
];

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
      const claves = seccion.claves.filter((c) => texto.includes(sinTipeos(c)));
      const cuerpo = sinTipeos(`${seccion.pantalla} ${seccion.texto}`);
      const enElTexto = palabras.filter((p) => cuerpo.includes(p)).length;
      return { seccion, puntaje: claves.length * 3 + enElTexto };
    })
    .filter((x) => x.puntaje >= 3)
    .sort((a, b) => b.puntaje - a.puntaje)
    .slice(0, maximo)
    .map((x) => x.seccion);
}
