import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { enRatosLibres } from "./ratos-libres";

describe("trabajo en los ratos libres (SISTEMA-194)", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Un navegador con las dos numeraciones, que empiezan las dos en 1. */
  const navegador = (conRatos = true) => {
    const tareas = new Map<number, (libre?: IdleDeadline) => void>();
    const relojes = new Map<number, () => void>();
    let tarea = 0;
    let reloj = 0;
    const ventana = {
      ...(conRatos
        ? {
            requestIdleCallback: (f: () => void) => {
              tareas.set(++tarea, f);
              return tarea;
            },
            cancelIdleCallback: (id: number) => void tareas.delete(id),
          }
        : {}),
      setTimeout: (f: () => void) => {
        relojes.set(++reloj, f);
        return reloj;
      },
      clearTimeout: (id: number) => void relojes.delete(id),
    };
    vi.stubGlobal("window", ventana);
    const correr = (de: Map<number, () => void>) => {
      const [id, f] = [...de][0]!;
      de.delete(id);
      f();
    };
    return { tareas, relojes, correr };
  };

  it("cancelar no toca el reloj de otro que tiene el mismo número", () => {
    const { tareas, relojes } = navegador();
    const renovar = window.setTimeout(() => {}, 720_000);
    const cancelar = enRatosLibres(() => false);
    expect([...tareas.keys()]).toEqual([renovar]);

    cancelar();

    expect(tareas.size).toBe(0);
    expect(relojes.has(renovar)).toBe(true);
  });

  it("cancelar cuando ya terminó no cancela nada", () => {
    const { tareas, relojes, correr } = navegador();
    window.setTimeout(() => {}, 720_000);
    const cancelar = enRatosLibres(() => false);
    correr(tareas);
    window.requestIdleCallback(() => {});

    cancelar();

    expect(tareas.size).toBe(1);
    expect(relojes.size).toBe(1);
  });

  it("sigue hasta terminar, también sin ratos libres", () => {
    for (const conRatos of [true, false]) {
      const { tareas, relojes, correr } = navegador(conRatos);
      let quedan = 3;
      enRatosLibres(() => --quedan > 0);
      const cola = conRatos ? tareas : relojes;
      while (cola.size) correr(cola);
      expect(quedan).toBe(0);
    }
  });

  it("sin ratos libres cancela su propio reloj", () => {
    const { relojes } = navegador(false);
    window.setTimeout(() => {}, 720_000);
    enRatosLibres(() => true)();
    expect([...relojes.keys()]).toEqual([1]);
  });

  it("nadie más usa las funciones del navegador a mano", () => {
    const raiz = join(import.meta.dirname, "..");
    const archivos = readdirSync(raiz, { recursive: true, encoding: "utf8" })
      .filter((a) => /\.tsx?$/.test(a) && !/ratos-libres/.test(a))
      .filter((a) =>
        /IdleCallback\(/.test(readFileSync(join(raiz, a), "utf8")),
      );
    expect(archivos).toEqual([]);
  });
});
