import { useEffect, useRef, useState } from "react";

import { getProductosCatalogo } from "./lib/api";
import {
  conLoVigente,
  estadoDelCarrito,
  type EstadoDelCarrito,
  type RenglonCarrito,
} from "./lib/carrito";

/**
 * Stock, receta y disponibilidad de lo que hay en el carrito, desde la API. Se
 * pide al agregar un producto y no al abrir el carrito: antes los avisos de cada
 * renglón aparecían un momento después y empujaban la página (SISTEMA-194). Al
 * entrar al carrito se vuelve a consultar por detrás.
 */
export function useEstadoDelCarrito({
  slug,
  carrito,
  onVigente,
  quien,
  enElCarrito,
}: {
  slug: string;
  carrito: readonly RenglonCarrito[];
  /** El carrito con los precios y las fotos de ahora. */
  onVigente: (carrito: RenglonCarrito[]) => void;
  /** Quién mira y de qué sucursal: cambian los precios y el stock. */
  quien: string;
  enElCarrito: boolean;
}): EstadoDelCarrito {
  const [estado, setEstado] = useState(() => estadoDelCarrito([], []));
  const ids = carrito.map((r) => r.productId).join(",");
  // Lo que haya en el carrito cuando conteste, no cuando se preguntó.
  const actual = useRef({ carrito, onVigente });
  useEffect(() => {
    actual.current = { carrito, onVigente };
  });
  useEffect(() => {
    if (!ids) return;
    let vigente = true;
    // La API contesta hasta 100: de los demás no se dice nada.
    const pedidos = ids.split(",").slice(0, 100);
    void getProductosCatalogo(slug, { ids: pedidos })
      .then(({ items }) => {
        if (!vigente) return;
        setEstado(estadoDelCarrito(pedidos, items));
        const antes = actual.current.carrito;
        const ahora = conLoVigente(antes, items);
        if (JSON.stringify(antes) !== JSON.stringify(ahora))
          actual.current.onVigente(ahora);
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [slug, ids, quien, enElCarrito]);
  return estado;
}
