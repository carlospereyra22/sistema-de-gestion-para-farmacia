import type { ContextoCatalogo } from "../catalogo";
import type { ProductoCatalogo } from "./api";
import {
  agregarAlCarrito,
  cambiarCantidad,
  type RenglonCarrito,
} from "./carrito";

/**
 * Sumar y sacar productos del carrito desde una tarjeta: la usan el catálogo
 * con filtros y las secciones del diseño propio (SISTEMA-139).
 */
export function compraDe(contexto: ContextoCatalogo) {
  const { carrito, setCarrito, portada } = contexto;
  const cantidadDe = (id: string) =>
    carrito.find((r) => r.productId === id)?.quantity ?? 0;
  // Sin pedir sin stock (SISTEMA-127, de DRO-9 de la droguería): lo que no
  // tiene stock se ve pero no se agrega, y nunca más de lo que hay.
  const esPedible = (producto: ProductoCatalogo) =>
    producto.inStock || portada.pedirSinStock !== false;
  const fijarCantidad = (producto: ProductoCatalogo, pedida: number) => {
    const cantidad =
      producto.disponible != null
        ? Math.min(pedida, producto.disponible)
        : pedida;
    const renglon: Omit<RenglonCarrito, "quantity"> = {
      productId: producto.id,
      name: producto.name,
      priceMinor: producto.priceMinor,
      hasImage: producto.hasImage,
      imageVersion: producto.imageVersion,
      presentation: producto.presentation,
    };
    setCarrito(
      carrito.some((r) => r.productId === producto.id)
        ? cambiarCantidad(carrito, producto.id, cantidad)
        : agregarAlCarrito(carrito, renglon, cantidad),
    );
  };
  return { cantidadDe, esPedible, fijarCantidad };
}
