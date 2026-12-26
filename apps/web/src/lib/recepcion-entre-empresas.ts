import type {
  EleccionAlRecibir,
  LotePorRecibir,
  ProductoDeDestino,
  ProductoPorRecibir,
  RecepcionEntreEmpresas,
} from "@gestion/contracts";

import { aCentavos, aTextoDeImporte, pesos } from "./finanzas";

// Recibir de otra empresa (SISTEMA-203): a qué producto de acá entra cada uno y
// qué falta completar. La que decide es la API; esto arma lo que se le manda.

/** Crear el producto, en lugar de sumarlo a uno que ya existe. */
export const NUEVO = "nuevo";

export type LoteCargado = { numero: string; vence: string };

/** Lo que la persona va eligiendo para un producto que llega. */
export type Eleccion = {
  /** El id de uno de acá, `NUEVO`, o "" si falta elegir. */
  entraEn: string;
  /** El que encontró con el buscador. */
  buscado?: ProductoDeDestino;
  seguirPvp: boolean;
  nombre: string;
  categoria: string;
  precio: string;
  /** Por renglón: los que llegan sin número de lote. */
  lotes: Readonly<Record<string, LoteCargado>>;
};

type Permisos = Pick<
  RecepcionEntreEmpresas,
  "puedeCrear" | "puedeCambiarPrecios"
>;

/** Por qué no se puede crear; null si se puede. */
export const motivoParaNoCrear = (
  { nuevo }: ProductoPorRecibir,
  { puedeCrear }: Permisos,
) =>
  nuevo.motivo ??
  (puedeCrear
    ? null
    : "No tenés permiso para crear productos. Pedíselo al dueño de la empresa.");

/** Los de acá entre los que se elige: primero el reconocido. */
export function candidatos(
  { reconocido, parecidos }: ProductoPorRecibir,
  buscado?: ProductoDeDestino,
): ProductoDeDestino[] {
  const todos = [
    ...(reconocido ? [reconocido.producto] : []),
    ...parecidos,
    ...(buscado ? [buscado] : []),
  ];
  return [
    ...new Map(todos.map((producto) => [producto.id, producto])).values(),
  ];
}

/**
 * Cómo arranca cada producto. El reconocido ya viene elegido y, si no hay
 * ninguno que se le parezca, se crea. Con parecidos elige la persona: sumarlo
 * al que no es mezclaría el stock de dos productos.
 */
export function eleccionInicial(
  producto: ProductoPorRecibir,
  permisos: Permisos,
): Eleccion {
  const { reconocido, parecidos, nuevo } = producto;
  const seCrea =
    !reconocido && !parecidos.length && !motivoParaNoCrear(producto, permisos);
  return {
    entraEn:
      reconocido && !reconocido.producto.motivo
        ? reconocido.producto.id
        : seCrea
          ? NUEVO
          : "",
    seguirPvp: true,
    nombre: producto.name,
    categoria: nuevo.categoryId ?? "",
    precio: aTextoDeImporte(nuevo.precioMinor),
    lotes: {},
  };
}

/** El producto de acá que está elegido; undefined si es nuevo o falta elegir. */
export const elegido = (producto: ProductoPorRecibir, eleccion: Eleccion) =>
  candidatos(producto, eleccion.buscado).find(
    ({ id }) => id === eleccion.entraEn,
  );

/** Si, con lo elegido, el precio de acá pasa a ser el del PVP. */
export const pasaAlPvp = (
  producto: ProductoPorRecibir,
  eleccion: Eleccion,
  { puedeCambiarPrecios }: Permisos,
) =>
  puedeCambiarPrecios &&
  eleccion.seguirPvp &&
  elegido(producto, eleccion)?.pvp.estado === "SE_PUEDE";

/** Los lotes que hay que cargar: llegan sin número y acá hace falta. */
export function lotesPorCargar(
  producto: ProductoPorRecibir,
  eleccion: Eleccion,
  permisos: Permisos,
): LotePorRecibir[] {
  const llevaLote =
    eleccion.entraEn === NUEVO
      ? producto.nuevo.llevaLote
      : // Lo que sigue el PVP es un medicamento, y ésos siempre llevan lote.
        elegido(producto, eleccion)?.llevaLote ||
        pasaAlPvp(producto, eleccion, permisos);
  return llevaLote
    ? producto.lotes.filter(({ numero }) => numero === null)
    : [];
}

/** Si, junto con el lote, se ofrece cargar el vencimiento. */
export const pideVencimiento = (
  producto: ProductoPorRecibir,
  eleccion: Eleccion,
  permisos: Permisos,
) =>
  eleccion.entraEn === NUEVO
    ? producto.nuevo.llevaVencimiento
    : Boolean(elegido(producto, eleccion)?.llevaVencimiento) ||
      pasaAlPvp(producto, eleccion, permisos);

/** Qué falta para recibir este producto; "" si está completo. */
export function loQueFalta(
  producto: ProductoPorRecibir,
  eleccion: Eleccion,
  permisos: Permisos,
): string {
  if (!eleccion.entraEn) return "Elegí a qué producto entra.";
  if (eleccion.entraEn === NUEVO) {
    if (eleccion.nombre.trim().length < 2)
      return "Escribí el nombre del producto nuevo.";
    if (!producto.nuevo.siguePvp && !aCentavos(eleccion.precio))
      return "Escribí el precio de venta.";
  }
  return lotesPorCargar(producto, eleccion, permisos).some(
    ({ itemId }) => !eleccion.lotes[itemId]?.numero.trim(),
  )
    ? "Escribí el número de lote."
    : "";
}

/**
 * Lo elegido, en una línea: con muchos productos se controla sin abrir cada
 * uno. Un precio que cambia se dice siempre.
 */
export function resumenDe(
  producto: ProductoPorRecibir,
  eleccion: Eleccion,
  permisos: Permisos,
  /** La categoría del que se crea; "" si no tiene. */
  categoria = "",
): { donde: string; precio: string } {
  if (eleccion.entraEn === NUEVO) {
    const { siguePvp, precioMinor } = producto.nuevo;
    const nombre = eleccion.nombre.trim();
    return {
      donde: `${nombre === producto.name ? "Se crea nuevo" : `Se crea como ${nombre}`}, ${categoria ? `en ${categoria}` : "sin categoría"}`,
      precio: siguePvp
        ? `Se vende a ${pesos(precioMinor)} y sigue el PVP`
        : `Se vende a ${pesos(aCentavos(eleccion.precio))}`,
    };
  }
  const destino = elegido(producto, eleccion);
  if (!destino) return { donde: "", precio: "" };
  const actual = destino.precioMinor
    ? pesos(destino.precioMinor)
    : "sin precio";
  return {
    donde: `Entra a ${destino.name}`,
    precio: pasaAlPvp(producto, eleccion, permisos)
      ? `Su precio pasa de ${actual} a ${pesos(destino.pvp.precioMinor)} y sigue el PVP`
      : `Su precio no cambia: ${actual}`,
  };
}

/** Lo elegido, como lo espera la API. Sólo si no falta nada. */
export function paraEnviar(
  productos: readonly ProductoPorRecibir[],
  elecciones: Readonly<Record<string, Eleccion>>,
  permisos: Permisos,
): EleccionAlRecibir[] {
  return productos.map((producto) => {
    const eleccion = elecciones[producto.id]!;
    const lotes = lotesPorCargar(producto, eleccion, permisos).map(
      ({ itemId }) => {
        const { numero, vence } = eleccion.lotes[itemId]!;
        return { itemId, numero: numero.trim(), ...(vence ? { vence } : {}) };
      },
    );
    return {
      productId: producto.id,
      ...(eleccion.entraEn === NUEVO
        ? {
            nuevo: {
              name: eleccion.nombre.trim(),
              ...(eleccion.categoria ? { categoryId: eleccion.categoria } : {}),
              // Con PVP, el precio lo pone la API.
              ...(producto.nuevo.siguePvp
                ? {}
                : { priceMinor: Number(aCentavos(eleccion.precio)) }),
            },
          }
        : {
            entraEn: eleccion.entraEn,
            ...(pasaAlPvp(producto, eleccion, permisos)
              ? { seguirPvp: true }
              : {}),
          }),
      ...(lotes.length ? { lotes } : {}),
    };
  });
}

export const unidadesDe = ({ lotes }: Pick<ProductoPorRecibir, "lotes">) =>
  lotes.reduce((suma, { unidades }) => suma + unidades, 0);
