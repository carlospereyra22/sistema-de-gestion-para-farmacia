export type Avance = (hechas: number, total: number) => void;
type Grupo = "stock" | "catálogo" | "fichas";

/** Medición interna de la sincronización de esta sesión. Sólo se llega al 100 % cuando
 * los almacenes confirman todas sus escrituras, incluso en catálogos vacíos. */
export function crearAvance(catalogo: boolean, stock: boolean) {
  const grupos = new Map<Grupo, number>();
  if (stock) grupos.set("stock", 0);
  if (catalogo) {
    grupos.set("catálogo", 0);
    grupos.set("fichas", 0);
  }
  const avisos = new Set<() => void>();
  const actualizar = (grupo: Grupo, valor: number) => {
    if (!grupos.has(grupo) || grupos.get(grupo) === valor) return;
    grupos.set(grupo, valor);
    avisos.forEach((avisar) => avisar());
  };
  return {
    suscribir: (avisar: () => void) => {
      avisos.add(avisar);
      return () => {
        avisos.delete(avisar);
      };
    },
    porcentaje: () => {
      const valores = [...grupos.values()];
      if (!valores.length) return null;
      if (valores.some((n) => n < 0)) return -1;
      return Math.floor(valores.reduce((a, b) => a + b, 0) / valores.length);
    },
    async seguir<T>(grupo: Grupo, trabajo: (avance: Avance) => Promise<T>) {
      actualizar(grupo, 0);
      try {
        const resultado = await trabajo((hechas, total) =>
          actualizar(
            grupo,
            Math.min(99, Math.floor((100 * hechas) / Math.max(total, 1))),
          ),
        );
        actualizar(grupo, 100);
        return resultado;
      } catch (error) {
        actualizar(grupo, -1);
        throw error;
      }
    },
  };
}
