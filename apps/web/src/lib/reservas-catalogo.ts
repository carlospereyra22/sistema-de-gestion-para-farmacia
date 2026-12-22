/**
 * Reservas del catálogo online en Ventas (SISTEMA-179): las unidades de los
 * pedidos pagados online y todavía sin entregar quedan apartadas. El
 * mostrador las puede vender igual, pero avisando (decisión del usuario).
 */

export type ReservaDelCatalogo = {
  productId: string;
  nombre: string;
  unidades: number;
  /** Números de los pedidos que las apartaron. */
  pedidos: number[];
};

export type ChoqueConReserva = {
  nombre: string;
  /** Unidades reservadas que se llevaría esta venta. */
  usadas: number;
  pedidos: number[];
};

/**
 * Qué productos del carrito se comen unidades reservadas: las pedidas
 * superan el stock vendible menos lo reservado.
 */
export function choquesConReservas(
  renglones: readonly {
    productId: string;
    quantity: number;
    description?: string;
  }[],
  stockVendible: (productId: string) => number,
  reservas: readonly ReservaDelCatalogo[],
): ChoqueConReserva[] {
  const pedidas = new Map<string, number>();
  for (const renglon of renglones)
    if (!renglon.description)
      pedidas.set(
        renglon.productId,
        (pedidas.get(renglon.productId) ?? 0) + renglon.quantity,
      );
  return reservas.flatMap((reserva) => {
    const cantidad = pedidas.get(reserva.productId) ?? 0;
    const libres = Math.max(
      0,
      stockVendible(reserva.productId) - reserva.unidades,
    );
    const usadas = Math.min(reserva.unidades, cantidad - libres);
    return cantidad > libres && usadas > 0
      ? [{ nombre: reserva.nombre, usadas, pedidos: reserva.pedidos }]
      : [];
  });
}

/** «Hay 2 unidades de Crema reservadas por el pedido 000015…». */
export function textoDelChoque(choque: ChoqueConReserva): string {
  const pedidos = choque.pedidos
    .map((n) => String(n).padStart(6, "0"))
    .join(", ");
  return `${choque.usadas} ${choque.usadas === 1 ? "unidad" : "unidades"} de ${choque.nombre} ${
    choque.usadas === 1 ? "está reservada" : "están reservadas"
  } por ${choque.pedidos.length > 1 ? "los pedidos" : "el pedido"} ${pedidos} del catálogo, ya pagado. Si las vendés, ese pedido se queda sin stock.`;
}
