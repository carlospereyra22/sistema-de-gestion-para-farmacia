import type { EstadoPedido } from "../catalogo-online/catalogo-reglas";
import type { EstadoPreventa } from "../preventa/preventa-reglas";

/**
 * Pantalla Pedidos (SISTEMA-119): reglas puras para mostrar juntos los pedidos
 * del catálogo online y los de preventa. Cada pedido sigue con sus estados y
 * sus acciones; acá sólo se agrupan para leerlos igual.
 */

export type OrigenPedido = "catalogo" | "preventa";

/** Cómo se agrupan los estados de los dos módulos. */
export type GrupoPedidos =
  "por-atender" | "en-curso" | "entregados" | "cerrados";

export const GRUPOS: readonly GrupoPedidos[] = [
  "por-atender",
  "en-curso",
  "entregados",
  "cerrados",
];

export const ESTADOS_POR_GRUPO: Record<
  GrupoPedidos,
  { catalogo: readonly EstadoPedido[]; preventa: readonly EstadoPreventa[] }
> = {
  // Lo que alguien de la farmacia tiene que mirar.
  "por-atender": { catalogo: ["RECEIVED"], preventa: ["PENDING"] },
  // Ya resuelto, falta entregarlo.
  "en-curso": { catalogo: ["CONFIRMED"], preventa: ["IN_DELIVERY"] },
  entregados: { catalogo: ["DELIVERED"], preventa: ["DELIVERED"] },
  // No se entregan: rechazados por la farmacia o cancelados.
  cerrados: { catalogo: ["REJECTED", "CANCELLED"], preventa: ["CANCELLED"] },
};

/**
 * Lo abierto (por atender y en curso) se ve siempre, sin importar las fechas:
 * un pedido viejo sin resolver no puede quedar escondido por el filtro.
 */
export const grupoUsaFechas = (grupo?: GrupoPedidos) =>
  grupo !== "por-atender" && grupo !== "en-curso";

/** Sólo con los dos módulos habilitados tiene sentido verlos juntos. */
export const vistaUnificadaDisponible = (organizacion: {
  catalogEnabled: boolean;
  preventaEnabled: boolean;
}) => organizacion.catalogEnabled && organizacion.preventaEnabled;

type FilaDelIndice = { id: string; createdAt: Date };

/**
 * Cuáles van en la página (SISTEMA-211): une los dos índices, del más nuevo al
 * más viejo, y corta. A cada índice hay que pedirle los primeros
 * `pagina × porPagina`: podrían ser todos del mismo origen. A igual fecha el
 * orden es siempre el mismo, así ninguno se repite entre dos páginas.
 */
export function paginaDePedidos(
  catalogo: readonly FilaDelIndice[],
  preventa: readonly FilaDelIndice[],
  pagina: number,
  porPagina: number,
): { origen: OrigenPedido; id: string }[] {
  const desde = (pagina - 1) * porPagina;
  return [
    ...catalogo.map((fila) => ({ ...fila, origen: "catalogo" as const })),
    ...preventa.map((fila) => ({ ...fila, origen: "preventa" as const })),
  ]
    .sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime() ||
        a.origen.localeCompare(b.origen),
    )
    .slice(desde, desde + porPagina)
    .map(({ origen, id }) => ({ origen, id }));
}
