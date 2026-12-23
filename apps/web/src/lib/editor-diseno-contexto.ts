import { createContext } from "react";

import type { Opciones, ProductosDeDestino } from "./opciones-destino";

/**
 * Lo que comparten las piezas del editor del diseño propio del catálogo
 * (SISTEMA-139): opciones de los destinos, grupos e imágenes.
 */
export type ContextoEditor = {
  opciones: Opciones;
  /** Para buscar en el servidor los productos de destino (SISTEMA-180). */
  productos: Pick<ProductosDeDestino, "buscar" | "asegurar">;
  grupos: { id: string; name: string }[];
  /** Prepara y sube una imagen; devuelve su id. */
  subirImagen: (archivo: File) => Promise<string>;
  urlImagen: (id: string) => string;
  /** Banners de ejemplo mientras no hay propios (SISTEMA-194). */
  bannersDeEjemplo?: { valor: boolean; cambiar: (valor: boolean) => void };
};

export const EditorContexto = createContext<ContextoEditor>({
  opciones: { OFFER: [], LABORATORY: [], CATEGORY: [], PRODUCT: [] },
  productos: { buscar: () => undefined, asegurar: () => undefined },
  grupos: [],
  subirImagen: () => Promise.reject(new Error("Sin editor")),
  urlImagen: () => "",
});

export const campo =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100";
