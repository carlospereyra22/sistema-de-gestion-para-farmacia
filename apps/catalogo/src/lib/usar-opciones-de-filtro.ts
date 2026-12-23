import { useEffect, useState } from "react";

import {
  getCategoriasCatalogo,
  getLaboratoriosCatalogo,
  getOfertasCatalogo,
} from "./api";
import { claveDeRecuerdo, recordado, recordar } from "./recuerdo";

type Opcion = { id: string; name: string };

export type OpcionesDeFiltro = {
  categorias: Opcion[];
  laboratorios: (Opcion & { productos: number })[];
  ofertas: Opcion[];
};

const VACIAS: OpcionesDeFiltro = {
  categorias: [],
  laboratorios: [],
  ofertas: [],
};

/**
 * Categorías, laboratorios y ofertas para filtrar. Llegan juntas
 * (SISTEMA-194): de a una, la columna de filtros se rearmaba tres veces y
 * titilaba. Si una falla, queda la última que se vio.
 */
export async function pedirOpcionesDeFiltro(
  slug: string,
  usuario: string | undefined,
): Promise<OpcionesDeFiltro> {
  const clave = claveDeRecuerdo(slug, usuario, "opciones-de-filtro");
  const antes = recordado<OpcionesDeFiltro>(clave) ?? VACIAS;
  const [categorias, laboratorios, ofertas] = await Promise.all([
    getCategoriasCatalogo(slug).catch(() => antes.categorias),
    getLaboratoriosCatalogo(slug).catch(() => antes.laboratorios),
    getOfertasCatalogo(slug).catch(() => antes.ofertas),
  ]);
  const opciones = { categorias, laboratorios, ofertas };
  recordar(clave, opciones);
  anotarOfertas(slug, ofertas.length);
  return opciones;
}

const claveDeCantidad = (slug: string) => `catalogo:${slug}:ofertas`;

/**
 * Cuántas ofertas había la última vez en este navegador, para guardarles el
 * lugar justo antes de que lleguen (SISTEMA-194). Sin memoria, tres.
 */
export function ofertasDeLaUltimaVez(slug: string): number {
  try {
    const cantidad = Number(localStorage.getItem(claveDeCantidad(slug)) ?? 3);
    return Number.isInteger(cantidad) && cantidad >= 0
      ? Math.min(cantidad, 40)
      : 3;
  } catch {
    return 3;
  }
}

function anotarOfertas(slug: string, cantidad: number) {
  try {
    localStorage.setItem(claveDeCantidad(slug), String(cantidad));
  } catch {
    // Sin lugar o en privado: la próxima vez se guarda el lugar de siempre.
  }
}

/** Sin `opciones` todavía, la página les guarda el lugar. */
export function useOpcionesDeFiltro(slug: string, usuario: string | undefined) {
  const [opciones, setOpciones] = useState<OpcionesDeFiltro | undefined>(() =>
    recordado(claveDeRecuerdo(slug, usuario, "opciones-de-filtro")),
  );
  useEffect(() => {
    let vigente = true;
    void pedirOpcionesDeFiltro(slug, usuario).then((nuevas) => {
      if (vigente) setOpciones(nuevas);
    });
    return () => {
      vigente = false;
    };
  }, [slug, usuario]);
  return { ...(opciones ?? VACIAS), esperandoOpciones: !opciones };
}
