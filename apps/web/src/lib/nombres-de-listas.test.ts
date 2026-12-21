import { afterEach, describe, expect, it, vi } from "vitest";

// SISTEMA-180: para elegir una lista se piden sólo los nombres; sin conexión,
// la copia completa que la PC guardó al entrar.
const pedidos: string[] = [];
let sinConexionEnResumidas = false;
vi.mock("./api-fetch", async (original) => {
  const modulo = await original<typeof import("./api-fetch")>();
  return {
    ...modulo,
    apiFetch: (url: string) => {
      pedidos.push(url);
      if (sinConexionEnResumidas && url.includes("sinPrecios=1"))
        return Promise.reject(new modulo.SinConexionError());
      const precios = url.includes("sinPrecios=1")
        ? []
        : [{ productId: "p1", amountMinor: "1000" }];
      return Promise.resolve(
        new Response(
          JSON.stringify([{ id: "l1", name: "Mayorista", prices: precios }]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    },
  };
});

const { getNombresDeListas } = await import("./api");

afterEach(() => {
  pedidos.length = 0;
  sinConexionEnResumidas = false;
});

describe("getNombresDeListas", () => {
  it("pide las listas sin los precios de cada producto", async () => {
    const listas = await getNombresDeListas("token", "org");
    expect(pedidos).toEqual([
      expect.stringContaining(
        "/organizations/org/catalog/price-lists?sinPrecios=1",
      ),
    ]);
    expect(listas.map((l) => [l.id, l.name])).toEqual([["l1", "Mayorista"]]);
  });

  it("sin conexión usa la copia completa guardada en la PC", async () => {
    sinConexionEnResumidas = true;
    const listas = await getNombresDeListas("token", "org");
    expect(pedidos[1]).toMatch(/\/catalog\/price-lists$/);
    expect(listas.map((l) => l.name)).toEqual(["Mayorista"]);
  });
});
