import { describe, expect, it } from "vitest";

import {
  aumentoABps,
  aumentoSobrePvp,
  precioDesdeAumento,
  precioQueSigueAlPvp,
} from "./aumento-pvp";

describe("aumento sobre el PVP (SISTEMA-205)", () => {
  it("lee el porcentaje, también más barato que el PVP", () => {
    expect(aumentoABps("12,5")).toBe(1250);
    expect(aumentoABps("0")).toBe(0);
    expect(aumentoABps("-5")).toBe(-500);
    for (const mal of ["", "-", "abc", "-100", "10000"])
      expect(aumentoABps(mal)).toBeNull();
  });

  it("del % al precio y del precio al %", () => {
    expect(precioDesdeAumento(235_200n, 1000)).toBe(258_720n);
    expect(precioDesdeAumento(235_200n, -500)).toBe(223_440n);
    expect(aumentoSobrePvp(250_000n, 235_200n)).toBe("6,29");
    expect(aumentoSobrePvp(235_200n, 235_200n)).toBe("0");
    expect(aumentoSobrePvp(223_440n, 235_200n)).toBe("-5");
    expect(aumentoSobrePvp(null, 235_200n)).toBeNull();
    expect(aumentoSobrePvp(1n, 0n)).toBeNull();
  });

  const guardar = (
    precioMinor: bigint | null,
    antes: Parameters<typeof precioQueSigueAlPvp>[0]["antes"],
    cambioLaReferencia = false,
  ) =>
    precioQueSigueAlPvp({
      precioMinor,
      pvpMinor: 235_200n,
      antes,
      cambioLaReferencia,
    });
  const ficha = (
    amountMinor: string,
    aumentoPvpMinor: string | null = null,
  ) => ({
    priceManual: false,
    aumentoPvpMinor,
    prices: [{ amountMinor }],
  });

  it("manda el precio con el PVP que se vio, y nada si no se tocó", () => {
    expect(guardar(250_000n, ficha("235200"))).toEqual({
      priceMinor: 250_000,
      aumentoPvpMinor: 235_200,
    });
    expect(guardar(235_200n, ficha("250000", "235200"))).toEqual({
      priceMinor: 235_200,
      aumentoPvpMinor: null,
    });
    expect(guardar(235_200n, ficha("235200"))).toEqual({});
    expect(guardar(250_000n, ficha("250000", "230000"))).toEqual({});
    expect(guardar(null, ficha("235200"))).toEqual({});
  });

  it("lo manda si era fijo, si cambió la referencia, si es nuevo o si no lo seguía", () => {
    const conAumento = { priceMinor: 250_000, aumentoPvpMinor: 235_200 };
    expect(
      guardar(250_000n, { ...ficha("250000"), priceManual: true }),
    ).toEqual(conAumento);
    expect(guardar(250_000n, ficha("250000", "1"), true)).toEqual(conAumento);
    expect(guardar(250_000n, null)).toEqual(conAumento);
    expect(guardar(250_000n, ficha("250000"))).toEqual(conAumento);
  });
});
