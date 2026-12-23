import { useSyncExternalStore } from "react";

import { TOKEN_SIN_CONEXION } from "./cache-local";
import { useConectividad } from "./conectividad";

// De dónde salen los datos de una pantalla (SISTEMA-194). Con conexión, del
// servidor; sin conexión, de la copia de la PC. Armar esa copia lleva un rato
// (o puede no existir todavía), y en ese hueco las pantallas mostraban una
// lista vacía con «No hay productos para los filtros seleccionados». Ahora el
// shell avisa cuándo la copia está armada y, hasta entonces, cada pantalla
// sigue con lo último que trajo del servidor.

export type CopiaDeTrabajo =
  /** Todavía no se armó: se está leyendo, o hay conexión y no hace falta. */
  | "armando"
  /** Catálogo y stock de la PC listos para trabajar sin conexión. */
  | "lista"
  /** Esta PC no tiene la copia: no hay con qué trabajar sin conexión. */
  | "falta";

let copia: CopiaDeTrabajo = "armando";
const oyentes = new Set<() => void>();

export const copiaDeTrabajo = () => copia;

export function marcarCopiaDeTrabajo(estado: CopiaDeTrabajo) {
  if (copia === estado) return;
  copia = estado;
  for (const oyente of oyentes) oyente();
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

export const useCopiaDeTrabajo = () =>
  useSyncExternalStore(suscribir, copiaDeTrabajo, copiaDeTrabajo);

/** Lo que dice una lista cuando no hay ni conexión ni copia. */
export const SIN_COPIA_EN_LA_PC =
  "Sin conexión, y esta PC todavía no tiene la copia para trabajar sin internet. Los datos aparecen apenas vuelva.";

export function origenDeDatos(
  sesionReal: boolean,
  enLinea: boolean,
  copia: CopiaDeTrabajo,
) {
  return {
    /** Se le puede pedir al servidor ahora. */
    pedir: sesionReal && enLinea,
    /** Se dibuja lo que trajo el servidor (también durante un corte). */
    delServidor: sesionReal && (enLinea || copia !== "lista"),
    /** La copia de la PC sigue a mano: al volver internet se ve hasta que
     * llega la página del servidor, y no la que se vio antes del corte. */
    conCopia: copia === "lista",
    /** Se está leyendo la copia de la PC: todavía no se sabe si está vacía. */
    armando: !(sesionReal && enLinea) && copia === "armando",
    /** Ni conexión ni copia. */
    sinDatos: !(sesionReal && enLinea) && copia === "falta",
  };
}

export function useOrigenDeDatos(token: string) {
  const { enLinea } = useConectividad();
  return origenDeDatos(
    token !== TOKEN_SIN_CONEXION,
    enLinea,
    useCopiaDeTrabajo(),
  );
}
