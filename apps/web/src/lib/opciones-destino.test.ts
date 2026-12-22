import { expect, it, vi } from "vitest";
import { pedirDestinosPorTandas } from "./opciones-destino";
it.each([201, 500])(
  "divide %i destinos, sin repetir y con una sola tanda en vuelo",
  async (n) => {
    const ids = Array.from({ length: n }, (_, i) => String(i));
    const peticiones: string[][] = [];
    const pedidos = new Set<string>();
    let enCurso = 0;
    let maximo = 0;
    const pedir = async (tanda: string[]) => {
      peticiones.push(tanda);
      maximo = Math.max(maximo, ++enCurso);
      await Promise.resolve();
      enCurso--;
      if (peticiones.length === 2) throw new Error("corte");
      return [];
    };
    const sumar = vi.fn();
    await pedirDestinosPorTandas([...ids, ...ids], pedidos, pedir, sumar);
    expect(maximo).toBe(1);
    expect(peticiones.flat()).toEqual(ids);
    expect(peticiones.every((t) => t.length <= 200)).toBe(true);
    const fallida = peticiones[1];
    peticiones.length = 0;
    await pedirDestinosPorTandas(ids, pedidos, pedir, sumar);
    expect(peticiones).toEqual([fallida]);
    expect(pedidos.size).toBe(n);
  },
);
