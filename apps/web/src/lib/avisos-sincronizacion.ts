import type { OfflineIssue } from "./api";

// Texto de los avisos "a revisar" de ventas sincronizadas sin conexión
// (SISTEMA-63/64): qué pasó y qué conviene revisar.

const pesos = (minor: string | number | null | undefined) =>
  minor === null || minor === undefined || minor === ""
    ? "—"
    : (Number(minor) / 100).toLocaleString("es-AR", {
        style: "currency",
        currency: "ARS",
      });

const texto = (value: string | number | null | undefined) =>
  value === null || value === undefined ? "" : String(value);
const mayuscula = (valor: string) =>
  valor.charAt(0).toLocaleUpperCase("es") + valor.slice(1);

export function textoAviso(issue: Pick<OfflineIssue, "kind" | "detail">): {
  titulo: string;
  detalle: string;
} {
  const d = issue.detail;
  const nombre = texto(d.nombre) || "Un producto";
  switch (issue.kind) {
    case "PRECIO_DISTINTO":
      return {
        titulo: `Precio distinto: ${nombre}`,
        detalle: `Se cobró ${pesos(d.cobradoMinor)} y en el sistema estaba ${pesos(d.actualMinor)}. Se respetó lo cobrado.`,
      };
    case "STOCK_FALTANTE":
      // Transferencia despachada o preparada sin conexión (SISTEMA-71).
      if (d.enviado !== undefined || d.pedido !== undefined)
        return {
          titulo: `Stock que no alcanzó en una transferencia: ${nombre}`,
          detalle:
            d.enviado !== undefined
              ? `Se despacharon ${texto(d.enviado)} y ${texto(d.faltan)} no estaban en el sistema: el lote quedó en cero. Revisá el stock de origen.`
              : `Se prepararon ${texto(d.pedido)} y el lote tenía ${texto(d.disponible)}. Revisalo antes de despachar.`,
        };
      return {
        titulo: `Stock que no alcanzó: ${nombre}`,
        detalle: `Se vendieron ${texto(d.vendidas)} y ${texto(d.faltantes)} no estaban en el sistema. Revisá el stock: puede faltar cargar una compra o un ajuste.`,
      };
    case "PRODUCTO_NO_DISPONIBLE":
      return {
        titulo: `Producto que ya no se vende: ${nombre}`,
        detalle:
          "Se archivó mientras no había conexión. Quedó registrado como concepto, sin descontar stock.",
      };
    case "CLIENTE_INACTIVO":
      return {
        titulo: "Cliente dado de baja",
        detalle:
          "La venta se hizo a un cliente que se desactivó mientras no había conexión.",
      };
    case "LISTA_INACTIVA":
      return {
        titulo: "Lista de precios inactiva",
        detalle:
          "Se usó una lista que se desactivó mientras no había conexión. Se respetaron los precios cobrados.",
      };
    case "LIMITE_CREDITO":
      return {
        titulo: "Cuenta corriente por encima del límite",
        detalle: texto(d.motivo)
          ? `${texto(d.motivo)} Se registró igual una deuda de ${pesos(d.importeMinor)}.`
          : `El saldo superó el límite del cliente (${pesos(d.limiteMinor)}). Se registró igual una deuda de ${pesos(d.importeMinor)}.`,
      };
    case "CAJA_CERRADA":
      return {
        titulo: "Caja cerrada al sincronizar",
        detalle:
          texto(d.motivo) ||
          "El cobro quedó pendiente de asignar a una caja. Asignalo desde Caja.",
      };
    // Cobros pendientes de caja sin conexión (SISTEMA-81).
    case "COBRO_YA_ASIGNADO":
      return {
        titulo:
          `Cobro pendiente ya resuelto: ${texto(d.origen) || "cobro"} ${texto(d.comprobante)}`.trim(),
        detalle: `${texto(d.motivo) || "Otra PC ya lo había resuelto."} No se movió plata.`,
      };
    case "FACTURA_NO_PREPARADA":
      return {
        titulo: "Factura no emitida",
        detalle: `La venta quedó como ticket. ${texto(d.motivo)}`.trim(),
      };
    // Caja sin conexión (SISTEMA-67).
    case "CAJA_YA_ABIERTA":
      return {
        titulo: `Caja ya abierta: ${texto(d.caja) || "caja"}`,
        detalle:
          "Otra PC la abrió mientras no había conexión. Las ventas y movimientos de esta PC se sumaron a esa sesión.",
      };
    case "OTRA_CAJA_ABIERTA":
      return {
        titulo: "Dos cajas abiertas por la misma persona",
        detalle: `Al abrir sin conexión ya tenía abierta ${texto(d.caja)} en ${texto(d.sucursal)}. Se puede tener más de una: cerrá la que no se use.`,
      };
    case "EGRESO_SUPERA_EFECTIVO":
      return {
        titulo: "Egreso mayor al efectivo",
        detalle: `Se registró un egreso de ${pesos(d.amountMinor)} (${texto(d.motivo)}) y en la caja había ${pesos(d.disponibleMinor)}.`,
      };
    case "MOVIMIENTO_RETENIDO":
      return {
        titulo: `Movimiento fuera de caja: ${texto(d.caja) || "caja"}`,
        detalle: `El ${d.tipo === "OUT" ? "egreso" : "ingreso"} de ${pesos(d.amountMinor)} (${texto(d.motivo)}) llegó con la caja ya cerrada y no entró en ese cierre. Registralo a mano si corresponde.`,
      };
    case "CIERRE_DISTINTO":
      return {
        titulo: `Cierre para revisar: ${texto(d.caja) || "caja"}`,
        detalle: d.esperadoMinor
          ? `La PC mostraba ${pesos(d.vioMinor)} esperados y el servidor calculó ${pesos(d.esperadoMinor)}. Se contaron ${pesos(d.contadoMinor)}.`
          : `${texto(d.motivo)} Se contaron ${pesos(d.contadoMinor)}.`.trim(),
      };
    // Cuenta corriente sin conexión (SISTEMA-70).
    case "SALDO_A_FAVOR":
      return {
        titulo: `Saldo a favor: ${texto(d.cliente) || "cliente"}`,
        detalle: `${texto(d.motivo) || "El cobro superó la deuda."} Quedaron ${pesos(d.aFavorMinor)} a favor del cliente.`,
      };
    case "SALDO_DISTINTO":
      return {
        titulo: `Saldo distinto: ${texto(d.articulo) || texto(d.cliente) || "cuenta corriente"}`,
        detalle: [
          texto(d.motivo),
          d.esperadoMinor
            ? `La PC veía ${pesos(d.esperadoMinor)} y el servidor tenía ${pesos(d.encontradoMinor)}.`
            : "",
        ]
          .filter(Boolean)
          .join(" "),
      };
    case "CONFIGURACION_PISADA":
      if (d.proveedor)
        return {
          titulo: `Proveedor cambiado en otra PC: ${texto(d.proveedor)}`,
          detalle:
            texto(d.motivo) || "Otra PC lo cambió después: quedó ese cambio.",
        };
      return {
        titulo: `Cuenta configurada en otra PC: ${texto(d.cliente) || "cliente"}`,
        detalle:
          texto(d.motivo) ||
          "Otra PC cambió el límite o el plazo después: quedó ese cambio.",
      };
    case "CLIENTE_DUPLICADO":
      return {
        titulo: `Cliente repetido: ${texto(d.cliente) || "cliente"}`,
        detalle: texto(d.motivo) || "Ya había un cliente con ese DNI/CUIT.",
      };
    // Transferencias sin conexión (SISTEMA-71).
    case "TRANSFERENCIA_YA_DESPACHADA":
      return {
        titulo: "Transferencia ya despachada en otra PC",
        detalle:
          texto(d.motivo) ||
          "Otra PC ya la había despachado: no se descontó stock otra vez.",
      };
    case "TRANSFERENCIA_YA_RECIBIDA":
      return {
        titulo: "Transferencia ya recibida en otra PC",
        detalle:
          texto(d.motivo) ||
          "Otra PC ya la había recibido: no se sumó stock otra vez.",
      };
    // Proveedores y cuentas por pagar sin conexión (SISTEMA-73).
    case "PROVEEDOR_INACTIVO":
      return {
        titulo: `Proveedor dado de baja: ${texto(d.proveedor) || "proveedor"}`,
        detalle:
          texto(d.motivo) ||
          "El proveedor estaba dado de baja cuando llegó: se registró igual.",
      };
    case "COMPROBANTE_REPETIDO":
      return {
        titulo:
          `Comprobante repetido: ${texto(d.proveedor) || "proveedor"} ${texto(d.comprobante)}`.trim(),
        detalle:
          texto(d.motivo) ||
          "Ese comprobante ya estaba cargado con otros datos: revisá las dos deudas.",
      };
    case "PAGO_SUPERA_SALDO":
      return {
        titulo: `Pago mayor al saldo: ${texto(d.proveedor) || "proveedor"}`,
        detalle:
          `${texto(d.motivo)} Se pagaron ${pesos(d.pagadoMinor)}, se registraron ${pesos(d.registradoMinor)} y quedaron sin registrar ${pesos(d.sobraMinor)}.`.trim(),
      };
    case "PAGO_YA_ANULADO":
      return {
        titulo: `Pago ya anulado: ${texto(d.proveedor) || "proveedor"}`,
        detalle:
          texto(d.motivo) ||
          "Otra PC ya había anulado este pago: no se anuló otra vez.",
      };
    // Pago desde una caja que ya estaba cerrada (SISTEMA-151).
    case "PAGO_SIN_CAJA":
      return {
        titulo: `Pago sin caja: ${texto(d.proveedor) || "proveedor"}`,
        detalle:
          texto(d.motivo) ||
          "La caja estaba cerrada: el movimiento no entró en la caja.",
      };
    // Productos e inventario sin conexión (SISTEMA-79).
    case "CODIGO_REPETIDO":
      return {
        titulo: `Código repetido: ${nombre} ${texto(d.codigo)}`.trim(),
        detalle:
          texto(d.motivo) ||
          "Ese código ya era de otro producto: se registró sin el código. Unificalos a mano.",
      };
    case "DATO_PISADO":
      return {
        titulo: d.lote
          ? `Lote corregido en otra PC: ${nombre} · ${texto(d.lote)}`
          : d.lista
            ? `Precios cambiados en otra PC: ${texto(d.lista)}`
            : d.tipo
              ? `${mayuscula(texto(d.tipo))} cambiada en otra PC: ${nombre}`
              : `Producto cambiado en otra PC: ${nombre}`,
        detalle: `${
          texto(d.motivo) ||
          "Otra PC cambió esos datos después: quedaron esos cambios."
        }${Array.isArray(d.productos) && d.productos.length ? ` (${d.productos.map(String).join(", ")})` : ""}`,
      };
    case "AJUSTE_SUPERA_STOCK":
      // Abrir cajas sin conexión (SISTEMA-103): otra PC vendió cajas.
      if (d.tipo === "APERTURA")
        return {
          titulo: `Apertura mayor al stock: ${nombre}${d.lote ? ` · lote ${texto(d.lote)}` : ""}`,
          detalle: `Se pidió abrir ${texto(d.pedido)} cajas y quedaban ${texto(d.registrado)}: se abrieron ${texto(d.registrado)} y ${texto(d.faltan)} no. Revisá el stock.`,
        };
      return {
        titulo: `${d.tipo === "DEVOLUCION" ? "Devolución" : "Ajuste"} mayor al stock: ${nombre}${d.lote ? ` · lote ${texto(d.lote)}` : ""}`,
        detalle: `Se cargaron ${texto(d.pedido)} un. y el lote tenía ${texto(d.registrado)}: se registraron ${texto(d.registrado)} y quedaron ${texto(d.faltan)} sin registrar. Revisá el stock.`,
      };
    case "LOTE_REPETIDO":
      return {
        titulo: `Número de lote repetido: ${nombre} · ${texto(d.lote)}`,
        detalle:
          texto(d.motivo) ||
          "Ya había un lote con ese número para este producto: no se cambió.",
      };
    case "NOMBRE_REPETIDO":
      return {
        titulo: `Nombre ya usado: ${nombre}`,
        detalle:
          texto(d.motivo) ||
          "Ese nombre ya estaba usado: no se cambió. Elegí otro.",
      };
    case "OPCION_EXISTENTE":
      return {
        titulo: `${mayuscula(texto(d.tipo) || "categoría")} que ya existía: ${nombre}`,
        detalle:
          texto(d.motivo) || "Ya existía con ese nombre: se usó la existente.",
      };
    case "PRODUCTO_INACTIVO":
      return {
        titulo: `Producto desactivado: ${nombre}`,
        detalle:
          texto(d.motivo) ||
          "El producto estaba desactivado cuando llegó el ingreso: se registró igual.",
      };
    default:
      return {
        titulo: "Venta sin conexión para revisar",
        detalle: "Algo cambió mientras no había conexión.",
      };
  }
}
