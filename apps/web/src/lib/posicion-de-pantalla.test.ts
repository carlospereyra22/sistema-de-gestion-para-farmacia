import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ESPERA_DE_POSICION_MS, crearPosiciones } from "./posicion-de-pantalla";

// Una ventana mínima: hasta dónde se puede bajar depende de `alto`.
class Lista extends EventTarget {
  isConnected = true;
  scrollTop = 0;
  scrollLeft = 0;
  children: unknown[] = [];
  constructor(readonly dataset: { posicion?: string } = {}) {
    super();
  }
}
let alto: number;
let crecio: Set<() => void>;
let documento: EventTarget & {
  body: object;
  querySelector: (selector: string) => Lista | null;
};
let enPantalla: Lista[];
let ventana: EventTarget & { scrollX: number; scrollY: number };

const moverse = (target: EventTarget) => {
  const evento = new Event("scroll");
  Object.defineProperty(evento, "target", { value: target });
  ventana.dispatchEvent(evento);
};
const bajar = (arriba: number) => {
  ventana.scrollY = Math.min(arriba, alto);
  moverse(documento);
};

beforeEach(() => {
  vi.useFakeTimers();
  alto = 5000;
  crecio = new Set();
  enPantalla = [];
  documento = Object.assign(new EventTarget(), {
    body: {},
    querySelector: (selector: string) =>
      enPantalla.find(
        ({ dataset }) => selector === `[data-posicion="${dataset.posicion}"]`,
      ) ?? null,
  });
  ventana = Object.assign(new EventTarget(), {
    scrollX: 0,
    scrollY: 0,
    scrollTo: ({ top = 0 }: ScrollToOptions) => {
      ventana.scrollY = Math.min(top, alto);
    },
    setTimeout,
    clearTimeout,
  });
  vi.stubGlobal("window", ventana);
  vi.stubGlobal("document", documento);
  vi.stubGlobal("HTMLElement", Lista);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private avisar: () => void) {}
      observe() {
        crecio.add(this.avisar);
      }
      disconnect() {
        crecio.delete(this.avisar);
      }
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Va de una pantalla a otra, como el armazón. */
function navegar() {
  const posiciones = crearPosiciones();
  let salir = () => {};
  let actual = "";
  return {
    ir(lugar: string) {
      salir();
      actual = lugar;
      salir = posiciones.entrar(lugar);
    },
    olvidar: (prefijo: string) => posiciones.olvidar(prefijo, actual),
  };
}

it("la primera vez arriba; al volver, a la altura en la que se estaba", () => {
  const { ir } = navegar();
  ir("Productos");
  bajar(700);
  ir("Clientes");
  expect(ventana.scrollY).toBe(0);
  bajar(300);
  ir("Productos");
  expect(ventana.scrollY).toBe(700);
  ir("Clientes");
  expect(ventana.scrollY).toBe(300);
});

it("si los datos llegan después, espera a que haya alto y recién ahí baja", () => {
  const { ir } = navegar();
  ir("Productos");
  bajar(700);
  ir("Clientes");
  alto = 100;
  ir("Productos");
  expect(ventana.scrollY).toBe(100);
  // El que se movió fue el navegador, no la persona: no se anota.
  moverse(documento);
  alto = 5000;
  for (const avisar of [...crecio]) avisar();
  expect(ventana.scrollY).toBe(700);
  expect(crecio.size).toBe(0);
});

it("mientras espera, si la persona toca algo manda ella; y no espera para siempre", () => {
  const { ir } = navegar();
  ir("Productos");
  bajar(700);
  ir("Clientes");
  alto = 100;
  ir("Productos");
  ventana.dispatchEvent(new Event("wheel"));
  expect(crecio.size).toBe(0);
  bajar(40);
  ir("Clientes");
  ir("Productos");
  expect(ventana.scrollY).toBe(40);
  bajar(90);
  ir("Clientes");
  alto = 10;
  ir("Productos");
  expect(crecio.size).toBe(1);
  vi.advanceTimersByTime(ESPERA_DE_POSICION_MS);
  expect(crecio.size).toBe(0);
});

it("también las listas con barra propia que quedan montadas", () => {
  const { ir } = navegar();
  const lista = new Lista();
  const cerrada = new Lista();
  ir("Ventas");
  lista.scrollTop = 140;
  moverse(lista);
  cerrada.scrollTop = 60;
  moverse(cerrada);
  ir("Productos");
  // Al ocultarse, el navegador la deja arriba; el otro menú ya no está.
  lista.scrollTop = 0;
  cerrada.scrollTop = 0;
  cerrada.isConnected = false;
  ir("Ventas");
  expect(lista.scrollTop).toBe(140);
  expect(cerrada.scrollTop).toBe(0);
});

it("y las de una pantalla que se arma de nuevo, por su nombre", () => {
  const { ir } = navegar();
  const primera = new Lista({ posicion: "mensajes" });
  ir("Mensajes");
  primera.scrollTop = 140;
  moverse(primera);
  ir("Productos");
  primera.isConnected = false;
  const segunda = new Lista({ posicion: "mensajes" });
  enPantalla = [segunda];
  ir("Mensajes");
  expect(segunda.scrollTop).toBe(140);
});

it("al abrir algo puntual o cambiar de sucursal se entra desde arriba", () => {
  const { ir, olvidar } = navegar();
  ir("Compras::");
  bajar(700);
  ir("Clientes::");
  bajar(300);
  olvidar("Compras:");
  ir("Compras::");
  expect(ventana.scrollY).toBe(0);
  bajar(500);
  olvidar(""); // Otra sucursal: la que se está viendo no se mueve.
  expect(ventana.scrollY).toBe(500);
  ir("Clientes::");
  expect(ventana.scrollY).toBe(0);
  ir("Compras::");
  expect(ventana.scrollY).toBe(500);
});
