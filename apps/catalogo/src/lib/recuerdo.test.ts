import { describe, expect, it } from "vitest";

import { claveDeRecuerdo, recordado, recordar } from "./recuerdo";

describe("lo último que se vio en cada página (SISTEMA-133)", () => {
  it("devuelve lo guardado con la misma clave", () => {
    const clave = claveDeRecuerdo("demo", "a@b.c", "pedidos");
    recordar(clave, [1, 2]);
    expect(recordado(clave)).toEqual([1, 2]);
  });

  it("cada farmacia y cada consulta tienen lo suyo", () => {
    recordar(claveDeRecuerdo("demo", "a@b.c", "cuenta"), "de a");
    expect(recordado(claveDeRecuerdo("demo", "otra@b.c", "cuenta"))).toBe(
      undefined,
    );
    expect(claveDeRecuerdo("demo", "a@b.c", "productos", 1, false)).not.toBe(
      claveDeRecuerdo("demo", "a@b.c", "productos", 2, false),
    );
  });
});
