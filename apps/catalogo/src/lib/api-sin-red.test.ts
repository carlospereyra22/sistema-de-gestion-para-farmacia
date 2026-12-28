import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adjuntarEnChat, getMisPedidos, salirDelCatalogo } from "./api";

const SIN_CONEXION = "No hay conexión. Revisá tu internet y probá de nuevo.";
const corte = () => new TypeError("Failed to fetch");

describe("el catálogo sin internet (SISTEMA-216)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("navigator", { onLine: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("avisa en español que no hay conexión", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(corte()));
    const falla = expect(getMisPedidos("farmacia")).rejects.toThrow(
      SIN_CONEXION,
    );
    await vi.runAllTimersAsync();
    await falla;
  });

  it("en un corte corto la consulta se repite sola", async () => {
    const pedir = vi
      .fn()
      .mockRejectedValueOnce(corte())
      .mockResolvedValue(new Response("[]"));
    vi.stubGlobal("fetch", pedir);
    const pedidos = getMisPedidos("farmacia");
    await vi.runAllTimersAsync();
    expect(await pedidos).toEqual([]);
    expect(pedir).toHaveBeenCalledTimes(2);
  });

  it("sin internet espera a que vuelva y sigue", async () => {
    const ventana = new EventTarget();
    vi.stubGlobal("window", ventana);
    vi.stubGlobal("navigator", { onLine: false });
    const pedir = vi
      .fn()
      .mockRejectedValueOnce(corte())
      .mockResolvedValue(new Response("[]"));
    vi.stubGlobal("fetch", pedir);
    const pedidos = getMisPedidos("farmacia");
    await vi.advanceTimersByTimeAsync(8_000);
    expect(pedir).toHaveBeenCalledTimes(1);
    ventana.dispatchEvent(new Event("online"));
    expect(await pedidos).toEqual([]);
  });

  it("lo que se envía no se repite solo", async () => {
    const pedir = vi.fn().mockRejectedValue(corte());
    vi.stubGlobal("fetch", pedir);
    await expect(salirDelCatalogo("farmacia")).rejects.toThrow(SIN_CONEXION);
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it("no espera para siempre: 30 segundos, y 2 minutos para un archivo", async () => {
    const tope = vi.spyOn(AbortSignal, "timeout");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => new Response("[]")),
    );
    await getMisPedidos("farmacia");
    await adjuntarEnChat("farmacia", "1", "foto.jpg", new Blob(["x"]));
    expect(tope.mock.calls.map(([ms]) => ms)).toEqual([30_000, 120_000]);
  });
});
