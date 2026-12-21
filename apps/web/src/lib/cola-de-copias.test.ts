import { describe, expect, it } from "vitest";
import { crearCola } from "./cola-de-copias";

const esperar = () => new Promise((listo) => setTimeout(listo, 0));

describe("cola de copias", () => {
  it("corre una a la vez y repite una sola vez lo pedido mientras corría", async () => {
    const correr = crearCola();
    const hechas: string[] = [];
    let terminar = () => {};
    correr(
      "stock",
      () =>
        new Promise<void>((listo) => {
          hechas.push("primera");
          terminar = listo;
        }),
    );
    correr("stock", async () => void hechas.push("segunda"));
    correr("stock", async () => void hechas.push("tercera"));
    // Otra copia no espera a esta.
    correr("catalogo", async () => void hechas.push("catalogo"));
    await esperar();
    expect(hechas).toEqual(["primera", "catalogo"]);
    terminar();
    await esperar();
    await esperar();
    expect(hechas).toEqual(["primera", "catalogo", "tercera"]);
  });

  it("una falla no traba las siguientes", async () => {
    const correr = crearCola();
    const hechas: string[] = [];
    correr("stock", () => Promise.reject(new Error("sin conexión")));
    await esperar();
    correr("stock", async () => void hechas.push("otra"));
    await esperar();
    expect(hechas).toEqual(["otra"]);
  });
});
