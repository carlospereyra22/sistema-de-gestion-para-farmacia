// Copias de la PC en segundo plano (SISTEMA-180): una a la vez por nombre. Si
// se pide otra mientras corre, se hace una sola vez más al terminar (con lo
// último pedido), en lugar de amontonar descargas.

export type Cola = (nombre: string, tarea: () => Promise<unknown>) => void;

export function crearCola(): Cola {
  const corriendo = new Set<string>();
  const siguiente = new Map<string, () => Promise<unknown>>();
  const correr: Cola = (nombre, tarea) => {
    if (corriendo.has(nombre)) {
      siguiente.set(nombre, tarea);
      return;
    }
    corriendo.add(nombre);
    void tarea()
      .catch(() => {})
      .finally(() => {
        corriendo.delete(nombre);
        const otra = siguiente.get(nombre);
        siguiente.delete(nombre);
        if (otra) correr(nombre, otra);
      });
  };
  return correr;
}
