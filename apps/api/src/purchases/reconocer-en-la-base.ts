import { catalogSearchWords } from "../catalog/medicine-catalog";
import {
  analizarParaIa,
  candidatosDe,
  prepararProductos,
  type NombreDeProducto,
} from "./reconocer-con-ia";
import { palabrasParaBuscar } from "./reconocer-nombres";

/**
 * Sugerir el medicamento de la base para un renglón de factura que no tiene
 * código de barras y no está en el catálogo de la farmacia (SISTEMA-157):
 * "AMOXICILINA 500MG X 80COMP (X10BLIST) -SAVANT." es FABAMOX 500 mg comp.
 * x 80 de Savant Generic. Con su código y su PVP se crea el producto.
 *
 * Pedido del usuario: "super precisa". Se usan los mismos filtros que para
 * reconocer contra el catálogo (reconocer-con-ia.ts): los mismos números
 * (concentración y cantidad del envase), la misma forma, las mismas
 * variantes y ningún otro laboratorio que el de la factura. Por la droga
 * sola ("AMOXICILINA") sólo si la factura nombra el laboratorio: sin él,
 * la amoxicilina de cualquier laboratorio sería candidata.
 */

/** Lo que hace falta de cada medicamento de la base para compararlo. */
export type MedicamentoDeLaBase = {
  id: string;
  name: string;
  presentation: string;
  laboratory: string;
  activeIngredient: string;
};

/** Cada medicamento por su marca y, como genérico, por su droga. */
export function prepararMedicamentos(
  medicamentos: readonly MedicamentoDeLaBase[],
): NombreDeProducto[] {
  const comun = (m: MedicamentoDeLaBase) => ({
    id: m.id,
    codigos: [],
    ...(m.laboratory.trim() ? { laboratorio: m.laboratory } : {}),
    ...(m.activeIngredient.trim() ? { droga: m.activeIngredient } : {}),
  });
  const porMarca = prepararProductos(
    medicamentos.map((m) => ({
      ...comun(m),
      nombres: [`${m.name} ${m.presentation}`],
    })),
  );
  const porDroga = prepararProductos(
    medicamentos
      .filter((m) => m.activeIngredient.trim() && m.laboratory.trim())
      .map((m) => ({
        ...comun(m),
        // "clavulánico,ácido": las comas separan drogas.
        nombres: [`${m.activeIngredient.replace(/,/g, " ")} ${m.presentation}`],
      })),
  ).map((p) => ({ ...p, generico: true }));
  return [...porMarca, ...porDroga];
}

/**
 * Sin el armado del envase: "80COMP (X10BLIST)" son 80 comprimidos en
 * blísteres de 10, y ese 10 no es un número del producto.
 */
export const sinBlisteres = (nombre: string) =>
  // No si va pegado a otro número: "X10X10 BLISTER" es la caja de 100.
  nombre.replace(
    /(?<![\dx])\(?\s*x\s*\d+\s*bl[ií]st(?:er)?(?:e?s)?\.?\s*\)?/gi,
    " ",
  );

/** Los candidatos de la base para un renglón, sin repetir, el mejor primero. */
export function candidatosEnLaBase(
  nombreFactura: string,
  medicamentos: readonly NombreDeProducto[],
  laboratorios: ReadonlySet<string>,
) {
  const vistos = new Set<string>();
  return candidatosDe(
    sinBlisteres(nombreFactura),
    medicamentos,
    laboratorios,
  ).filter((c) => {
    if (vistos.has(c.id)) return false;
    vistos.add(c.id);
    return true;
  });
}

/**
 * Las palabras para traer de la base los posibles candidatos de un renglón:
 * las de la marca o la droga, sin las de laboratorio. Un candidato tiene que
 * tener alguna (las abreviadas, como "AMOXI", también encuentran).
 */
export function palabrasParaConsultar(
  nombreFactura: string,
  laboratorios: ReadonlySet<string>,
) {
  return [
    ...new Set(
      palabrasParaBuscar(analizarParaIa(sinBlisteres(nombreFactura)))
        .filter((w) => !laboratorios.has(w))
        .flatMap((w) => catalogSearchWords(w))
        .filter((w) => w.length >= 4 && !/^\d+$/.test(w)),
    ),
  ].slice(0, 4);
}
