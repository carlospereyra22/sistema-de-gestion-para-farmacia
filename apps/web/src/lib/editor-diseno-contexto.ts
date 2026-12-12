import { createContext } from "react";

import type { Opciones } from "./opciones-destino";

/**
 * Lo que comparten las piezas del editor del diseño propio del catálogo
 * (SISTEMA-139): opciones de los destinos, grupos e imágenes.
 */
export type ContextoEditor = {
  opciones: Opciones;
  grupos: { id: string; name: string }[];
  /** Prepara y sube una imagen; devuelve su id. */
  subirImagen: (archivo: File) => Promise<string>;
  urlImagen: (id: string) => string;
};

export const EditorContexto = createContext<ContextoEditor>({
  opciones: { OFFER: [], LABORATORY: [], CATEGORY: [], PRODUCT: [] },
  grupos: [],
  subirImagen: () => Promise.reject(new Error("Sin editor")),
  urlImagen: () => "",
});

export const campo =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100";
