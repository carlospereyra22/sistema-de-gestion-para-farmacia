import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canjear, maximoCanjeable, puntosPorMonto } from "./puntos-reglas";

describe("reglas de puntos en la web (SISTEMA-129)", () => {
  it("es el mismo archivo que usa la API para cobrar", () => {
    const web = readFileSync(
      new URL("./puntos-reglas.ts", import.meta.url),
      "utf8",
    );
    const api = readFileSync(
      new URL("../../../api/src/accounts/puntos-reglas.ts", import.meta.url),
      "utf8",
    );
    // Si falla: copiá apps/api/src/accounts/puntos-reglas.ts sobre este
    // archivo. La API es la autoridad; la web sólo muestra la vista previa.
    expect(web.replace(/\r\n/g, "\n")).toBe(api.replace(/\r\n/g, "\n"));
  });

  it("muestra lo mismo que va a cobrar la API", () => {
    const reglas = {
      earnMode: "PER_AMOUNT" as const,
      earnPercentBps: null,
      earnStepMinor: 100000n,
      pointValueMinor: 100n,
      pointsPerValue: 1,
      minRedeemPoints: 10,
      maxRedeemPercentBps: 5000,
    };
    expect(puntosPorMonto(reglas, 350_000n)).toBe(3);
    expect(maximoCanjeable(reglas, 80, 10_000n)).toBe(50);
    expect(canjear(reglas, 50, 80, 10_000n)).toEqual({ descuentoMinor: 5000n });
  });
});
