import { useState } from "react";

/** Cada consulta la llama al empezar; lo que devuelve, al contestar o al
 * descartarse (se puede llamar más de una vez). */
export type AvisarConsulta = () => () => void;

/**
 * La ventana de una operación se cierra junto con los datos nuevos
 * (SISTEMA-194): si se cierra antes, por un instante se ve «Registrado» con los
 * importes viejos y después cambian.
 *
 * `alDia(pedir)` vuelve a consultar y espera a que terminen todas las consultas
 * que avisaron con `consulta`. Si tardan más que `tope`, sigue igual: lo
 * registrado ya está y los datos llegan solos.
 */
export function crearEsperaDeConsultas(tope = 5000) {
  let enCurso = 0;
  let avisar: (() => void) | undefined;
  const consulta: AvisarConsulta = () => {
    enCurso++;
    let abierta = true;
    return () => {
      if (!abierta) return;
      abierta = false;
      enCurso--;
      // En el mismo efecto una consulta se descarta y otra la reemplaza.
      queueMicrotask(() => {
        if (!enCurso) avisar?.();
      });
    };
  };
  const alDia = (pedir: () => void) =>
    new Promise<void>((resolver) => {
      const fin = () => {
        clearTimeout(limite);
        avisar = undefined;
        resolver();
      };
      const limite = setTimeout(fin, tope);
      avisar = fin;
      pedir();
    });
  return { consulta, alDia };
}

export const useCerrarConDatos = () =>
  useState(() => crearEsperaDeConsultas())[0];
