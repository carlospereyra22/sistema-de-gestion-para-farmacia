import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { crearHistorial } from "./al-volver";

/** Una ventana mínima: hasta dónde se puede bajar y dónde se está. */
let alto = 0;
const oyentes = new Map<string, Set<() => void>>();
const ventana = {
  scrollY: 0,
  scrollTo: ({ top }: { top: number }) => {
    ventana.scrollY = Math.min(top, alto);
  },
  addEventListener: (tipo: string, f: () => void) => {
    oyentes.set(tipo, (oyentes.get(tipo) ?? new Set()).add(f));
  },
  removeEventListener: (tipo: string, f: () => void) =>
    void oyentes.get(tipo)?.delete(f),
  setTimeout: () => 1,
  clearTimeout: () => undefined,
};
let crecer: (() => void) | undefined;
const bajarA = (arriba: number) => {
  ventana.scrollTo({ top: arriba });
  oyentes.get("scroll")?.forEach((f) => f());
};
const lugar = (key: string, direccion: string, state: unknown = null) => {
  const [pathname = "", search = ""] = direccion.split("?");
  return { key, pathname, search: search && `?${search}`, state };
};

beforeEach(() => {
  alto = 5000;
  ventana.scrollY = 0;
  oyentes.clear();
  crecer = undefined;
  vi.stubGlobal("window", ventana);
  vi.stubGlobal("document", { body: {} });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(avisar: () => void) {
        crecer = avisar;
      }
      observe() {}
      disconnect() {
        crecer = undefined;
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("volver a una página del catálogo como se la dejó (SISTEMA-194)", () => {
  it("una página nueva arranca arriba y con Atrás se vuelve a la altura", () => {
    const h = crearHistorial();
    const soltar = h.entrar(lugar("a", "/demo"), "POP");
    bajarA(1200);
    soltar();
    const soltarCarrito = h.entrar(lugar("b", "/demo/carrito"), "PUSH");
    expect(ventana.scrollY).toBe(0);
    soltarCarrito();
    h.entrar(lugar("a", "/demo"), "POP");
    expect(ventana.scrollY).toBe(1200);
  });

  it("si todavía no hay alto espera, y si la persona toca algo deja de esperar", () => {
    const h = crearHistorial();
    h.entrar(lugar("a", "/demo"), "POP");
    bajarA(1200);
    h.entrar(lugar("b", "/demo/carrito"), "PUSH")();
    alto = 300;
    h.entrar(lugar("a", "/demo"), "POP");
    expect(ventana.scrollY).toBe(300);
    alto = 5000;
    crecer?.();
    expect(ventana.scrollY).toBe(1200);
    expect(crecer).toBeUndefined();
  });

  it("al filtrar en la misma página no se mueve", () => {
    const h = crearHistorial();
    h.entrar(lugar("a", "/demo"), "POP");
    bajarA(700);
    h.entrar(lugar("b", "/demo?categoria=1"), "PUSH");
    expect(ventana.scrollY).toBe(700);
  });

  it("«Seguir comprando» lleva a los productos que se estaban viendo", () => {
    const h = crearHistorial();
    const lista = lugar("a", "/demo?categoria=1");
    h.entrar(lista, "PUSH");
    h.anotarProductos(lista, { pagina: 5, conStock: true });
    bajarA(900);
    h.entrar(lugar("b", "/demo/carrito"), "PUSH")();
    const ultimos = h.ultimosProductos("/demo");
    expect(ultimos).toEqual({ clave: "a", direccion: "/demo?categoria=1" });
    const vuelta = lugar("c", "/demo?categoria=1", { vuelveA: "a" });
    expect(h.puesto(vuelta, "PUSH")).toEqual({ pagina: 5, conStock: true });
    h.entrar(vuelta, "PUSH");
    expect(ventana.scrollY).toBe(900);
    // Un enlace común al mismo lugar entra de nuevo, desde arriba.
    expect(h.puesto(lugar("d", "/demo?categoria=1"), "PUSH")).toBeUndefined();
    // Cada catálogo, lo suyo.
    expect(h.ultimosProductos("/de")).toBeUndefined();
  });

  it("sigue al recargar, pero no en otra dirección con la misma entrada", () => {
    const guardado = new Map<string, string>();
    const almacen = {
      getItem: (clave: string) => guardado.get(clave) ?? null,
      setItem: (clave: string, valor: string) =>
        void guardado.set(clave, valor),
    };
    const h = crearHistorial(almacen);
    h.entrar(lugar("default", "/demo"), "POP");
    h.anotarProductos(lugar("default", "/demo"), { pagina: 3 });
    bajarA(450);
    h.guardar();
    const otra = crearHistorial(almacen);
    expect(otra.puesto(lugar("default", "/demo"), "POP")).toEqual({
      pagina: 3,
    });
    expect(
      otra.puesto(lugar("default", "/demo/ofertas"), "POP"),
    ).toBeUndefined();
    otra.entrar(lugar("default", "/demo"), "POP");
    expect(ventana.scrollY).toBe(450);
    guardado.set("catalogo-al-volver", "{roto");
    expect(() => crearHistorial(almacen)).not.toThrow();
  });
});
