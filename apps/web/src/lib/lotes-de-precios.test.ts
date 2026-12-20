import { describe, expect, it } from "vitest";

import { claveDelLote, enLotes } from "./lotes-de-precios";

const BASE = "0b5c3a8e-6a4f-4f1e-9a0e-2a7b9c1d2e3f";

describe("ajuste masivo en lotes", () => {
  it("parte 10.000 productos en lotes de 1.000", () => {
    const lotes = enLotes(Array.from({ length: 10_250 }, (_, i) => i));
    expect(lotes).toHaveLength(11);
    expect(lotes[0]).toHaveLength(1000);
    expect(lotes[10]).toEqual(
      Array.from({ length: 250 }, (_, i) => 10_000 + i),
    );
    expect(enLotes([])).toEqual([]);
  });

  it("cada lote tiene su clave, siempre la misma, y sigue siendo un UUID", () => {
    expect(claveDelLote(BASE, 0)).toBe(BASE);
    expect(claveDelLote(BASE, 1)).toBe("0b5c3a8e-6a4f-4f1e-9a0e-2a7b9c1d0001");
    expect(claveDelLote(BASE, 10)).toBe(claveDelLote(BASE, 10));
    const claves = new Set(
      Array.from({ length: 20 }, (_, i) => claveDelLote(BASE, i)),
    );
    expect(claves.size).toBe(20);
    expect(claveDelLote(BASE, 15)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });
});
