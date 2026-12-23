import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiFetch, SinConexionError } from "./api-fetch";
import {
  conectividad,
  configurarSalud,
  esperaDelSondeo,
  esperarServidor,
  marcarEnLinea,
  marcarSinConexion,
} from "./conectividad";
import { origenDeDatos } from "./copia-de-trabajo";

// Un corte de un instante (SISTEMA-194): la API que se reinicia o un microcorte
// vaciaban la pantalla con «No hay productos para los filtros seleccionados».

const SALUD = "http://api.prueba/health";
const DATOS = "/api/v1/organizations/o/products";

/** Un servidor que contesta 503 hasta que pasan `corte` ms. */
function servidorConCorte(corte: number) {
  const vuelve = Date.now() + corte;
  const pedidos: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      pedidos.push(`${init?.method ?? "GET"} ${url}`);
      if (Date.now() < vuelve)
        return url === SALUD
          ? Promise.reject(new TypeError("red"))
          : Promise.resolve(
              new Response("<html>", {
                status: 503,
                headers: { "content-type": "text/html" },
              }),
            );
      return Promise.resolve(Response.json({ items: ["a"] }));
    }),
  );
  return pedidos;
}

describe("un corte breve no llega a la pantalla", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    marcarEnLinea();
    configurarSalud(SALUD);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    configurarSalud(undefined);
    marcarEnLinea();
  });

  it("espera a que vuelva y repite la consulta, sin pasar a sin conexión", async () => {
    const pedidos = servidorConCorte(1500);
    const respuesta = apiFetch(DATOS);
    await vi.advanceTimersByTimeAsync(3500);
    expect(await (await respuesta).json()).toEqual({ items: ["a"] });
    expect(conectividad().enLinea).toBe(true);
    expect(pedidos.filter((p) => p === `GET ${DATOS}`)).toHaveLength(2);
  });

  it("si no vuelve a tiempo, pasa a sin conexión", async () => {
    servidorConCorte(60_000);
    const respuesta = apiFetch(DATOS).then(
      () => "llegó",
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(12_000);
    expect(await respuesta).toBeInstanceOf(SinConexionError);
    expect(conectividad().enLinea).toBe(false);
  });

  it("una operación que escribe nunca se manda dos veces sola", async () => {
    const pedidos = servidorConCorte(800);
    const respuesta = apiFetch(DATOS, { method: "POST", body: "{}" }).catch(
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(12_000);
    await respuesta;
    expect(pedidos.filter((p) => p.startsWith("POST"))).toHaveLength(1);
  });

  it("los pedidos que fallan juntos comparten la espera", () => {
    servidorConCorte(1000);
    expect(esperarServidor()).toBe(esperarServidor());
  });

  it("sin red en el navegador o ya sin conexión, no se espera", async () => {
    servidorConCorte(1000);
    vi.stubGlobal("navigator", { onLine: false });
    expect(await esperarServidor()).toBe(false);
    vi.stubGlobal("navigator", { onLine: true });
    marcarSinConexion();
    expect(await esperarServidor()).toBe(false);
  });

  it("pregunta seguido al principio y después cada 15 segundos", () => {
    expect([0, 1, 2].map(esperaDelSondeo)).toEqual([1000, 1500, 2000]);
    expect(esperaDelSondeo(6)).toBe(15_000);
    expect(esperaDelSondeo(500)).toBe(15_000);
  });
});

describe("de dónde salen los datos de una pantalla", () => {
  it("con conexión, del servidor", () => {
    expect(origenDeDatos(true, true, "armando")).toMatchObject({
      pedir: true,
      delServidor: true,
      armando: false,
      sinDatos: false,
    });
  });

  it("en un corte sigue lo del servidor hasta que la copia está armada", () => {
    expect(origenDeDatos(true, false, "armando")).toMatchObject({
      pedir: false,
      delServidor: true,
      armando: true,
    });
    expect(origenDeDatos(true, false, "lista")).toMatchObject({
      delServidor: false,
      armando: false,
      sinDatos: false,
    });
  });

  it("sin copia en la PC lo dice, en vez de «no hay productos»", () => {
    expect(origenDeDatos(true, false, "falta").sinDatos).toBe(true);
    expect(origenDeDatos(true, true, "falta").sinDatos).toBe(false);
  });

  it("al volver, la copia sigue a mano hasta que llega la página pedida", () => {
    expect(origenDeDatos(true, true, "lista")).toMatchObject({
      delServidor: true,
      conCopia: true,
    });
  });
});
