import { useCallback, useState } from "react";
import { createPortal } from "react-dom";

import type { ContextoCatalogo } from "./catalogo";
import { DetalleProducto } from "./detalle-producto";
import { FotoProducto } from "./foto-producto";
import { getProductosCatalogo, type ProductoCatalogo } from "./lib/api";
import { conAviso } from "./lib/aviso";
import { fijarEnCarrito } from "./lib/carrito";

/**
 * Foto del carrito y de los pedidos (SISTEMA-133): al tocarla abre la ficha del
 * producto, como en el Catálogo. Los datos se piden recién al tocarla.
 */
export function FotoConFicha({
  contexto,
  productId,
  name,
  hasImage,
  version,
  className,
}: {
  contexto: ContextoCatalogo;
  productId: string;
  name: string;
  hasImage: boolean;
  version?: string | null;
  className: string;
}) {
  const { slug, portada, carrito, setCarrito, cotizacion } = contexto;
  const [producto, setProducto] = useState<ProductoCatalogo>();
  const [noEsta, setNoEsta] = useState(false);
  const cerrar = useCallback(() => setProducto(undefined), []);
  const abrir = () =>
    void getProductosCatalogo(slug, { ids: [productId] })
      .then(({ items }) => {
        setProducto(items[0]);
        setNoEsta(!items.length);
      })
      .catch(() => undefined);
  return (
    <>
      <button
        type="button"
        aria-label={`Ver ${name}`}
        disabled={noEsta}
        {...conAviso(noEsta ? "Ya no está en el catálogo" : "Ver foto y datos")}
        onClick={abrir}
        className={`${className} enabled:cursor-zoom-in enabled:hover:border-teal-400`}
      >
        <FotoProducto
          slug={slug}
          productId={productId}
          name={name}
          hasImage={hasImage}
          version={version}
          chica
          className="size-full"
        />
      </button>
      {producto
        ? createPortal(
            <DetalleProducto
              slug={slug}
              producto={producto}
              cotizacion={cotizacion}
              cantidad={
                carrito.find((r) => r.productId === productId)?.quantity ?? 0
              }
              pedible={producto.inStock || portada.pedirSinStock !== false}
              onCantidad={(cantidad) =>
                setCarrito(fijarEnCarrito(carrito, producto, cantidad))
              }
              onCerrar={cerrar}
            />,
            document.body,
          )
        : null}
    </>
  );
}
