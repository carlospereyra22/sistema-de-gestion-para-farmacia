export type Lectura<T> = {
  datos?: T;
  pendiente?: { revision: string; pedido: Promise<T> };
};

/** Sólo las consultas comunes de la primera página sobreviven al desmontaje.
 * Una nueva revisión tras guardar no puede reutilizar una lectura anterior. */
export function consultarInicio<T>(
  lectura: Lectura<T>,
  revision: string,
  pedir: () => Promise<T>,
): Promise<T> {
  if (lectura.pendiente?.revision === revision) return lectura.pendiente.pedido;
  const pedido = pedir()
    .then((datos) => {
      if (lectura.pendiente?.pedido === pedido) lectura.datos = datos;
      return datos;
    })
    .finally(() => {
      if (lectura.pendiente?.pedido === pedido) delete lectura.pendiente;
    });
  lectura.pendiente = { revision, pedido };
  return pedido;
}
