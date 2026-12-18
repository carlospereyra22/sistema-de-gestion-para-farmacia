import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { getProductosCatalogo, type ProductoCatalogo } from "./lib/api";

export const AVISO_SIN_PRODUCTO =
  "Ese producto ya no está disponible en el catálogo.";
export const AVISO_SIN_CONEXION =
  "No pudimos abrir el producto. Probá de nuevo en un momento.";

/**
 * La ficha de un producto que abre un botón del asistente del chat o del menú
 * (SISTEMA-135): ?ver=<id>. Se saca de la dirección para que cerrar la ficha no
 * la vuelva a abrir. Si no se puede abrir, devuelve el aviso: un botón nunca
 * queda sin respuesta.
 */
export function useFichaPedida(
  slug: string,
  onAbrir: (producto: ProductoCatalogo) => void,
  activa = true,
) {
  const [params, setParams] = useSearchParams();
  const [aviso, setAviso] = useState("");
  const ver = activa ? params.get("ver") : null;
  useEffect(() => {
    if (!ver) return;
    setAviso("");
    void getProductosCatalogo(slug, { ids: [ver] })
      .then(({ items }) => {
        if (items[0]) onAbrir(items[0]);
        else setAviso(AVISO_SIN_PRODUCTO);
      })
      .catch(() => setAviso(AVISO_SIN_CONEXION));
    const sinVer = new URLSearchParams(params);
    sinVer.delete("ver");
    setParams(sinVer, { replace: true });
  }, [ver, slug, params, setParams, onAbrir]);
  const cerrar = useCallback(() => setAviso(""), []);
  return { aviso, cerrar };
}
