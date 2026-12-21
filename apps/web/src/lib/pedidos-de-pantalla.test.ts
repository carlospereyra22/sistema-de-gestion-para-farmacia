import { afterEach, describe, expect, it, vi } from "vitest";

import {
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
