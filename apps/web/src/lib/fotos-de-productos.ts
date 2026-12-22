import { getProductImage, type CatalogProduct } from "./api";
import { enFondo } from "./pedidos-de-pantalla";
import {
  productImageKey,
  type createProductImageCache,
} from "./product-image-cache";

/** Preparar la misma imagen que usa la fila, sin esperar a que se muestre. */
export async function cargarFotoDeProducto(
  token: string,
  empresa: string,
  producto: string,
) {
  const url = await getProductImage(token, empresa, producto);
  const imagen = new Image();
  imagen.src = url;
  await imagen.decode();
  return url;
}

export function prepararFotosDePagina(
  cache: ReturnType<typeof createProductImageCache>,
  token: string,
  empresa: string,
  productos: CatalogProduct[],
  vigente: () => boolean,
) {
  for (const { id, image } of productos.slice(0, 10)) {
    if (!image?.updatedAt) continue;
    const clave = productImageKey(token, empresa, id, image.updatedAt, true);
    if (cache.peek(clave)) continue;
    void enFondo(
      async () => {
        if (!vigente()) return;
        await cache.load(clave, () => cargarFotoDeProducto(token, empresa, id));
      },
      "baja",
      "Productos",
    ).catch(() => {});
  }
}
