import { cualCostoVale } from "./costo-vigente";

const dia = (n: number) => new Date(Date.UTC(2026, 11, n));
const compra = (costoMinor: bigint, n: number) => ({
  costoMinor,
  fecha: dia(n),
});

// Los mismos casos que `apps/web/src/lib/costo-producto.test.ts`.
describe("costo vigente (SISTEMA-222)", () => {
  it("vale el más nuevo entre la última compra y el escrito a mano", () => {
    const aMano = { costoMinor: 450000n, fecha: dia(20) };
    expect(
      cualCostoVale({ compra: compra(400000n, 10), loteMinor: null, aMano }),
    ).toEqual({ costoMinor: 450000n, origen: "A_MANO" });
    // Entró otra compra después: manda ésa, sea más cara o más barata.
    for (const costoMinor of [500000n, 300000n])
      expect(
        cualCostoVale({ compra: compra(costoMinor, 21), loteMinor: 1n, aMano }),
      ).toEqual({ costoMinor, origen: "COMPRA" });
  });

  it("el escrito antes, sin fecha, vale sólo si no hay compras", () => {
    const aMano = { costoMinor: 450000n, fecha: null };
    expect(
      cualCostoVale({ compra: compra(400000n, 1), loteMinor: null, aMano })
        ?.costoMinor,
    ).toBe(400000n);
    expect(
      cualCostoVale({ compra: null, loteMinor: 390000n, aMano })?.costoMinor,
    ).toBe(390000n);
    expect(cualCostoVale({ compra: null, loteMinor: null, aMano })).toEqual({
      costoMinor: 450000n,
      origen: "A_MANO",
    });
  });

  it("mercadería de otra sucursal no reemplaza al escrito a mano", () => {
    expect(
      cualCostoVale({
        compra: null,
        loteMinor: 390000n,
        aMano: { costoMinor: 450000n, fecha: dia(1) },
      })?.costoMinor,
    ).toBe(450000n);
  });

  it("sin compras ni costo a mano no hay costo", () => {
    expect(
      cualCostoVale({ compra: null, loteMinor: null, aMano: null }),
    ).toBeNull();
  });
});
