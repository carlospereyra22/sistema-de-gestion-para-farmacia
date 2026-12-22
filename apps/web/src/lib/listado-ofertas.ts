import { getOfertas, type DetalleOferta, type Oferta } from "./ofertas-api";

/** Sólo el listado de gestión sin filtros. El de Ventas excluye los
 * borradores y no trae las estadísticas de cada oferta. */
export type InicioOfertas = {
  datos?: Oferta[];
  pendiente?: Promise<Oferta[]>;
};

export function consultarOfertas(
  inicio: InicioOfertas,
  token: string,
  empresa: string,
) {
  if (inicio.pendiente) return inicio.pendiente;
  const pedido = getOfertas(token, empresa)
    .then((datos) => {
      if (inicio.pendiente === pedido) inicio.datos = datos;
      return datos;
    })
    .finally(() => {
      if (inicio.pendiente === pedido) delete inicio.pendiente;
    });
  inicio.pendiente = pedido;
  return pedido;
}

/** Una lectura previa al guardado no debe deshacer el cambio, tampoco
 * cuando se editó desde una búsqueda y después se limpian los filtros. */
export function registrarCambioOferta(
  inicio: InicioOfertas,
  detalle: DetalleOferta,
) {
  delete inicio.pendiente;
  if (!inicio.datos) return;
  const oferta: Oferta & Partial<DetalleOferta> = { ...detalle };
  delete oferta.historial;
  delete oferta.ventas;
  const existe = inicio.datos.some((item) => item.id === oferta.id);
  inicio.datos = existe
    ? inicio.datos.map((item) => (item.id === oferta.id ? oferta : item))
    : [oferta, ...inicio.datos];
}
