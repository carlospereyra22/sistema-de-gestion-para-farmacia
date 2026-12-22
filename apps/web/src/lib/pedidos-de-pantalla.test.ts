import { cambiarSesionDeCopias } from "./sesion-de-copias";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  anotarActividad,
  cederAntesDeGuardar,
  anticiparPantalla,
  ritmoDeCopia,
  enFondo,
  empiezaPedido,
  pantallaLibre,
  pedidosDePantallaEnCurso,
  reiniciarPedidosDePantalla,
} from "./pedidos-de-pantalla";

afterEach(() => {
  vi.useRealTimers();
  reiniciarPedidosDePantalla();
});

describe("la pantalla va antes que las copias de fondo (SISTEMA-180)", () => {
  it("cuenta los pedidos de la pantalla y no los de las copias", () => {
    const termina = empiezaPedido("/api/v1/organizations/o/customers");
    empiezaPedido("/api/v1/organizations/o/catalog/products/partes?p=1")();
    empiezaPedido(
      "/api/v1/organizations/o/branches/b/inventory/stock/versiones",
    );
    expect(pedidosDePantallaEnCurso()).toBe(1);
    termina();
    termina();
    expect(pedidosDePantallaEnCurso()).toBe(0);
  });

  it("no inicia una tarea que quedó pendiente del operador anterior", async () => {
    vi.useFakeTimers();
    const termina = empiezaPedido("/api/v1/organizations/o/customers");
    const tarea = vi.fn(async () => true);
    const descartar = expect(enFondo(tarea)).rejects.toMatchObject({
      name: "AbortError",
    });
    cambiarSesionDeCopias();
    termina();
    await vi.advanceTimersByTimeAsync(1100);
    await descartar;
    expect(tarea).not.toHaveBeenCalled();
  });

  it("la tanda espera a que la pantalla termine y quede en calma", async () => {
    vi.useFakeTimers();
    const termina = empiezaPedido("/api/v1/organizations/o/inventory/stock");
    let libre = false;
    void pantallaLibre({ calma: 150 }).then(() => {
      libre = true;
    });
    await vi.advanceTimersByTimeAsync(500);
    expect(libre).toBe(false);
    termina();
    await vi.advanceTimersByTimeAsync(100);
    expect(libre).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(libre).toBe(true);
  });

  it("las precargas van de a una y después de lo que pide la pantalla", async () => {
    vi.useFakeTimers();
    const orden: string[] = [];
    const termina = empiezaPedido("/api/v1/organizations/o/customers");
    const tarea = (nombre: string) => () => {
      orden.push(`empieza ${nombre}`);
      return new Promise<void>((listo) =>
        setTimeout(() => {
          orden.push(`termina ${nombre}`);
          listo();
        }, 100),
      );
    };
    void enFondo(tarea("caja"));
    // Una precarga que falla no traba a las que siguen.
    void enFondo(() => Promise.reject(new Error("sin red"))).catch(() => {});
    void enFondo(tarea("ventas"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(orden).toEqual([]);
    termina();
    await vi.advanceTimersByTimeAsync(2000);
    expect(orden).toEqual([
      "empieza caja",
      "termina caja",
      "empieza ventas",
      "termina ventas",
    ]);
  });

  it("las precargas pasan antes que las tandas de las copias", async () => {
    vi.useFakeTimers();
    const orden: string[] = [];
    const termina = empiezaPedido("/api/v1/organizations/o/customers");
    const tarea = (nombre: string) => async () => {
      orden.push(nombre);
    };
    void enFondo(tarea("catálogo 1"), "baja");
    void enFondo(tarea("catálogo 2"), "baja");
    void enFondo(tarea("ventas"));
    termina();
    await vi.advanceTimersByTimeAsync(5000);
    expect(orden).toEqual(["ventas", "catálogo 1", "catálogo 2"]);
  });

  it("con una pantalla que pide sin parar, la copia avanza igual", async () => {
    vi.useFakeTimers();
    empiezaPedido("/api/v1/organizations/o/cash");
    let libre = false;
    void pantallaLibre({ maximo: 30_000 }).then(() => {
      libre = true;
    });
    await vi.advanceTimersByTimeAsync(29_900);
    expect(libre).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(libre).toBe(true);
  });
});

it("adelanta la intención sostenida y respeta el orden de las demás precargas", async () => {
  vi.useFakeTimers();
  const fin = empiezaPedido("/api/v1/inicio");
  const nombres: string[] = [];
  const anotar = (nombre: string) => async () => nombres.push(nombre);
  void enFondo(anotar("catálogo"), "baja");
  void enFondo(anotar("stock"), "stock");
  void enFondo(anotar("cuentas"), "alta", "Cuentas corrientes");
  void enFondo(anotar("caja"), "inicial");
  const salir = anticiparPantalla("Cuentas corrientes");
  await vi.advanceTimersByTimeAsync(125);
  fin();
  await vi.advanceTimersByTimeAsync(100);
  expect(nombres).toEqual(["cuentas"]);
  salir();
  await vi.advanceTimersByTimeAsync(500);
  expect(nombres).toEqual(["cuentas", "caja", "stock", "catálogo"]);
});
it("adapta la tanda a la respuesta, al volumen y a la actividad", async () => {
  vi.useFakeTimers();
  const ritmo = ritmoDeCopia();
  expect(ritmo.cantidad()).toBe(4);
  ritmo.medir(50, 500);
  ritmo.medir(50, 500);
  expect(ritmo.cantidad()).toBe(8);
  anotarActividad();
  expect(ritmo.cantidad()).toBe(2);
  await vi.advanceTimersByTimeAsync(600);
  ritmo.medir(480, 200);
  expect(ritmo.cantidad()).toBe(4);
  ritmo.medir(50, 4500);
  expect(ritmo.cantidad()).toBe(2);
});

it("sólo catálogo y stock livianos llegan a 32 partes y ceden el turno ante actividad", () => {
  const catalogo = ritmoDeCopia(32);
  const ficha = ritmoDeCopia();
  const grande = ritmoDeCopia(32);
  for (let i = 0; i < 10; i++) {
    catalogo.medir(60, 24);
    ficha.medir(60, 24);
    grande.medir(110, 700);
  }
  expect(catalogo.cantidad()).toBe(32);
  expect(ficha.cantidad()).toBe(8);
  expect(grande.cantidad()).toBe(8);
  catalogo.medir(60, 1500);
  expect(catalogo.cantidad()).toBe(8);
  anotarActividad();
  expect(catalogo.cantidad()).toBe(2);
});

it("si hay actividad durante la descarga espera antes de escribir y limita la espera continua", async () => {
  vi.useFakeTimers();
  anotarActividad();
  const guardar = vi.fn();
  const primera = cederAntesDeGuardar().then(guardar);
  await vi.advanceTimersByTimeAsync(500);
  expect(guardar).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(100);
  await primera;
  const fin = empiezaPedido("/api/v1/inicio");
  const segunda = cederAntesDeGuardar().then(guardar);
  await vi.advanceTimersByTimeAsync(1450);
  expect(guardar).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(50);
  await segunda;
  expect(guardar).toHaveBeenCalledTimes(2);
  fin();
});

it("abrir Finanzas adelanta ambas lecturas en cola sin repetirlas ni arrancar otra tarea", async () => {
  vi.useFakeTimers();
  const fin = empiezaPedido("/api/v1/inicio");
  const orden: string[] = [];
  const anotar = (nombre: string) => async () => orden.push(nombre);
  void enFondo(anotar("otras"), "alta");
  void enFondo(anotar("cuentas"), "baja", "Finanzas");
  void enFondo(anotar("diario"), "baja", "Finanzas");
  const cerrar = anticiparPantalla("Finanzas");
  await vi.advanceTimersByTimeAsync(130);
  fin();
  await vi.advanceTimersByTimeAsync(100);
  expect(orden).toEqual(["cuentas", "diario"]);
  cerrar();
  await vi.advanceTimersByTimeAsync(400);
  expect(orden).toEqual(["cuentas", "diario", "otras"]);
});
